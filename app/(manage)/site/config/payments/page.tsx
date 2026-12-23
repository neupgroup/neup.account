import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { checkPermissions } from '@/services/user';
import { getPaymentSettings } from '@/services/manage/site/payments';
import { PaymentSettingsForm } from '../../../config/payments/payment-settings-form.client';
import { permission } from '@neup/logica/permission';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';

const pagePermissions = [
  permission('root.payment_config.view', 'for_individual', 'page'),
];

export default async function SiteConfigPaymentsPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
  const { workingProfile } = await searchParams;
  const accountId = await getWorkingProfile(workingProfile);
  if (!accountId) notFound();
  await requireAnyPermission404(['root.payment_config.view'], accountId);
  const canView = await checkPermissions(['root.payment_config.view']);
  if (!canView) {
    notFound();
  }

  const initialSettings = await getPaymentSettings({ workingProfile: workingProfile || accountId });

  return (
    <div className="grid gap-8">
      <BackButton backsTo={withWorkingProfile("/site/config", workingProfile || accountId)} />
      <div>
        <h1 className="font-bold tracking-tight text-2xl leading-8">Payment Settings</h1>
        <p className="text-muted-foreground text-sm leading-6">
          Define payment details used by the website checkout and billing flows.
        </p>
      </div>
      <PaymentSettingsForm initialSettings={initialSettings} workingProfile={workingProfile || accountId} />
    </div>
  );
}
