'use server';

import { permission } from '@neup/logica/permission';
import prisma from '@neup/core/database/prisma';
import { checkPermissions, getUserProfile } from '@/services/user';
import { logError } from '@/services/error-logger';
import { switchToBrand as switchToBrandAction, switchToPersonal as switchToPersonalAction } from '@/services/account/session';
import { getPersonalAccountId } from '@/services/account/verify';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { brandCreationSchema } from '@/services/manage/accounts/schema';
import { activeAccessWhere, ensureAccessAsset, ensureAccessMember } from '@/services/access-model';
import { logActivity } from '@/services/log-actions';
import { activityAction } from '@/services/activity-action';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { BRAND_OWNER_PERMISSION_NAMES, BRAND_OWNER_ROLE_ID, BRAND_OWNER_ROLE_NAME } from '@/inapp/permissions/brand-roles';
import {
  ACCESS_LINKED_ACCOUNT_VIEW_PERMISSIONS,
} from '@/inapp/permissions/access-view-permissions';

const servicePermissions = [
    permission('access.linked_account.view.self', 'for_individual', 'service'),
];

export type BrandAccount = {
    id: string;
    name: string;
    logoUrl?: string;
    plan: string;
};

/**
 * Function getBrandAccounts.
 * Returns all brand accounts where the personal account holds the brand.owner role.
 */
export async function getBrandAccounts(): Promise<BrandAccount[]> {
    await requireAnyPermission404([...ACCESS_LINKED_ACCOUNT_VIEW_PERMISSIONS]);
    const canView = await checkPermissions([...ACCESS_LINKED_ACCOUNT_VIEW_PERMISSIONS]);
    if (!canView) return [];

    const personalAccountId = await getPersonalAccountId();
    if (!personalAccountId) return [];

    try {
        const grants = await prisma.access.findMany({
            where: {
                memberAccountId: personalAccountId,
                roleId: BRAND_OWNER_ROLE_ID,
                accessApplicationId: 'neup.account',
                parentAccount: { accountType: 'brand' },
                ...activeAccessWhere(),
            },
            select: { parentAccountId: true },
        });

        if (grants.length === 0) return [];

        const brandAccountIds = grants
            .map((g) => g.parentAccountId)
            .filter((id): id is string => Boolean(id));

        const brandAccountsData = await prisma.account.findMany({
            where: {
                id: { in: brandAccountIds },
                accountType: 'brand',
            },
        });

        if (brandAccountsData.length === 0) return [];

        const brandAccounts = await Promise.all(
            brandAccountsData.map(async (account) => {
                const profile = await getUserProfile(account.id);
                if (!profile) return null;
                return {
                    id: account.id,
                    name: profile.nameDisplay || 'Unnamed Brand',
                    logoUrl: profile.accountPhoto,
                    plan: 'Business',
                };
            })
        );

        return brandAccounts.filter((a): a is NonNullable<typeof a> => a !== null);

    } catch (error) {
        await logError('database', error, 'getBrandAccounts');
        return [];
    }
}


/**
 * Function createBrandAccount.
 * Creates the account, neupId, brand profile, optional contact, then grants brand ownership to the creator.
 */
