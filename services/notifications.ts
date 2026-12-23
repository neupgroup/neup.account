'use server';

import prisma from '@neup/core/database/prisma';
import { getActiveAccountId } from '@/services/account/verify';
import { logError } from '@neup/logica/logger/files';
import { revalidatePath } from 'next/cache';
import { getUserProfile } from '@/services/user';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { hasSelectedAccountAnyPermission } from '@/services/account/profile-permissions';
import { NOTIFICATION_ACTION_PERMISSIONS } from '@/inapp/permissions/profile-permissions';

/**
 * Type Notification.
 */
export type Notification = {
    id: string;
    isRead: boolean;
    createdAt: string;
    deletableOn?: string | null;
    action: string;
    message?: string;
    persistence?: 'dismissable' | 'untildays' | 'permanent';
    noticeType?: 'general' | 'success' | 'warning' | 'error';
    requestId?: string;
    senderId?: string;
    senderName?: string;
    senderNeupId?: string;
};


/**
 * Type AllNotifications.
 */
export type AllNotifications = {
    sticky: Notification[];
    requests: Notification[];
    other: Notification[];
};


/**
 * Type NotificationCreate.
 */
export type NotificationCreate = {
    recipient_id: string;
    action: string;
    message?: string;
    persistence?: string;
    noticeType?: string;
    reason?: string;
    expiresOn?: Date;
    sender_id?: string;
};

const invalidNotificationDateLogs = new Set<string>();

function dateToISOString(date: Date | null | undefined): string | null {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
    return date.toISOString();
}


/**
 * Function makeNotification.
 */
export async function makeNotification(data: NotificationCreate) {
    try {
        const now = new Date();
        let deletable_on: Date | null = data.expiresOn || null;
        
        const action = data.action;

        if (!deletable_on) {
            if (action === 'informative.login') {
                deletable_on = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
            } else if (action.startsWith('informative.security') || action.startsWith('security.')) {
                deletable_on = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
            } else if (action.endsWith('_invitation')) {
                deletable_on = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);
            }
        }

        await prisma.notification.create({
            data: {
                accountId: data.recipient_id,
                action: data.action,
                message: data.message,
                persistence: data.persistence,
                type: data.noticeType || 'info',
                deletableOn: deletable_on,
                createdAt: now,
            },
        });
    } catch (e) {
        await logError('database', e, `makeNotification for ${data.recipient_id}`);
    }
}


// Backward compatibility for existing call sites.
export async function createNotification(data: NotificationCreate) {
    return makeNotification(data);
}


/**
 * Function getNotifications.
 */
export async function getNotifications(selectedAccountId?: string): Promise<AllNotifications> {
    const accountId = selectedAccountId ?? await getActiveAccountId();
    if (!accountId) return { sticky: [], requests: [], other: [] };
    if (await getWorkingProfile(accountId) !== accountId) return { sticky: [], requests: [], other: [] };

    try {
    const notifications = await prisma.notification.findMany({
        where: { accountId },
        orderBy: { createdAt: 'desc' }
    });

    const requests: Notification[] = [];
    const sticky: Notification[] = [];
    const other: Notification[] = [];

    for (const notif of notifications) {
        const createdAt = dateToISOString(notif.createdAt);
        if (!createdAt) {
            if (!invalidNotificationDateLogs.has(notif.id)) {
                invalidNotificationDateLogs.add(notif.id);
                await logError(
                    'database',
                    new Error('Notification has an invalid createdAt timestamp; record omitted.'),
                    `getNotifications:${notif.id}`,
                );
            }
            continue;
        }

        const baseNotification: Notification = {
            id: notif.id,
            isRead: notif.read,
            createdAt,
            deletableOn: dateToISOString(notif.deletableOn),
            action: notif.action || 'info',
            message: notif.message || undefined,
            persistence: notif.persistence as any,
            noticeType: notif.type as any,
        };

        const detail = (notif.detail as any) || {};
        const requestId = detail.requestId;

        if (requestId) {
            const request = await prisma.request.findUnique({ where: { id: String(requestId) } });
            if (!request || request.status !== 'pending') continue;

            const senderProfile = await getUserProfile(request.senderId);
            const senderNeupIdRecord = await prisma.neupId.findFirst({
                where: {
                    accountId: request.senderId,
                    isPrimary: true,
                },
                select: { id: true },
            });
            const senderName = senderProfile?.nameDisplay || `${senderProfile?.nameFirst || ''} ${senderProfile?.nameLast || ''}`.trim() || 'A user';
            const senderNeupId = senderNeupIdRecord?.id || 'N/A';

            requests.push({
                ...baseNotification,
                action: request.action,
                requestId: request.id,
                senderId: request.senderId,
                senderName,
                senderNeupId,
            });
        } else if (notif.action && notif.action.endsWith('.sticky')) {
            if (notif.persistence === 'untildays' && notif.deletableOn) {
                if (notif.deletableOn < new Date()) continue;
            }
            if (notif.read) continue;

            sticky.push(baseNotification);
        } else {
            other.push(baseNotification);
        }
    }

    return { sticky, requests, other };
    } catch (error) {
        await logError('database', error, `getNotifications:${accountId}`);
        return { sticky: [], requests: [], other: [] };
    }
}


