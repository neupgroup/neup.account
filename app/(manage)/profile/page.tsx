import React from "react";
import { notFound } from "next/navigation";
import { TitleSet } from '@neup/components/elements/titleset';
import { checkPermissions, getUserProfile } from "@/services/user";
import { logSystemError } from "@neup/logica/logger/files";
import { PROFILE_READ_PERMISSION } from "@/inapp/permissions/profile-permissions";
import { getAccountSelectorContext } from "@/services/account/accountSelector";
import { resolveAccessProfileContext } from "@/services/account/access-profile-context";
import { permission } from '@neup/logica/permission';
import { hasProfileDisplayPermission } from '@/services/account/profile-permissions';
import ProfileSections from './profile-sections';

/**
 * ::neup.documentation::profile-options-page
 * ::title Profile Options Page
 *
 * Renders editable profile sections as expandable cards for the active or selected account.
 *
 * ::public
 *
 * `/profile?selectedProfile=[id]` shows the available profile information options for the selected profile without switching the current account.
 *
 * ::public end
 *
 * ::private
 *
 * Profile forms are rendered inline, and selected accounts use the shared access profile resolver.
 *
 * ::private end
 *
 * ::end
 */

const pagePermissions = [
    permission(PROFILE_READ_PERMISSION, 'for_individual', 'page'),
];

function isDebuggingEnabled() {
    return (
        process.env.NODE_ENV !== 'production' ||
        process.env.DEBUGGING_MODE === 'true' ||
        process.env.debugging_mode === 'true'
    );
}

type PageProps = {
    searchParams: Promise<{ selectedProfile?: string; workingProfile?: string }>;
};

export default async function ProfilePage({ searchParams }: PageProps) {
    const { selectedProfile, workingProfile } = await searchParams;
    const selectorContext = await getAccountSelectorContext();
    const isSelectedPersonalProfile = Boolean(
        selectedProfile &&
        selectedProfile === selectorContext.personalAccountId &&
        (!workingProfile || workingProfile === selectorContext.personalAccountId),
    );
    const selectedProfileContext = selectedProfile
        ? isSelectedPersonalProfile
            ? {
                signedInProfile: selectorContext.personalAccountId!,
                workingProfile: selectorContext.personalAccountId!,
                selectedProfile: selectorContext.personalAccountId!,
                permissions: [],
                isSelf: true,
                isWorkingAsSignedIn: true,
                accessMode: 'self' as const,
            }
            : await resolveAccessProfileContext({
            selectedProfile,
            workingProfile,
            requiredPermissions: [],
        })
        : null;

    if (selectedProfile && !selectedProfileContext) {
        notFound();
    }

    const accountId = selectedProfileContext?.selectedProfile ?? selectorContext.activeAccountId;
    const personalAccountId = selectedProfileContext?.signedInProfile ?? selectorContext.personalAccountId;
    const isManaging = selectedProfileContext
        ? !selectedProfileContext.isSelf
        : selectorContext.isManagingOtherAccount;
    if (!accountId) {
        notFound();
    }

    if (!personalAccountId) {
        notFound();
    }

    const accountProfile = await getUserProfile(accountId);
    if (!accountProfile) {
        notFound();
    }

    const canViewProfile = accountId === personalAccountId || (
        selectedProfileContext
            ? await hasProfileDisplayPermission(accountId, 'view')
            : isManaging
                ? await hasProfileDisplayPermission(accountId, 'view')
                : await checkPermissions([PROFILE_READ_PERMISSION])
    );

    if (!canViewProfile) {
        if (isDebuggingEnabled()) {
            const denialMessage = `Missing profile permissions for account "${personalAccountId}" while viewing selected account "${accountId}".`;
            // eslint-disable-next-line no-console
            console.error(denialMessage);
            await logSystemError(denialMessage, 'profile.page.permission_denied');
        }

        notFound();
    }

    return (
        <div className="grid gap-8">
            <TitleSet level={1}
                title="Profile"
                subtitle={
                    accountProfile.accountType === 'brand'
                        ? "Manage the selected account's profile details, contact info, and verification."
                        : "Manage your personal details, contact info, and identity verification."
                }
                titleClassName="text-2xl leading-8"
                subtitleClassName="text-sm leading-6"
            />

            <ProfileSections accountType={accountProfile.accountType ?? 'individual'} />

        </div>
    );
}
