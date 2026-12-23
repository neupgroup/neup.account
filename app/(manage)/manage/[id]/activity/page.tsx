'use client';

import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { BackButton } from "@neup/components/elements/backButton";
import { ActivityList } from "./activity-list";
import { getAccountBasics, type AccountBasics } from "@/services/manage/accounts";
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';

export default function UserActivityPage() {
    const params = useParams<{ id: string }>();
    const searchParams = useSearchParams();
    const workingProfile = searchParams.get('workingProfile');
    const [account, setAccount] = useState<AccountBasics | null>(null);
    const [, startTransition] = useTransition();

    useEffect(() => {
        startTransition(async () => {
            const result = await getAccountBasics(params.id);
            setAccount(result);
        });
    }, [params.id]);

    const isGuest = account?.accountType === 'guest';

    const description = !account
        ? null
        : isGuest
        ? `Recent activities on Guest Account (${params.id})`
        : `Recent activity on Account of ${account.displayName ?? 'Unnamed Account'}${account.neupId ? ` (@${account.neupId})` : ''}`;

    return (
         <div className="grid gap-8">
            <BackButton backsTo={withWorkingProfile(`/manage/${params.id}`, workingProfile)} />
            <div>
                <h1 className="font-bold tracking-tight text-2xl leading-8">Account Activity</h1>
                <p className="text-muted-foreground text-sm leading-6">
                    {description ?? `Recent activity log for account ID: ${params.id}.`}
                </p>
            </div>
            <ActivityList accountId={params.id} />
        </div>
    )
}
