"use client"

import { useContext, useEffect, useState } from 'react'
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"

import { updateBrandLegalProfile, updateUserProfile } from "@/services/profile"
import { useToast } from "@neup/core/hooks/useToast"
import { Button } from "@neup/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@neup/components/ui/card"
import { Input } from "@neup/components/ui/input"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@neup/components/ui/form"
import { useSession } from '@/inapp/auth/session-context'
import { Checkbox } from '@neup/components/ui/checkbox'
import { Geolocation } from '@neup/core/providers/geolocation'
import { useSelectedProfilePage } from '../use-selected-profile-page'
import { CardGroupItem } from '@/components/ui/card-group'
import { Separator } from '@neup/components/ui/separator'
import { ChevronDown, FileText } from '@/components/icons'
import { cn } from '@neup/core/utils'
import { useProfileInitialData } from '../profile-initial-data';

const individualLegalFormSchema = z.object({
  nameFirst: z.string().min(1, "First name is required"),
  nameMiddle: z.string().optional(),
  nameLast: z.string().min(1, "Last name is required"),
});

const brandLegalFormSchema = z.object({
  isLegalEntity: z.boolean(),
  nameLegal: z.string().optional(),
  incorporationDate: z.string().optional(),
  headOfficeLocation: z.string().optional(),
});

type IndividualLegalFormValues = z.infer<typeof individualLegalFormSchema>;
type BrandLegalFormValues = z.infer<typeof brandLegalFormSchema>;

