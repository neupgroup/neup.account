

import { notFound } from 'next/navigation';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { getUserDetails } from '@/services/manage/users';
import { checkPermissions } from '@/services/user';
import { Avatar, AvatarFallback, AvatarImage } from '@neup/components/ui/avatar';
import { BackButton } from '@neup/components/elements/backButton';
import { VerifiedBadge } from '@/components/verified-badge';
import { ACCOUNT_ACCESS_PERMISSION_GROUPS } from '@/inapp/permissions/account-access-permissions';
import { permission } from '@neup/logica/permission';
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';

const pagePermissions = [
  permission('root.account.view', 'for_individual', 'page'),
  permission('root.account.access.view', 'for_individual', 'page'),
];

// Define account management destinations with serializable icon keys for the shared card group.
const accountManagementFeatures = (accountId: string, workingProfile?: string) => [
  {
    iconKey: 'display' as const,
    title: 'Profile Information',
    description: 'View and manage user profile details.',
    href: withWorkingProfile(`/profile?selectedProfile=${encodeURIComponent(accountId)}`, workingProfile),
  },
  {
    iconKey: 'verification' as const,
    title: 'Permissions',
    description: 'Assign or restrict permission sets for this user.',
    href: withWorkingProfile(`/manage/${accountId}/permissions`, workingProfile),
  },
  {
    iconKey: 'verification' as const,
    title: 'Security',
    description: 'Review sign-in methods, active sessions, and recent security activity.',
    href: withWorkingProfile(`/manage/${accountId}/security`, workingProfile),
  },
  {
    iconKey: 'verification' as const,
    title: 'Access',
    description: 'Grant direct access to other accounts without invitations.',
    href: withWorkingProfile(`/access?selectedProfile=${encodeURIComponent(accountId)}`, workingProfile),
  },
  {
    iconKey: 'history' as const,
    title: 'Account Activity',
    description: 'View a log of recent actions performed on this account.',
    href: withWorkingProfile(`/manage/${accountId}/activity`, workingProfile),
  },
];

// Define administrative destinations with serializable icon keys for the shared card group.
const adminActions = (accountId: string, workingProfile?: string) => [
    {
        iconKey: 'verification' as const,
        title: 'Verification',
        description: 'Manage the user\'s verified status.',
        href: withWorkingProfile(`/manage/${accountId}/verification`, workingProfile),
    },
    {
        iconKey: 'verification' as const,
        title: 'Bans & Warnings',
        description: 'Send warnings, block access, or take other admin actions.',
        href: withWorkingProfile(`/manage/${accountId}/notice`, workingProfile),
    },
    {
        iconKey: 'verification' as const,
        title: 'Deletion',
        description: 'Manage the account deletion process.',
        href: withWorkingProfile(`/manage/${accountId}/deletion`, workingProfile),
    },
    {
        iconKey: 'gem' as const,
        title: 'Neup.Pro',
        description: 'Activate or deactivate the user\'s Pro subscription.',
        href: withWorkingProfile(`/manage/${accountId}/pro`, workingProfile),
    }
]

export default async function AccountDetailsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ workingProfile?: string }> }) {
  const { id } = await params;
  const workingProfile = (await searchParams).workingProfile;
  const [canView, canViewAccess] = await Promise.all([
    checkPermissions(['root.account.view']),
    checkPermissions(ACCOUNT_ACCESS_PERMISSION_GROUPS.view),
  ]);
  if (!canView) {
    notFound();
  }

  const userDetails = await getUserDetails(id);

  if (!userDetails || !userDetails.profile) {
    notFound();
  }

  const features = accountManagementFeatures(id, workingProfile).filter((feature) =>
    feature.title !== 'Access' || canViewAccess,
  );
  const adminFeatures = adminActions(id, workingProfile);

  return (
    <div className="grid gap-8">
      <BackButton backsTo={withWorkingProfile('/manage', workingProfile)} />
      <div className="flex items-center gap-4">
        <Avatar className="h-16 w-16">
          <AvatarImage
            src={userDetails.profile.accountPhoto}
            alt={userDetails.profile.nameDisplay}
            data-ai-hint="person"
          />
          <AvatarFallback />
        </Avatar>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-bold tracking-tight text-2xl leading-8">
              {userDetails.profile.nameDisplay ||
                `${userDetails.profile.nameFirst} ${userDetails.profile.nameLast}`}
            </h1>
            {userDetails.profile.verified && <VerifiedBadge accountId={id} className="h-6 w-6" />}
          </div>
          <p className="text-muted-foreground font-mono">
            @{userDetails.profile.neupIdPrimary}
          </p>
        </div>
      </div>

      <CardGroup>
        {features.map((feature) => (
          <CardGroupItem
            key={feature.href}
            href={feature.href}
            iconKey={feature.iconKey}
            title={feature.title}
            description={feature.description}
          />
        ))}
      </CardGroup>
      
       <div className="space-y-2">
            <h2 className="font-semibold tracking-tight text-lg leading-7">Administration Actions</h2>
            <CardGroup>
              {adminFeatures.map((feature) => (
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
    </div>
  );
}
