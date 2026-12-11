import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { TitleSet } from '@neup/components/elements/titleset';
import { Card, CardContent } from '@neup/components/ui/card';
import { getActiveAccountId } from '@/services/account/verify';
import { getAccessibleAccounts } from '@/services/manage/accounts';
import { AccountListItem } from '@/components/elements/account-item';
import { ACCESS_ACCOUNTS_SWITCH_PERMISSIONS } from '@/inapp/permissions/access-view-permissions';
import { getCurrentAccountPermission } from '@/services/user';
import { hasAnyPermission } from '@/inapp/permissions/profile-permissions';

export default async function AccessAccountsPage() {
  const accountId = await getActiveAccountId();
  if (!accountId) notFound();
  const permissions = await getCurrentAccountPermission();
  const canSwitchAccounts = hasAnyPermission(permissions, ACCESS_ACCOUNTS_SWITCH_PERMISSIONS);

  const accounts = await getAccessibleAccounts();

  return (
    <div className="grid gap-8">
      <BackButton backsTo="/access" />

      <TitleSet level={1}
        title="Accessible Accounts"
        subtitle="All accounts your profile can access."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />

      <div className="space-y-2">
        <TitleSet level={2}
          title="Accounts"
          subtitle={canSwitchAccounts ? "Switch to any account listed below." : "Accounts your profile can access."}
          titleClassName="text-lg leading-7"
          subtitleClassName="text-sm leading-6"
        />
        <Card>
          <CardContent className="p-0 divide-y">
            {accounts.length > 0 ? (
                accounts.map((account) => (
                canSwitchAccounts
                  ? <AccountListItem key={account.aid} account={account} />
                  : <div key={account.aid} className="px-4 py-4"><span className="font-medium">{account.displayName}</span></div>
              ))
            ) : (
              <div className="p-4 text-center text-muted-foreground text-sm">
                No accessible accounts found.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