/** Renders the legal profile editor inside the profile page's expandable card group. */
export default function LegalProfileCard() {
    const initialProfileData = useProfileInitialData();
    const initialProfile = initialProfileData?.selectedProfile.profile;
    const [loading, setLoading] = useState(!initialProfileData);
    const { toast } = useToast();
    const geo = useContext(Geolocation);
    const {
        profile: sessionProfile,
        accountId: sessionAccountId,
        personalAccountId,
        permissions: sessionPermissions,
        refetch,
    } = useSession();
    const {
        selectedProfile,
        loadingSelectedProfile,
        targetAccountId,
        targetProfile,
        refreshSelectedProfile,
    } = useSelectedProfilePage({
        requiredPermissions: [],
        sessionAccountId,
        personalAccountId,
        sessionPermissions,
        sessionProfile,
    });

    const individualForm = useForm<IndividualLegalFormValues>({
        resolver: zodResolver(individualLegalFormSchema),
        defaultValues: { nameFirst: initialProfile?.nameFirst || "", nameMiddle: initialProfile?.nameMiddle || "", nameLast: initialProfile?.nameLast || "" },
    });
    const brandForm = useForm<BrandLegalFormValues>({
        resolver: zodResolver(brandLegalFormSchema),
        defaultValues: { isLegalEntity: initialProfile?.isLegalEntity === true, nameLegal: initialProfile?.nameLegal || "", incorporationDate: initialProfile?.dateEstablished?.slice(0, 10) || "", headOfficeLocation: initialProfile?.headOfficeLocation || "" },
    });

    useEffect(() => {
        if (!targetProfile) return;
        if (targetProfile.accountType === 'brand') {
            brandForm.reset({
                isLegalEntity: targetProfile.isLegalEntity === true,
                nameLegal: targetProfile.nameLegal || "",
                incorporationDate: targetProfile.dateEstablished ? targetProfile.dateEstablished.slice(0, 10) : "",
                headOfficeLocation: targetProfile.headOfficeLocation || "",
            });
        } else {
            individualForm.reset({
                nameFirst: targetProfile.nameFirst || "",
                nameMiddle: targetProfile.nameMiddle || "",
                nameLast: targetProfile.nameLast || "",
            });
        }
        setLoading(false);
    }, [targetProfile, individualForm, brandForm]);

    async function onIndividualSubmit(data: IndividualLegalFormValues) {
        if (!targetAccountId) {
            toast({ variant: "destructive", title: "Error", description: "Not authenticated." });
            return;
        }
        const locationString = geo?.latitude && geo?.longitude ? `${geo.latitude},${geo.longitude}` : undefined;
        const result = await updateUserProfile(targetAccountId, data, locationString);
        if (result.success) {
            toast({ title: "Success", description: "Legal name updated successfully.", className: "bg-accent text-accent-foreground" });
            selectedProfile ? await refreshSelectedProfile() : refetch();
        } else {
            toast({ variant: "destructive", title: "Error", description: result.error });
        }
    }

    async function onBrandSubmit(data: BrandLegalFormValues) {
        if (!targetAccountId) {
            toast({ variant: "destructive", title: "Error", description: "Not authenticated." });
            return;
        }
        const locationString = geo?.latitude && geo?.longitude ? `${geo.latitude},${geo.longitude}` : undefined;
        const result = await updateBrandLegalProfile(targetAccountId, {
            isLegalEntity: data.isLegalEntity,
            nameLegal: data.nameLegal,
            dateEstablished: data.incorporationDate ? new Date(`${data.incorporationDate}T00:00:00`) : undefined,
            headOfficeLocation: data.headOfficeLocation,
        }, locationString);
        if (result.success) {
            toast({ title: "Success", description: result.message, className: "bg-accent text-accent-foreground" });
            selectedProfile ? await refreshSelectedProfile() : refetch();
        } else {
            toast({ variant: "destructive", title: "Error", description: result.error });
        }
    }

    if (loading || loadingSelectedProfile || !targetProfile) {
        return <div className="h-16 animate-pulse rounded-xl bg-muted" aria-label="Loading legal profile" />;
    }

    const isBrandAccount = targetProfile.accountType === 'brand';
    const isLegalEntity = brandForm.watch('isLegalEntity');

    return (
        <CardGroupItem key={targetAccountId} id="legal-name" children={({ expanded, toggle }) => (
            <div className="w-full">
                <button type="button" aria-expanded={expanded} onClick={toggle} className="flex w-full items-center justify-between text-left text-card-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><FileText className="h-5 w-5" /></span><span><span className="block font-medium">Legal Name</span><span className="mt-1 block text-sm text-muted-foreground">Manage your legal first, middle, and last name.</span></span></span>
                    <ChevronDown className={cn('h-5 w-5 transition-transform', expanded && 'rotate-180')} />
                </button>
                <div className={cn('grid transition-[grid-template-rows,opacity] duration-[var(--card-group-transition-duration)] ease-in-out motion-reduce:transition-none', expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')} aria-hidden={!expanded} inert={!expanded}>
                    <div className="min-h-0 overflow-hidden">
                        <Separator className="my-4" />
                        {isBrandAccount ? (
                            <Form {...brandForm}>
                                <form onSubmit={brandForm.handleSubmit(onBrandSubmit)} className="space-y-6">
                                    <Card>
                                        <CardHeader>
                                            <CardTitle className="text-lg leading-7">Brand Legal Information</CardTitle>
                                            <CardDescription className="text-sm leading-6">Manage the legal identity details used for this brand account.</CardDescription>
                                        </CardHeader>
                                        <CardContent className="space-y-6">
                                            <FormField control={brandForm.control} name="isLegalEntity" render={({ field }) => (
                                                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                                                    <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                                                    <div className="space-y-1 leading-none"><FormLabel>This brand is a legal entity</FormLabel><FormMessage /></div>
                                                </FormItem>
                                            )} />
                                            {isLegalEntity && <div className="space-y-4">
                                                <FormField control={brandForm.control} name="nameLegal" render={({ field }) => <FormItem><FormLabel>Legal Name</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>} />
                                                <FormField control={brandForm.control} name="incorporationDate" render={({ field }) => <FormItem><FormLabel>Incorporation Date</FormLabel><FormControl><Input type="date" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>} />
                                                <FormField control={brandForm.control} name="headOfficeLocation" render={({ field }) => <FormItem><FormLabel>Organization Head Office Location</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>} />
                                            </div>}
                                        </CardContent>
                                    </Card>
                                    <div className="flex justify-end"><Button variant="primary" type="solid" htmlType="submit" disabled={brandForm.formState.isSubmitting}>{brandForm.formState.isSubmitting ? "Saving..." : "Save Changes"}</Button></div>
                                </form>
                            </Form>
                        ) : (
                            <Form {...individualForm}>
                                <form onSubmit={individualForm.handleSubmit(onIndividualSubmit)} className="space-y-6">
                                    <Card>
                                        <CardHeader>
                                            <CardTitle className="text-lg leading-7">Legal Name</CardTitle>
                                            <CardDescription className="text-sm leading-6">Manage your legal first, middle, and last name.</CardDescription>
                                        </CardHeader>
                                        <CardContent className="space-y-4">
                                            <FormField control={individualForm.control} name="nameFirst" render={({ field }) => <FormItem><FormLabel>First Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>} />
                                            <FormField control={individualForm.control} name="nameMiddle" render={({ field }) => <FormItem><FormLabel>Middle Name</FormLabel><FormControl><Input value={field.value ?? ''} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>} />
                                            <FormField control={individualForm.control} name="nameLast" render={({ field }) => <FormItem><FormLabel>Last Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>} />
                                        </CardContent>
                                    </Card>
                                    <div className="flex justify-end"><Button variant="primary" type="solid" htmlType="submit" disabled={individualForm.formState.isSubmitting}>{individualForm.formState.isSubmitting ? "Saving..." : "Save Changes"}</Button></div>
                                </form>
                            </Form>
                        )}
                    </div>
                </div>
            </div>
        )} />
    );
}
