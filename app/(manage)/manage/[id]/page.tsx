

import { notFound } from 'next/navigation';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { getUserDetails } from '@/services/manage/users';
import { checkPermissions } from '@/services/user';
import { Avatar, AvatarFallback, AvatarImage } from '@neup/components/ui/avatar';
import { BackButton } from '@neup/components/elements/backButton';
import { VerifiedBadge } from '@/components/verified-badge';
import { ACCOUNT_ACCESS_PERMISSION_GROUPS } from '@/inapp/permissions/account-access-permissions';
import { permission } from '@neup/logica/permission';

const pagePermissions = [
  permission('root.account.view', 'for_individual', 'page'),
  permission('root.account.access.view', 'for_individual', 'page'),
];

// Define account management destinations with serializable icon keys for the shared card group.
const accountManagementFeatures = (accountId: string) => [
  {
    iconKey: 'display' as const,
    title: 'Profile Information',
    description: 'View and manage user profile details.',
    href: `/profile?selectedProfile=${encodeURIComponent(accountId)}`,
  },
  {
    iconKey: 'verification' as const,
    title: 'Permissions',
    description: 'Assign or restrict permission sets for this user.',
    href: `/manage/${accountId}/permissions`,
  },
  {
    iconKey: 'verification' as const,
    title: 'Security',
    description: 'Review sign-in methods, active sessions, and recent security activity.',
    href: `/manage/${accountId}/security`,
  },
  {
    iconKey: 'verification' as const,
    title: 'Access',
    description: 'Grant direct access to other accounts without invitations.',
    href: `/access?selectedProfile=${encodeURIComponent(accountId)}`,
  },
  {
    iconKey: 'history' as const,
    title: 'Account Activity',
    description: 'View a log of recent actions performed on this account.',
    href: `/manage/${accountId}/activity`,
  },
];

// Define administrative destinations with serializable icon keys for the shared card group.
const adminActions = (accountId: string) => [
    {
        iconKey: 'verification' as const,
        title: 'Verification',
        description: 'Manage the user\'s verified status.',
        href: `/manage/${accountId}/verification`,
    },
    {
        iconKey: 'verification' as const,
        title: 'Bans & Warnings',
        description: 'Send warnings, block access, or take other admin actions.',
        href: `/manage/${accountId}/notice`,
    },
    {
        iconKey: 'verification' as const,
        title: 'Deletion',
        description: 'Manage the account deletion process.',
        href: `/manage/${accountId}/deletion`,
    },
    {
        iconKey: 'gem' as const,
        title: 'Neup.Pro',
        description: 'Activate or deactivate the user\'s Pro subscription.',
        href: `/manage/${accountId}/pro`,
    }
]

export default async function AccountDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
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

  const features = accountManagementFeatures(id).filter((feature) =>
    feature.title !== 'Access' || canViewAccess,
  );
  const adminFeatures = adminActions(id);

  return (
    <div className="grid gap-8">
      <BackButton backsTo="/manage" />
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
