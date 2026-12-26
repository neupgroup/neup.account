import React from "react";
import { notFound } from "next/navigation";
import { TitleSet } from '@neup/components/elements/titleset';
import { getUserProfile } from "@/services/user";
import { getAccountSelectorContext } from "@/services/account/accountSelector";
import { getWorkingProfile, resolveAccessProfileContext } from "@/services/account/access-profile-context";
import ProfileSections from './profile-sections';
import { ProfileInitialDataProvider } from './profile-initial-data';
import { getProfileContacts, getProfileNeupIds } from '@/services/profile';
import { getCurrentAccountPermission } from '@/services/user';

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

type PageProps = {
    searchParams: Promise<{ selectedProfile?: string; workingProfile?: string }>;
};

export default async function ProfilePage({ searchParams }: PageProps) {
    const { selectedProfile, workingProfile } = await searchParams;
    const authenticatedWorkingProfile = await getWorkingProfile(workingProfile);
    if (workingProfile && !authenticatedWorkingProfile) {
        notFound();
    }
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
            allowManagedAccountGrant: true,
        })
        : null;

    if (selectedProfile && !selectedProfileContext) {
        notFound();
    }

    const accountId = selectedProfileContext?.selectedProfile ?? authenticatedWorkingProfile ?? selectorContext.activeAccountId;
    const personalAccountId = selectedProfileContext?.signedInProfile ?? selectorContext.personalAccountId;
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

    const [contacts, neupIdRows, currentPermissions] = await Promise.all([
        getProfileContacts(accountId).catch(() => ({})),
        getProfileNeupIds(accountId).catch(() => []),
        getCurrentAccountPermission(accountId),
    ]);
    const permissions = accountProfile.accountType === 'brand'
        ? Array.from(new Set([...currentPermissions, 'neup_account.profile.read']))
        : currentPermissions;
    const profileInitialData = {
        selectedProfile: { accountId, profile: accountProfile, permissions },
        contacts,
        neupIds: neupIdRows.map((row) => row.id),
    };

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

            <ProfileInitialDataProvider value={profileInitialData}>
                <ProfileSections accountId={accountId} accountType={accountProfile.accountType ?? 'individual'} />
            </ProfileInitialDataProvider>

        </div>
    );
}
