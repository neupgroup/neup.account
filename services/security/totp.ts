'use server';

import { permission } from '@neup/logica/permission';
import prisma from '@neup/core/database/prisma';
import { getActiveAccountId } from '@/services/account/verify';
import { getUserNeupIds } from '@/services/user';
import { authenticator } from 'otplib';
import qrcode from 'qrcode';
import bcrypt from 'bcryptjs';
import { logActivity } from '@/services/log-actions';
import { logError } from '@neup/logica/logger/files';
import { z } from 'zod';
import { totpEnableSchema, totpDisableSchema } from '@/services/security/schema';
import { createNotification } from '../notifications';
import { activityAction } from '@/services/activity-action';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { encryptTotpSecret } from '@/services/security/totp-crypto';

const AUTH_METHOD_TOTP_TYPE = 'totpToken';

const servicePermissions = [
    permission('neup_account.security.totp.add', 'for_individual', 'service'),
    permission('neup_account.security.totp.remove', 'for_individual', 'service'),
];

// Check if TOTP is enabled for the current user
export async function getTotpStatus(): Promise<{ isEnabled: boolean }> {
    await requireAnyPermission404(['neup_account.security.totp.add', 'neup_account.security.totp.remove']);
    const accountId = await getActiveAccountId();
    if (!accountId) return { isEnabled: false };

    const totp = await prisma.authnMethod.findFirst({
        where: {
            accountId,
            type: AUTH_METHOD_TOTP_TYPE,
            status: 'active',
        }
    });

    return { isEnabled: !!totp };
}


// Generate a new secret and QR code for setup
export async function generateTotpSecret(): Promise<{ secret: string; qrCodeUrl: string }> {
    await requireAnyPermission404(['neup_account.security.totp.add']);
    const accountId = await getActiveAccountId();
    if (!accountId) throw new Error('User not authenticated');

    const neupIds = await getUserNeupIds(accountId);
    const neupId = neupIds[0] || accountId;

    const secret = authenticator.generateSecret();
    const otpAuthUrl = authenticator.keyuri(neupId, 'NeupID', secret);

    const qrCodeUrl = await qrcode.toDataURL(otpAuthUrl);

    return { secret, qrCodeUrl };
}


// Verify the token and enable TOTP
export async function verifyAndEnableTotp(data: z.infer<typeof totpEnableSchema>): Promise<{ success: boolean; error?: string }> {
    await requireAnyPermission404(['neup_account.security.totp.add']);

    const validation = totpEnableSchema.safeParse(data);
    if (!validation.success) {
        return { success: false, error: validation.error.flatten().fieldErrors.token?.[0] };
    }
    
    const { secret, token } = validation.data;
    const accountId = await getActiveAccountId();
    if (!accountId) return { success: false, error: 'User not authenticated' };
    
    const isValid = authenticator.verify({ token, secret } as any);
    
    if (!isValid) {
        return { success: false, error: 'Invalid token. Please check your device time and try again.' };
    }

    try {
        const encryptedSecret = await encryptTotpSecret(secret);
        
        await prisma.$transaction([
            prisma.authnMethod.deleteMany({
                where: {
                    accountId,
                    type: AUTH_METHOD_TOTP_TYPE,
                }
            }),
            prisma.authnMethod.create({
                data: {
                    accountId,
                    type: AUTH_METHOD_TOTP_TYPE,
                    value: encryptedSecret,
                    order: 'secondary',
                    status: 'active',
                }
            })
        ]);

        await logActivity(accountId, activityAction.totpEnabled(), 'Success');
        
        await createNotification({
            recipient_id: accountId,
            action: 'informative.security',
            message: 'Two-factor authentication (2FA) has been enabled on your account.',
        });

        return { success: true };
    } catch(error) {
        await logError('database', error, `verifyAndEnableTotp: ${accountId}`);
        return { success: false, error: 'Could not enable TOTP.' };
    }
}


// Disable TOTP for the user
export async function disableTotp(data: z.infer<typeof totpDisableSchema>): Promise<{ success: boolean; error?: string }> {
    await requireAnyPermission404(['neup_account.security.totp.remove']);
    
    const validation = totpDisableSchema.safeParse(data);
    if (!validation.success) {
        return { success: false, error: validation.error.flatten().fieldErrors.password?.[0] };
    }
    const { password } = validation.data;
    const accountId = await getActiveAccountId();
    if (!accountId) return { success: false, error: 'User not authenticated' };

    try {
        // 1. Verify password
        const authDoc = await prisma.authnMethod.findFirst({
            where: {
                accountId,
                type: 'password',
                order: 'primary',
                status: 'active',
            },
            select: { value: true },
        });

        if (!authDoc) {
            return { success: false, error: "Authentication data not found." };
        }

        const isMatch = await bcrypt.compare(password, authDoc.value);
        if (!isMatch) {
            await logActivity(accountId, 'TOTP Disable Failed', 'Failed');
            return { success: false, error: "The password you entered is incorrect." };
        }

        // 2. Delete TOTP secret
        await prisma.authnMethod.deleteMany({
            where: {
                accountId,
                type: AUTH_METHOD_TOTP_TYPE,
            }
        });

        await logActivity(accountId, activityAction.totpDisabled(), 'Success');
        
        await createNotification({
            recipient_id: accountId,
            action: 'informative.security',
            message: 'Two-factor authentication (2FA) has been disabled on your account.',
        });

        return { success: true };

    } catch(error) {
        await logError('database', error, `disableTotp: ${accountId}`);
        return { success: false, error: 'Could not disable TOTP.' };
    }
}


// Gets the current server time
export async function getServerTime(): Promise<string> {
    return new Date().toISOString();
}
