import React from 'react';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { TitleSet } from '@neup/components/elements/titleset';
import { permission } from '@neup/logica/permission';
import { notFound } from 'next/navigation';
import { SECURITY_HUB_ITEMS } from '@/inapp/permissions/security-permissions';
import { hasAnyPermission } from '@/inapp/permissions/profile-permissions';
import { getCurrentAccountPermission } from '@/services/user';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';

const pagePermissions = [
    permission('neup_account.security.password.modify', 'for_individual', 'page'),
    permission('neup_account.security.totp.add', 'for_individual', 'page'),
    permission('neup_account.security.totp.remove', 'for_individual', 'page'),
    permission('neup_account.security.backup_codes.view', 'for_individual', 'page'),
    permission('neup_account.security.backup_codes.create', 'for_individual', 'page'),
    permission('neup_account.security.recovery_accounts.view', 'for_individual', 'page'),
    permission('neup_account.security.recovery_accounts.add', 'for_individual', 'page'),
    permission('neup_account.security.recovery_accounts.remove', 'for_individual', 'page'),
    permission('neup_account.security.recovery_phone.view', 'for_individual', 'page'),
    permission('neup_account.security.recovery_phone.add', 'for_individual', 'page'),
    permission('neup_account.security.recovery_phone.remove', 'for_individual', 'page'),
    permission('neup_account.security.recovery_email.view', 'for_individual', 'page'),
    permission('neup_account.security.recovery_email.add', 'for_individual', 'page'),
    permission('neup_account.security.recovery_email.remove', 'for_individual', 'page'),
    permission('neup_account.security.recent_activities.view', 'for_individual', 'page'),
    permission('access.connection.view.self', 'for_individual', 'page'),
    permission('access.connection.add.self', 'for_individual', 'page'),
    permission('access.connection.remove.self', 'for_individual', 'page'),
    permission('access.application.add', 'for_individual', 'managable'),
    permission('access.application.remove.self', 'for_individual', 'page'),
];

const SECTION_META = {
  signIn: {
    title: 'Sign-In Methods',
    description: 'Manage your passwords and two-factor authentication.',
  },
  recovery: {
    title: 'Recovery Methods',
    description: 'Set up ways to recover your account if you get locked out.',
  },
  checks: {
    title: 'Security Checks',
    description: 'Review security issues across apps, devices, and emails.',
  },
} as const;

type SecurityPageProps = {
  searchParams: Promise<{ workingProfile?: string }>;
};

export default async function SecurityPage({ searchParams }: SecurityPageProps) {
  const { workingProfile } = await searchParams;
  const accountId = await getWorkingProfile(workingProfile);
  if (!accountId) {
    notFound();
  }

  const permissions = await getCurrentAccountPermission(accountId);
  const visibleItems = SECURITY_HUB_ITEMS.filter((item) =>
    item.permissions.length > 0 && hasAnyPermission(permissions, item.permissions),
  );

  const sections = (Object.keys(SECTION_META) as Array<keyof typeof SECTION_META>).map((section) => ({
    ...SECTION_META[section],
    items: visibleItems.filter((item) => item.section === section),
  })).filter((section) => section.items.length > 0);

  return (
    <div className="grid gap-8">
      <TitleSet level={1}
        title="Password & Security"
        subtitle="Manage your account's security settings, review activity, and keep your account safe."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />

      {sections.map((section) => (
        <div key={section.title} className="grid gap-4">
          <TitleSet level={2} title={section.title} subtitle={section.description} titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
          <CardGroup>
            {section.items.map((item) => (
              <CardGroupItem
                key={item.href}
                href={withWorkingProfile(item.href, workingProfile || accountId)}
                title={item.title}
                description={item.description}
              />
            ))}
          </CardGroup>
        </div>
      ))}
    </div>
  );
}
