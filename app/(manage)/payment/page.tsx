
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { checkPermissions } from '@/services/user';
import { Alert, AlertDescription, AlertTitle } from "@neup/components/ui/alert";
import { TitleSet } from '@neup/components/elements/titleset';
import { Ban } from "@/components/icons";
import { permission } from '@neup/logica/permission';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { notFound } from 'next/navigation';

const pagePermissions = [
    permission('payment.method.show', 'for_individual', 'page'),
    permission('payment.transactions.show', 'for_individual', 'page'),
    permission('payment.subscriptions.show', 'for_individual', 'page'),
    permission('payment.purchase_neup_pro.view', 'for_individual', 'page'),
];

export default async function PaymentSubscriptionPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
    const { workingProfile: requestedWorkingProfile } = await searchParams;
    const workingProfile = await getWorkingProfile(requestedWorkingProfile);
    if (!workingProfile) notFound();
    const [canViewMethods, canViewHistory, canViewSubscriptions, canViewNeupPro] = await Promise.all([
        checkPermissions(['payment.method.show'], workingProfile),
        checkPermissions(['payment.transactions.show'], workingProfile),
        checkPermissions(['payment.subscriptions.show'], workingProfile),
        checkPermissions(['payment.purchase_neup_pro.view'], workingProfile),
    ]);

    const features = [
        {
            iconKey: 'payment',
            title: "Payment Methods",
            description: "Manage your saved payment methods.",
            href: "https://neupgroup.com/wallet/methods",
            isExternal: true,
            show: canViewMethods,
        },
        {
            iconKey: 'history',
            title: "Transactions History",
            description: "View your past purchases and transactions.",
            href: "https://neupgroup.com/wallet/history?source=neup",
            isExternal: true,
            show: canViewHistory,
        },
        {
            iconKey: 'wallet',
            title: "Subscriptions",
            description: "Manage your active subscriptions with Neup and third-parties.",
            href: "https://neupgroup.com/wallet/subscriptions",
            isExternal: true,
            show: canViewSubscriptions,
        },
        {
            iconKey: 'gem',
            title: "Purchase Neup.Pro",
            description: "Upgrade your account to access premium features.",
            href: `/payment/neup.pro?workingProfile=${encodeURIComponent(workingProfile)}`,
            show: canViewNeupPro,
        },
    ] as const;

    const visibleFeatures = features.filter(f => f.show);

    return (
        <div className="grid gap-8">
            <TitleSet level={1}
                title="Payment & Subscription"
                subtitle="Manage your billing information, subscriptions, and view purchase history."
                titleClassName="text-2xl leading-8"
                subtitleClassName="text-sm leading-6"
            />
             <div className="grid gap-4">
                <TitleSet level={2}
                    title="Your Wallet"
                    subtitle="Review your payment settings and upgrade your plan."
                    titleClassName="text-lg leading-7"
                    subtitleClassName="text-sm leading-6"
                />
                {visibleFeatures.length > 0 ? (
                    <CardGroup>
                        {visibleFeatures.map((feature) => (
                            <CardGroupItem
                                key={feature.href}
                                href={feature.href}
                                external={'isExternal' in feature && feature.isExternal}
                                iconKey={feature.iconKey}
                                title={feature.title}
                                description={feature.description}
                            />
                        ))}
                    </CardGroup>
                ) : (
                    <div className="p-4 text-center text-sm text-muted-foreground">
                        You do not have permission to view payment and subscription settings.
                    </div>
                )}
            </div>
        </div>
    );
}
