
import { Card, CardContent } from "@neup/components/ui/card";
import React from "react";
import { checkPermissions } from '@/services/user';
import { Alert, AlertDescription, AlertTitle } from "@neup/components/ui/alert";
import { ListItem } from "@/components/ui/ListItem";
import { TitleSet } from '@neup/components/elements/titleset';
import { CreditCard, History, Wallet, Gem, Ban } from "@/components/icons";
import { permission } from '@neup/logica/permission';

const pagePermissions = [
    permission('payment.method.show', 'for_individual', 'page'),
    permission('payment.transactions.show', 'for_individual', 'page'),
    permission('payment.subscriptions.show', 'for_individual', 'page'),
    permission('payment.purchase_neup_pro.view', 'for_individual', 'page'),
];

export default async function PaymentSubscriptionPage() {
    const [canViewMethods, canViewHistory, canViewSubscriptions, canViewNeupPro] = await Promise.all([
        checkPermissions(['payment.method.show']),
        checkPermissions(['payment.transactions.show']),
        checkPermissions(['payment.subscriptions.show']),
        checkPermissions(['payment.purchase_neup_pro.view']),
    ]);

    const features = [
        {
            icon: CreditCard,
            title: "Payment Methods",
            description: "Manage your saved payment methods.",
            href: "https://neupgroup.com/wallet/methods",
            isExternal: true,
            show: canViewMethods,
        },
        {
            icon: History,
            title: "Transactions History",
            description: "View your past purchases and transactions.",
            href: "https://neupgroup.com/wallet/history?source=neup",
            isExternal: true,
            show: canViewHistory,
        },
        {
            icon: Wallet,
            title: "Subscriptions",
            description: "Manage your active subscriptions with Neup and third-parties.",
            href: "https://neupgroup.com/wallet/subscriptions",
            isExternal: true,
            show: canViewSubscriptions,
        },
        {
            icon: Gem,
            title: "Purchase Neup.Pro",
            description: "Upgrade your account to access premium features.",
            href: "/payment/neup.pro",
            show: canViewNeupPro,
        },
    ];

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
                <Card>
                    <CardContent className="divide-y p-0">
                        {visibleFeatures.length > 0 ? (
                            visibleFeatures.map((feature, index) => (
                                <ListItem key={index} {...feature} />
                            ))
                        ) : (
                             <div className="p-4 text-center text-sm text-muted-foreground">
                                You do not have permission to view payment and subscription settings.
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