/**
 * Function markNotificationAsRead.
 */
export async function markNotificationAsRead(notificationId: string, selectedAccountId?: string): Promise<{ success: boolean }> {
    const accountId = selectedAccountId ?? await getActiveAccountId();
    if (!accountId) return { success: false };
    if (await getWorkingProfile(accountId) !== accountId) return { success: false };

    const canMarkAsRead = await hasSelectedAccountAnyPermission(accountId, [NOTIFICATION_ACTION_PERMISSIONS.read]);
    if (!canMarkAsRead) return { success: false };

    try {
        await prisma.notification.updateMany({
            where: { id: notificationId, accountId },
            data: { read: true }
        });
        revalidatePath('/manage/notifications');
        return { success: true };
    } catch(error) {
        logError('database', error, 'markNotificationAsRead');
        return { success: false };
    }
}

/** Loads one notification belonging to the selected active account. */
export async function getNotification(notificationId: string): Promise<Notification | null> {
    const accountId = await getActiveAccountId();
    if (!accountId) return null;
    if (await getWorkingProfile(accountId) !== accountId) return null;

    const notification = await prisma.notification.findFirst({
        where: { id: notificationId, accountId },
    });
    if (!notification) return null;

    const createdAt = dateToISOString(notification.createdAt);
    if (!createdAt) return null;

    return {
        id: notification.id,
        isRead: notification.read,
        createdAt,
        deletableOn: dateToISOString(notification.deletableOn),
        action: notification.action || 'info',
        message: notification.message || undefined,
        persistence: notification.persistence as Notification['persistence'],
        noticeType: notification.type as Notification['noticeType'],
    };
}


/**
 * Function deleteNotification.
 */
export async function deleteNotification(notificationId: string): Promise<{ success: boolean; error?: string; }> {
    const accountId = await getActiveAccountId();
    if (!accountId) return { success: false, error: "Not authenticated." };

    const canDelete = await hasSelectedAccountAnyPermission(accountId, ['notification.delete']);
    if (!canDelete) return { success: false, error: "Permission denied." };
    
    try {
        const deleted = await prisma.notification.deleteMany({
            where: { id: notificationId, accountId }
        });
        if (deleted.count === 0) {
            return { success: false, error: "Could not delete notification." };
        }
        revalidatePath('/manage/notifications');
        return { success: true };
    } catch (error) {
        logError('database', error, 'deleteNotification');
        return { success: false, error: "Could not delete notification." };
    }
}


/** Lists notifications belonging to an authenticated request session. */
export async function getMyNotifications(accountId: string) {
  return prisma.notification.findMany({ where: { accountId }, orderBy: { createdAt: 'desc' } });
}

/** Marks one notification as read only when it belongs to the authenticated account. */
export async function markMyNotificationRead(accountId: string, notificationId: string) {
  return prisma.notification.updateMany({ where: { id: notificationId, accountId }, data: { read: true } });
}
