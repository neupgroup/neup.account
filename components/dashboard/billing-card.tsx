
"use client"

import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { Wallet, Gem } from '@/components/icons';
import { TitleSet } from '@neup/components/elements/titleset';
import { useEffect, useState } from 'react';
import { Skeleton } from '@neup/components/ui/skeleton';

// Renders loading placeholders for the billing actions while keeping the heading visible.
function BillingCardSkeleton() {
    return (
         <div>
            <CardGroupSkeleton count={2} />
        </div>
    )
}

// Shows the account's billing summary and its available billing actions.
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
    
    return (
         <div className="space-y-2">
            <TitleSet level={1}
                title="Billing & Subscription"
                subtitle={`Your current plan is ${plan}.`} titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6"
            />
            {loading ? (
                <BillingCardSkeleton />
            ) : (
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
            )}
        </div>
    );
}