export async function createBrandAccount(
    data: z.infer<typeof brandCreationSchema>,
    managerAccountId?: string | null,
    geolocation?: string,
    portfolioId?: string,
) {
    const ownerAccountId = await getPersonalAccountId();
    if (!ownerAccountId || (managerAccountId && managerAccountId !== ownerAccountId)) {
        return { success: false, error: 'User not authenticated.' };
    }

    const owner = await prisma.account.findUnique({
        where: { id: ownerAccountId },
        select: { accountType: true },
    });
    if (owner?.accountType !== 'individual') {
        return { success: false, error: 'Only individual accounts can create brand accounts.' };
    }

    const actorAccountId = ownerAccountId;

    if (portfolioId) {
        const portfolio = await prisma.portfolio.findUnique({
            where: { id: portfolioId },
            select: {
                accountId: true,
                members: {
                    where: { childAccountId: ownerAccountId, status: 'active' },
                    select: { role: true },
                    take: 1,
                },
            },
        });
        const memberRole = portfolio?.members[0]?.role;
        if (!portfolio || (portfolio.accountId !== ownerAccountId && memberRole !== 'owner' && memberRole !== 'manager')) {
            return { success: false, error: 'You do not have permission to add an account to this portfolio.' };
        }
    }

    const validation = brandCreationSchema.safeParse(data);
    if (!validation.success) {
        return { success: false, error: 'Invalid data provided.', details: validation.error.flatten() };
    }

    const { nameBrand, nameLegal, registrationId, headOfficeLocation, servingAreas } = validation.data;
    const neupId = validation.data.neupId.toLowerCase();
    try {
        const existingNeupId = await prisma.neupId.findUnique({ where: { id: neupId } });
        if (existingNeupId) {
            return { success: false, error: 'This NeupID is already taken.' };
        }

        const brandAccountId = await prisma.$transaction(async (tx) => {
            // 1. Account row
            const account = await tx.account.create({
                data: {
                    accountType: 'brand',
                    status: 'active',
                    isVerified: false,
                    displayName: nameBrand,
                    displayImage: null,
                    details: {
                        nameLegal: nameLegal || null,
                        registrationId: registrationId || null,
                    },
                },
            });

            // 2. NeupID
            await tx.neupId.create({
                data: {
                    id: neupId,
                    neupId: neupId,
                    accountId: account.id,
                    isPrimary: true,
                },
            });

            // 3. Brand profile (account_meta__brand)
            await tx.accountTypeBrand.create({
                data: {
                    accountId: account.id,
                    brandName: nameBrand,
                    isLegalEntity: Boolean(nameLegal || registrationId),
                    originCountry: servingAreas || null,
                },
            });

            // 4. Head office contact (optional)
            if (headOfficeLocation) {
                await tx.contact.create({
                    data: {
                        accountId: account.id,
                        contactType: 'headOfficeLocation',
                        value: headOfficeLocation,
                    },
                });
            }

            // 5. Ensure the brand owner role exists and seed its permissions
            await tx.role.upsert({
                where: { id: BRAND_OWNER_ROLE_ID },
                update: {
                    name: BRAND_OWNER_ROLE_NAME,
                    description: 'Brand ownership role for brand accounts.',
                    appId: 'neup.account',
                    scopeFor: ['for_brand'],
                    scopeLevel: 'assignable.byTeam',
                    permissions: BRAND_OWNER_PERMISSION_NAMES,
                },
                create: {
                    id: BRAND_OWNER_ROLE_ID,
                    name: BRAND_OWNER_ROLE_NAME,
                    description: 'Brand ownership role for brand accounts.',
                    appId: 'neup.account',
                    scopeFor: ['for_brand'],
                    scopeLevel: 'assignable.byTeam',
                    permissions: BRAND_OWNER_PERMISSION_NAMES,
                },
            });

            const member = await ensureAccessMember(tx, {
                childAccountId: ownerAccountId,
                parentAccountId: account.id,
            });

            const asset = await ensureAccessAsset(tx, {
                parentAccountId: account.id,
                childAccountId: account.id,
            });

            await tx.access.create({
                data: {
                    accountId: member.id,
                    memberId: member.id,
                    memberAccountId: ownerAccountId,
                    assetId: asset.id,
                    assetAccountId: account.id,
                    parentAccountId: account.id,
                    roleId: BRAND_OWNER_ROLE_ID,
                    roleName: BRAND_OWNER_ROLE_NAME,
                    permissions: BRAND_OWNER_PERMISSION_NAMES,
                },
            });

            if (portfolioId) {
                await tx.asset.create({
                    data: {
                        parentPortfolioId: portfolioId,
                        type: 'account',
                        childAccountId: account.id,
                        status: 'active',
                    },
                });
            }

            return account.id;
        });

        await logActivity(
            ownerAccountId,
            activityAction.accountBrandCreate(brandAccountId),
            'Success',
            undefined,
            actorAccountId,
            geolocation
        );
        revalidatePath(`/access?selectedProfile=${ownerAccountId}`);
        if (portfolioId) {
            revalidatePath('/access');
            revalidatePath('/access/accounts');
        }

        return { success: true };

    } catch (error) {
        await logError('database', error, `createBrandAccount failed for neupId: ${neupId}`);
        return { success: false, error: 'An unexpected error occurred during brand account creation.' };
    }
}


/**
 * Function switchToBrand.
 */
export async function switchToBrand(brandId: string) {
    try {
        return await switchToBrandAction(brandId);
    } catch (error) {
        await logError('auth', error, `switchToBrand: ${brandId}`);
        return { success: false, error: 'Failed to switch to brand account.' };
    }
}


/**
 * Function switchToPersonal.
 */
export async function switchToPersonal() {
    try {
        await switchToPersonalAction();
    } catch (error) {
        await logError('auth', error, `switchToPersonal`);
    }
}
