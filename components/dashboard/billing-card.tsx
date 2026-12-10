
"use client"

import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { Wallet, Gem } from '@/components/icons';
import { TitleSet } from '@neup/components/elements/titleset';
import { useEffect, useState } from 'react';
import { Skeleton } from '@neup/components/ui/skeleton';

function BillingCardSkeleton() {
    return (
         <div className="space-y-2">
            <div className="space-y-1">
                <Skeleton className="h-6 w-1/4" />
                <Skeleton className="h-4 w-2/5" />
            </div>
            <CardGroupSkeleton count={2} />
        </div>
    )
}


export function BillingCard() {
    const [loading, setLoading] = useState(true);
    const [plan, setPlan] = useState("Neup.Pro");
    const [nextCharge, setNextCharge] = useState("$29.00 on Nov 1, 2024");
    
    useEffect(() => {
        // Mock fetching data
        const timer = setTimeout(() => {
            setLoading(false);
        }, 1000);
        return () => clearTimeout(timer);
    }, [])

    const billingItems = [
        { href: '/payment', icon: Wallet, title: 'Manage Subscription', description: `Your next charge is ${nextCharge}.` },
        { href: 'https://neupgroup.com/wallet/history?source=neup', icon: Gem, title: 'Upgrade Plan', description: 'Unlock premium features by upgrading your plan.', isExternal: true },
    ]
    
    if(loading) {
        return <BillingCardSkeleton />;
    }

    return (
         <div className="space-y-2">
            <TitleSet level={1}
                title="Billing & Subscription"
                subtitle={`Your current plan is ${plan}.`} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6"
            />
            <CardGroup>
                {billingItems.map((item) => (
                    <CardGroupItem
                        key={item.href}
                        href={item.href}
                        external={item.isExternal}
                        icon={item.icon}
                        title={item.title}
                        description={item.description}
                    />
                ))}
            </CardGroup>
        </div>
    );
}
