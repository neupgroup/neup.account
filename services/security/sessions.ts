'use server';

import prisma from '@neup/core/database/prisma';
import { getActiveSession } from '@/services/account/verify';
import { getAccountSelectorContext } from '@/services/account/accountSelector';
import { logActivity } from '@/services/log-actions';
import { logError } from '@neup/logica/logger/files';

async function resolveAuthorizedSessionAccountId(targetAccountId?: string): Promise<string | null> {
    const { personalAccountId, activeAccountId } = await getAccountSelectorContext();
    if (!personalAccountId || !activeAccountId) return null;
    if (targetAccountId && targetAccountId !== activeAccountId) return null;
    if (activeAccountId !== personalAccountId) {
        const target = await prisma.account.findUnique({ where: { id: activeAccountId }, select: { accountType: true } });
        if (target?.accountType !== 'dependent') return null;
    }
    return activeAccountId;
}

export type ManagedSession = {
    id: string;
    ipAddress: string;
    userAgent: string;
    lastLoggedIn: string;
    loginType: string;
    geolocation?: string;
};

/**
 * Function getUserSessions.
 */
export async function getUserSessions(targetAccountId?: string): Promise<ManagedSession[]> {
    try {
        const accountId = await resolveAuthorizedSessionAccountId(targetAccountId);
        if (!accountId) {
            return [];
        }

        const sessions = await prisma.authnSession.findMany({
            where: {
                accountId: accountId,
                validTill: { gt: new Date() }
            },
            orderBy: {
                lastLoggedIn: 'desc'
            }
        });
        
        const formattedSessions: ManagedSession[] = sessions.map(session => {
            return {
                id: session.id,
                ipAddress: session.ipAddress || 'Unknown IP',
                userAgent: session.userAgent || 'Unknown Device',
                lastLoggedIn: session.lastLoggedIn.toLocaleString(),
                loginType: session.loginType || 'unknown',
                geolocation: session.geolocation || undefined,
            };
        });

        return formattedSessions;
        
    } catch (error) {
        await logError('database', error, `getUserSessions`);
        return [];
    }
}


/**
 * Function logoutSessionById.
 */
export async function logoutSessionById(sessionId: string, targetAccountId?: string): Promise<{ success: boolean, error?: string }> {
    if (!sessionId) {
        return { success: false, error: "Session ID is required." };
    }
    const accountId = await resolveAuthorizedSessionAccountId(targetAccountId);
    if (!accountId) return { success: false, error: "User not authenticated." };
    try {
        const updated = await prisma.authnSession.updateMany({
            where: { id: sessionId, accountId },
            data: { validTill: new Date() },
        });
        if (!updated.count) return { success: false, error: "Session not found." };
        
        await logActivity(accountId, `Remote Logout of Session ${sessionId}`, 'Success');

        return { success: true };
    } catch (error) {
        await logError('database', error, `logoutSessionById: ${sessionId}`);
        return { success: false, error: "Failed to log out session." };
    }
}


/**
 * Function logoutAllOtherSessions.
 */
export async function logoutAllOtherSessions(targetAccountId?: string): Promise<{ success: boolean, error?: string }> {
    try {
        const currentSession = await getActiveSession();
        const accountId = await resolveAuthorizedSessionAccountId(targetAccountId);
        if (!accountId) return { success: false, error: "Account not accessible." };
        if (!currentSession && !targetAccountId) {
            return { success: false, error: "No active session found." };
        }
        const currentSessionId = currentSession?.accountId === accountId ? currentSession.sessionId : null;

        const result = await prisma.$transaction(async (tx) => {
            // 1. Get all other session IDs
            const otherSessions = await tx.authnSession.findMany({
                where: {
                    accountId: accountId,
                    validTill: { gt: new Date() },
                    ...(currentSessionId ? { id: { not: currentSessionId } } : {})
                },
                select: { id: true }
            });
            const otherSessionIds = otherSessions.map(s => s.id);

            // 2. Expire all other sessions
            const updateResult = await tx.authnSession.updateMany({
                where: {
                    id: { in: otherSessionIds }
                },
                data: { validTill: new Date() }
            });

            return updateResult;
        });

        const sessionsLoggedOut = result.count;

        if (sessionsLoggedOut > 0) {
            await logActivity(accountId, `Remotely logged out of ${sessionsLoggedOut} other sessions.`, 'Success');
        }

        return { success: true };
    } catch (error) {
        await logError('database', error, 'logoutAllOtherSessions');
        return { success: false, error: "Failed to log out other sessions." };
    }
}
