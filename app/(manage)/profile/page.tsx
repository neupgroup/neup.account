import React from "react";
import { notFound } from "next/navigation";
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { TitleSet } from '@neup/components/elements/titleset';
import { checkGrantedPermissions, checkPermissions, getUserProfile } from "@/services/user";
import { logSystemError } from "@neup/logica/logger/files";
import { PROFILE_SECTION_PERMISSIONS, PROFILE_READ_PERMISSION, hasAnyPermission } from "@/inapp/permissions/profile-permissions";
import { getAccountSelectorContext } from "@/services/account/accountSelector";
import { resolveAccessProfileContext } from "@/services/account/access-profile-context";
import { permission } from '@neup/logica/permission';

/**
 * ::neup.documentation::profile-options-page
 * ::title Profile Options Page
 *
 * Renders the profile section menu for the active account or for a URL-selected profile.
 *
 * ::public
 *
 * `/profile?selectedProfile=[id]` shows the available profile information options for the selected profile without switching the current account.
 *
 * ::public end
 *
 * ::private
 *
 * Personal profiles expose every profile section directly. Viewing a different selected profile still uses the shared permission resolver.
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
    searchParams: Promise<{ selectedProfile?: string; mode?: string; workingProfile?: string }>;
};

export default async function ProfilePage({ searchParams }: PageProps) {
    const { selectedProfile, mode, workingProfile } = await searchParams;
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
            requiredPermissions: [PROFILE_READ_PERMISSION],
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

    const canViewProfile = accountId === personalAccountId || (selectedProfileContext
        ? hasAnyPermission(selectedProfileContext.permissions, [PROFILE_READ_PERMISSION])
        : isManaging
        ? await checkGrantedPermissions([PROFILE_READ_PERMISSION], personalAccountId, accountId)
            .then((results) => results.some(Boolean))
        : await checkPermissions([PROFILE_READ_PERMISSION])
            .then((results) => results.some(Boolean)));

    if (!canViewProfile) {
        if (isDebuggingEnabled()) {
            const denialMessage = `Missing profile permissions for account "${personalAccountId}" while viewing selected account "${accountId}".`;
            // eslint-disable-next-line no-console
            console.error(denialMessage);
            await logSystemError(denialMessage, 'profile.page.permission_denied');
        }

        notFound();
    }

    const profileContextParams = new URLSearchParams();
    if (selectedProfileContext) profileContextParams.set('selectedProfile', selectedProfileContext.selectedProfile);
    if (mode) profileContextParams.set('mode', mode);
    if (workingProfile) profileContextParams.set('workingProfile', workingProfile);
    const profileContextQuery = profileContextParams.toString()
        ? `?${profileContextParams.toString()}`
        : '';

    const profileFeatures = [
        {
            permissions: PROFILE_SECTION_PERMISSIONS.display,
            iconKey: 'display',
            title: "Display Information",
            description: "Update your public display name and photo.",
            href: `/profile/display${profileContextQuery}`,
        },
        {
            permissions: PROFILE_SECTION_PERMISSIONS.legal,
            iconKey: 'legal',
            title: "Legal Name",
            description: "Manage your legal first, middle, and last name.",
            href: `/profile/legal${profileContextQuery}`,
        },
        {
            permissions: PROFILE_SECTION_PERMISSIONS.demographics,
            iconKey: 'demographics',
            title: "Demographics",
            description: "Update your date of birth and gender.",
            href: `/profile/demographics${profileContextQuery}`,
        },
        {
            permissions: PROFILE_SECTION_PERMISSIONS.neupid,
            iconKey: 'neupid',
            title: "NeupID",
            description: "Manage your unique NeupIDs.",
            href: `/profile/neupid${profileContextQuery}`,
        },
        {
            permissions: PROFILE_SECTION_PERMISSIONS.contact,
            iconKey: 'contact',
            title: "Contact Information",
            description: "Manage your phone numbers and addresses.",
            href: `/profile/contact${profileContextQuery}`,
        },
        {
            permissions: PROFILE_SECTION_PERMISSIONS.kyc,
            iconKey: 'verification',
            title: "KYC & Verification",
            description: "Submit documents to verify your identity.",
            href: `/profile/documents${profileContextQuery}`,
        },
    ];

    const availableProfileFeatures = accountProfile.accountType === 'brand'
        ? profileFeatures.filter((feature) => !feature.href.startsWith('/profile/demographics'))
        : profileFeatures;

    const visibleProfileFeatures = (
        await Promise.all(
            availableProfileFeatures.map(async (feature) => {
                const canAccess = accountId === personalAccountId || (selectedProfileContext
                    ? hasAnyPermission(selectedProfileContext.permissions, feature.permissions)
                    : isManaging
                    ? await checkGrantedPermissions([PROFILE_READ_PERMISSION], personalAccountId, accountId)
                    : await checkPermissions([PROFILE_READ_PERMISSION]));

                return canAccess ? feature : null;
            })
        )
    ).filter((feature): feature is (typeof profileFeatures)[number] => feature !== null);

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

            <CardGroup>
                    {visibleProfileFeatures.map((feature) => (
                        <CardGroupItem
                            key={feature.href}
                            href={feature.href}
                            iconKey={feature.iconKey}
                            title={feature.title}
                            description={feature.description}
                        />
                    ))}
            </CardGroup>
        </div>
    );
}
