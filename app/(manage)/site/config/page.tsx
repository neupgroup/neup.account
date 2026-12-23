import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CreditCard, Globe, ArrowRight, Camera } from '@/components/icons';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { BackButton } from '@neup/components/elements/backButton';
import { checkPermissions } from '@/services/user';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { permission } from '@neup/logica/permission';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';

export const metadata: Metadata = formMetadata({ title: 'Site Configuration' });

const pagePermissions = [
  permission('root.payment_config.view', 'for_individual', 'page'),
  permission('root.display_images.view', 'for_individual', 'page'),
];

const configItems = [
  {
    href: '/site/config/socials',
    title: 'Social Accounts',
    description: 'Define social links shown in the website footer.',
    icon: Globe,
  },
  {
    href: '/site/config/payments',
    title: 'Payment Settings',
    description: 'Define payment details used across the website.',
    icon: CreditCard,
  },
  {
    href: '/site/config/displayImages',
    title: 'Display Images',
    description: 'Manage display-image resources and metadata.',
    icon: Camera,
  },
];

export default async function SiteConfigPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
  const { workingProfile } = await searchParams;
  const accountId = await getWorkingProfile(workingProfile);
  if (!accountId) notFound();
  const [canViewPaymentConfig, canViewDisplayImages] = await Promise.all([
    checkPermissions(['root.payment_config.view']),
    checkPermissions(['root.display_images.view']),
  ]);

  if (!canViewPaymentConfig && !canViewDisplayImages) {
    notFound();
  }

  const visibleItems = configItems.filter((item) => {
    if (item.href === '/site/config/displayImages') return canViewDisplayImages;
    return canViewPaymentConfig;
  });

  return (
    <div className="grid gap-8">
      <BackButton backsTo={withWorkingProfile("/home", workingProfile || accountId)} />

      <TitleSet level={1}
        title="Configurations"
        subtitle="Set website payment settings, footer social media accounts, and app branding."
        titleClassName="text-2xl leading-8"
        subtitleClassName="text-sm leading-6"
      />

      <CardGroup>
        {visibleItems.map((item) => (
          <CardGroupItem key={item.href} href={withWorkingProfile(item.href, workingProfile || accountId)} className="min-h-24">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <span className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
                <item.icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-semibold leading-7">{item.title}</span>
                <span className="block text-sm leading-6 text-muted-foreground">{item.description}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </div>
          </CardGroupItem>
        ))}
      </CardGroup>
    </div>
  );
}
