import React from 'react';
import { Card, CardContent } from '@neup/components/ui/card';
import { ListItem } from '@/components/ui/ListItem';
import { TitleSet } from '@neup/components/elements/titleset';
import { permission } from '@neup/logica/permission';
import { notFound } from 'next/navigation';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { hasAnyPermission } from '@/inapp/permissions/profile-permissions';
import { SECURITY_HUB_ITEMS, SECURITY_HUB_PERMISSIONS } from '@/inapp/permissions/security-permissions';
import { getCurrentAccountPermission } from '@/services/user';
import { getActiveAccountId } from '@/services/account/verify';

const pagePermissions = [
    permission('security.pass.modify.self', 'for_individual', 'page'),
    permission('security.totp.add.self', 'for_individual', 'page'),
    permission('security.totp.remove.self', 'for_individual', 'page'),
    permission('security.backup_codes.view.self', 'for_individual', 'page'),
    permission('security.backup_codes.create.self', 'for_individual', 'page'),
    permission('security.recovery_accounts.view.self', 'for_individual', 'page'),
    permission('security.recovery_accounts.add.self', 'for_individual', 'page'),
    permission('security.recovery_accounts.remove.self', 'for_individual', 'page'),
    permission('security.recovery_phone.view.self', 'for_individual', 'page'),
    permission('security.recovery_phone.add.self', 'for_individual', 'page'),
    permission('security.recovery_phone.remove.self', 'for_individual', 'page'),
    permission('security.recovery_email.view.self', 'for_individual', 'page'),
    permission('security.recovery_email.add.self', 'for_individual', 'page'),
    permission('security.recovery_email.remove.self', 'for_individual', 'page'),
    permission('security.login_devices.view.self', 'for_individual', 'page'),
    permission('security.recent_activities.view.self', 'for_individual', 'page'),
    permission('access.connection.view.self', 'for_individual', 'page'),
    permission('access.connection.add.self', 'for_individual', 'page'),
    permission('access.connection.remove.self', 'for_individual', 'page'),
    permission('access.application.view.self', 'for_individual', 'page'),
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

export default async function SecurityPage() {
  const accountId = await getActiveAccountId();
  if (!accountId) {
    notFound();
  }

  await requireAnyPermission404(SECURITY_HUB_PERMISSIONS);

  const permissions = await getCurrentAccountPermission();
  const visibleItems = SECURITY_HUB_ITEMS.filter((item) => hasAnyPermission(permissions, item.permissions));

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
          <Card>
            <CardContent className="divide-y p-2">
              {section.items.map((item) => (
                <ListItem key={item.href} href={item.href} title={item.title} description={item.description} />
              ))}
            </CardContent>
          </Card>
        </div>
      ))}
    </div>
  );
}
