"use client"

import { useEffect, useState } from 'react'
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"

import { getProfileNeupIds, updateUserProfile } from "@/services/profile"
import { useToast } from "@neup/core/hooks/useToast"
import { Button } from "@neup/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@neup/components/ui/card"
import { Input } from "@neup/components/ui/input"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@neup/components/ui/form"
import { Label } from '@neup/components/ui/label'
import { Badge } from '@neup/components/ui/badge'
import { useSession } from '@/inapp/auth/session-context'
import { useSelectedProfilePage } from '../use-selected-profile-page'
import { CardGroupItem } from '@/components/ui/card-group'
import { Separator } from '@neup/components/ui/separator'
import { AtSign, ChevronDown } from '@/components/icons'
import { cn } from '@neup/core/utils'
import { useProfileInitialData } from '../profile-initial-data';

const neupidFormSchema = z.object({
  newNeupIdRequest: z.string().optional(),
});

type NeupidFormValues = z.infer<typeof neupidFormSchema>;

/** Renders NeupID management inside the profile page's expandable card group. */
export default function NeupidProfileCard() {
    const initialProfileData = useProfileInitialData();
    const [neupIds, setNeupIds] = useState<string[]>(initialProfileData?.neupIds ?? []);
    const [loading, setLoading] = useState(!initialProfileData);
    const [isPro] = useState(false);
    const { toast } = useToast();
    const {
        profile: sessionProfile,
        accountId: sessionAccountId,
        personalAccountId,
        permissions: sessionPermissions,
    } = useSession();
    const { loadingSelectedProfile, targetAccountId } = useSelectedProfilePage({
        requiredPermissions: [],
        sessionAccountId,
        personalAccountId,
        sessionPermissions,
        sessionProfile,
    });

    const form = useForm<NeupidFormValues>({
        resolver: zodResolver(neupidFormSchema),
        defaultValues: { newNeupIdRequest: "" },
    });

    useEffect(() => {
        if (initialProfileData) {
            setNeupIds(initialProfileData.neupIds);
            setLoading(false);
            return;
        }
        if (!targetAccountId) return;
        let active = true;
        const fetchNeupIds = async () => {
            try {
                const neupIdsData = await getProfileNeupIds(targetAccountId);
                if (active) setNeupIds(neupIdsData.map((row) => row.id));
            } finally {
                if (active) setLoading(false);
            }
        };
        void fetchNeupIds();
        return () => { active = false; };
    }, [initialProfileData, targetAccountId]);

    async function onSubmit(data: NeupidFormValues) {
        if (!targetAccountId) {
            toast({ variant: "destructive", title: "Error", description: "Not authenticated." });
            return;
        }
        const result = await updateUserProfile(targetAccountId, {}, data.newNeupIdRequest);
        if (result.success) {
            toast({ title: "Success", description: "NeupID request sent successfully.", className: "bg-accent text-accent-foreground" });
            form.reset({ newNeupIdRequest: "" });
            if (data.newNeupIdRequest) setNeupIds((previous) => [...previous, `${data.newNeupIdRequest} (pending)`]);
        } else {
            toast({ variant: "destructive", title: "Error", description: result.error });
        }
    }

    if (loading || loadingSelectedProfile) {
        return <div className="h-16 animate-pulse rounded-xl bg-muted" aria-label="Loading NeupIDs" />;
    }

    const neupIdLimit = isPro ? 2 : 1;
    const canRequestNeupId = neupIds.length < neupIdLimit;

    return (
        <CardGroupItem key={targetAccountId} id="neupid" children={({ expanded, toggle }) => (
            <div className="w-full">
                <button type="button" aria-expanded={expanded} onClick={toggle} className="flex w-full items-center justify-between text-left text-card-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><AtSign className="h-5 w-5" /></span><span><span className="block font-medium">NeupID</span><span className="mt-1 block text-sm text-muted-foreground">Manage your unique NeupIDs.</span></span></span>
                    <ChevronDown className={cn('h-5 w-5 transition-transform', expanded && 'rotate-180')} />
                </button>
                <div className={cn('grid transition-[grid-template-rows,opacity] duration-[var(--card-group-transition-duration)] ease-in-out motion-reduce:transition-none', expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')} aria-hidden={!expanded} inert={!expanded}>
                    <div className="min-h-0 overflow-hidden">
                        <Separator className="my-4" />
                        <Form {...form}>
                            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                                <Card>
                                    <CardHeader>
                                        <CardTitle className="text-lg leading-7">NeupID and Identities</CardTitle>
                                        <CardDescription className="text-sm leading-6">Manage your unique identifiers and request new ones.</CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <div className="space-y-2">
                                            <Label>Associated NeupIDs</Label>
                                            <div className="flex flex-wrap gap-2">{neupIds.map((id) => <Badge key={id} variant="secondary">{id}</Badge>)}</div>
                                        </div>
                                        {canRequestNeupId ? (
                                            <FormField control={form.control} name="newNeupIdRequest" render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Request New NeupID</FormLabel>
                                                    <FormControl><Input placeholder="Enter desired NeupID" value={field.value ?? ''} onChange={field.onChange} /></FormControl>
                                                    <FormDescription>Your request will be sent for admin approval. You can request up to {neupIdLimit} NeupIDs.</FormDescription>
                                                    <FormMessage />
                                                </FormItem>
                                            )} />
                                        ) : (
                                            <FormItem>
                                                <FormLabel>Request New NeupID</FormLabel>
                                                <FormControl><Input placeholder="You have reached your NeupID limit" disabled /></FormControl>
                                                <FormDescription>Upgrade to Pro to request more NeupIDs, or contact an administrator.</FormDescription>
                                            </FormItem>
                                        )}
                                    </CardContent>
                                </Card>
                                <div className="flex justify-end"><Button variant="primary" type="solid" htmlType="submit" disabled={form.formState.isSubmitting || !canRequestNeupId}>{form.formState.isSubmitting ? "Sending Request..." : "Request NeupID"}</Button></div>
                            </form>
                        </Form>
                    </div>
                </div>
            </div>
        )} />
    );
}
