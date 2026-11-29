
"use client"

import { useEffect, useState } from 'react'
import { notFound } from 'next/navigation'
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"

import { getProfileNeupIds, updateUserProfile } from "@/services/profile"
import { useToast } from "@neup/core/hooks/useToast"

import { Skeleton } from '@neup/components/ui/skeleton'
import { Button } from "@neup/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@neup/components/ui/card"
import { Input } from "@neup/components/ui/input"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@neup/components/ui/form"
import { Label } from '@neup/components/ui/label'
import { Badge } from '@neup/components/ui/badge'
import { useSession } from '@/inapp/auth/session-context'
import { BackButton } from '@neup/components/elements/backButton'
import { PROFILE_SECTION_PERMISSIONS, hasAnyPermission } from '@/inapp/permissions/profile-permissions'
import { permission } from '@neup/logica/permission';
import { useSelectedProfilePage } from '../use-selected-profile-page';

const pagePermissions = [
  permission('profile.neupid.view.self', 'for_individual', 'page'),
  permission('profile.neupid.update.self', 'for_individual', 'page'),
  permission('profile.neupid.request.self', 'for_individual', 'page'),
  permission('profile.neupid.remove.self', 'for_individual', 'page'),
];


const neupidFormSchema = z.object({
  newNeupIdRequest: z.string().optional(),
});

type NeupidFormValues = z.infer<typeof neupidFormSchema>;

export default function NeupidPage() {
    const [neupIds, setNeupIds] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();
    const {
        profile: sessionProfile,
        accountId: sessionAccountId,
        permissions: sessionPermissions,
        loading: sessionLoading,
    } = useSession();
    const {
        selectedProfileDenied,
        loadingSelectedProfile,
        targetAccountId,
        targetPermissions,
        profileBackHref,
    } = useSelectedProfilePage({
        requiredPermissions: PROFILE_SECTION_PERMISSIONS.neupid,
        sessionAccountId,
        sessionPermissions,
        sessionProfile,
    });
    const [isPro, setIsPro] = useState(false);

    if (selectedProfileDenied) {
        notFound();
    }

    if (!sessionLoading && !loadingSelectedProfile && !hasAnyPermission(targetPermissions, PROFILE_SECTION_PERMISSIONS.neupid)) {
        notFound();
    }

    const form = useForm<NeupidFormValues>({
        resolver: zodResolver(neupidFormSchema),
        defaultValues: { newNeupIdRequest: "" },
    });

    useEffect(() => {
        if (!targetAccountId) return;

        const fetchData = async () => {
            const [neupIdsData] = await Promise.all([
                getProfileNeupIds(targetAccountId),
            ]);

            setNeupIds(neupIdsData.map((row) => row.id));
            setLoading(false);
        }

        fetchData();
    }, [targetAccountId]);

    async function onSubmit(data: NeupidFormValues) {
        if (!targetAccountId) {
            toast({ variant: "destructive", title: "Error", description: "Not authenticated." });
            return;
        }
        
        const result = await updateUserProfile(targetAccountId, {}, data.newNeupIdRequest);

        if (result.success) {
            toast({ title: "Success", description: "NeupID request sent successfully.", className: "bg-accent text-accent-foreground" });
            form.reset({ newNeupIdRequest: "" });
            if (data.newNeupIdRequest) {
                setNeupIds(prev => [...prev, `${data.newNeupIdRequest} (pending)`])
            }
        } else {
            toast({ variant: "destructive", title: "Error", description: result.error });
        }
    }
    
    const neupIdLimit = isPro ? 2 : 1;
    const canRequestNeupId = neupIds.length < neupIdLimit;

    if (loading || loadingSelectedProfile) {
        return <Skeleton className="h-64 w-full" />
    }

    return (
        <div className="space-y-8">
            <BackButton backsTo={profileBackHref} />
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg leading-7">NeupID and Identities</CardTitle>
                            <CardDescription className="text-sm leading-6">Manage your unique identifiers and request new ones.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <Label>Associated NeupIDs</Label>
                                <div className="flex flex-wrap gap-2">
                                    {neupIds.map((id) => (
                                        <Badge key={id} variant="secondary">{id}</Badge>
                                    ))}
                                </div>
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
                    <div className="flex justify-end">
                        <Button variant="primary" type="solid" htmlType="submit" disabled={form.formState.isSubmitting || !canRequestNeupId}>
                            {form.formState.isSubmitting ? "Sending Request..." : "Request NeupID"}
                        </Button>
                    </div>
                </form>
            </Form>
        </div>
    )
}
