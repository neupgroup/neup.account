
"use client"

import { useEffect, useState } from 'react'
import { notFound } from 'next/navigation'
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"

import { getProfileContacts, updateUserProfile } from "@/services/profile"
import { useToast } from "@neup/core/hooks/useToast"

import { Skeleton } from '@neup/components/ui/skeleton'
import { Button } from "@neup/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@neup/components/ui/card"
import { Input } from "@neup/components/ui/input"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@neup/components/ui/form"
import { PhoneInput } from "@neup/components/ui/phone-input"
import { useSession } from '@/inapp/auth/session-context'
import { BackButton } from '@neup/components/elements/backButton'
import { Separator } from '@neup/components/ui/separator'
import { CardGroupItem } from '@/components/ui/card-group'
import { ChevronDown, Contact } from '@/components/icons'
import { cn } from '@neup/core/utils'
import { PROFILE_SECTION_PERMISSIONS, PROFILE_READ_PERMISSION, hasAnyPermission } from '@/inapp/permissions/profile-permissions'
import { permission } from '@neup/logica/permission';
import { useSelectedProfilePage } from '../use-selected-profile-page';
import { useProfileInitialData } from '../profile-initial-data';

const pagePermissions = [
  permission(PROFILE_READ_PERMISSION, 'for_individual', 'page'),
];

const contactFormSchema = z.object({
  primaryPhone: z.string().optional(),
  secondaryPhone: z.string().optional(),
  permanentLocation: z.string().optional(),
  currentLocation: z.string().optional(),
  workLocation: z.string().optional(),
  otherLocation: z.string().optional(),
});

type ContactFormValues = z.infer<typeof contactFormSchema>;

export default function ContactPage({ inline = false }: { inline?: boolean } = {}) {
    const initialProfileData = useProfileInitialData();
    const [loading, setLoading] = useState(!initialProfileData);
    const { toast } = useToast();
    const {
        profile: sessionProfile,
        accountId: sessionAccountId,
        personalAccountId,
        permissions: sessionPermissions,
        loading: sessionLoading,
    } = useSession();
    const {
        selectedProfileDenied,
        hasFullPersonalAccess,
        loadingSelectedProfile,
        targetAccountId,
        targetPermissions,
        profileBackHref,
    } = useSelectedProfilePage({
        requiredPermissions: inline ? [] : PROFILE_SECTION_PERMISSIONS.contact,
        sessionAccountId,
        personalAccountId,
        sessionPermissions,
        sessionProfile,
    });

    if (!inline && selectedProfileDenied) {
        notFound();
    }

    if (!inline && !sessionLoading && !loadingSelectedProfile && !hasFullPersonalAccess && !hasAnyPermission(targetPermissions, PROFILE_SECTION_PERMISSIONS.contact)) {
        notFound();
    }

    const form = useForm<ContactFormValues>({
        resolver: zodResolver(contactFormSchema),
        defaultValues: {
            primaryPhone: initialProfileData?.contacts.primaryPhone || "",
            secondaryPhone: initialProfileData?.contacts.secondaryPhone || "",
            permanentLocation: initialProfileData?.contacts.permanentLocation || "",
            currentLocation: initialProfileData?.contacts.currentLocation || "",
            workLocation: initialProfileData?.contacts.workLocation || "",
            otherLocation: initialProfileData?.contacts.otherLocation || "",
        },
    });

    const watchPrimaryPhone = useWatch({ control: form.control, name: "primaryPhone" });
    const watchPermanentLocation = useWatch({ control: form.control, name: "permanentLocation" });
    const watchCurrentLocation = useWatch({ control: form.control, name: "currentLocation" });
    const watchWorkLocation = useWatch({ control: form.control, name: "workLocation" });

    useEffect(() => {
        if (initialProfileData) {
            form.reset({
                primaryPhone: initialProfileData.contacts.primaryPhone || "",
                secondaryPhone: initialProfileData.contacts.secondaryPhone || "",
                permanentLocation: initialProfileData.contacts.permanentLocation || "",
                currentLocation: initialProfileData.contacts.currentLocation || "",
                workLocation: initialProfileData.contacts.workLocation || "",
                otherLocation: initialProfileData.contacts.otherLocation || "",
            });
            setLoading(false);
            return;
        }
        if (targetAccountId) {
            const fetchData = async () => {
                const contactsData = await getProfileContacts(targetAccountId);
                form.reset({
                    primaryPhone: contactsData.primaryPhone || "",
                    secondaryPhone: contactsData.secondaryPhone || "",
                    permanentLocation: contactsData.permanentLocation || "",
                    currentLocation: contactsData.currentLocation || "",
                    workLocation: contactsData.workLocation || "",
                    otherLocation: contactsData.otherLocation || "",
                });
                setLoading(false);
            }
            fetchData();
        }
    }, [initialProfileData, targetAccountId, form]);

    async function onSubmit(data: ContactFormValues) {
        if (!targetAccountId) {
            toast({ variant: "destructive", title: "Error", description: "Not authenticated." });
            return;
        }

        const result = await updateUserProfile(targetAccountId, data);

        if (result.success) {
            toast({ title: "Success", description: "Contact information updated successfully.", className: "bg-accent text-accent-foreground" });
        } else {
            toast({ variant: "destructive", title: "Error", description: result.error });
        }
    }
    
    if (loading || loadingSelectedProfile) {
        return inline ? <div className="h-16 animate-pulse rounded-xl bg-muted" aria-label="Loading contact information" /> : <Skeleton className="h-64 w-full" />
    }

    return (
        <div className={inline ? 'contents' : 'space-y-8'}>
            {!inline && <BackButton backsTo={profileBackHref} />}
            {inline ? <CardGroupItem key={targetAccountId} id="contact-information" children={({ expanded, toggle }) => (
              <div className="w-full">
                <button type="button" aria-expanded={expanded} onClick={toggle} className="flex w-full items-center justify-between text-left text-card-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><Contact className="h-5 w-5" /></span><span><span className="block font-medium">Contact Information</span><span className="mt-1 block text-sm text-muted-foreground">Manage your phone numbers and addresses.</span></span></span>
                    <ChevronDown className={cn('h-5 w-5 transition-transform', expanded && 'rotate-180')} />
                </button>
                <div className={cn('grid transition-[grid-template-rows,opacity] duration-[var(--card-group-transition-duration)] ease-in-out motion-reduce:transition-none', expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')} aria-hidden={!expanded} inert={!expanded}>
                  <div className="min-h-0 overflow-hidden"><Separator className="my-4" />
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                    <Card>
                        <CardHeader><CardTitle className="text-lg leading-7">Contact Information</CardTitle><CardDescription className="text-sm leading-6">Manage your phone numbers and locations.</CardDescription></CardHeader>
                        <CardContent className="space-y-6">
                            <div className="space-y-2">
                                <FormLabel>Phone</FormLabel>
                                <FormField control={form.control} name="primaryPhone" render={({ field }) => ( <FormItem className="space-y-0"><FormControl><PhoneInput placeholder="Primary Phone" value={field.value ?? ''} onChange={field.onChange} className="border-b rounded-none border-x-0 border-t-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1" /></FormControl><FormMessage /></FormItem> )} />
                                {!!watchPrimaryPhone && <FormField control={form.control} name="secondaryPhone" render={({ field }) => ( <FormItem className="space-y-0"><FormControl><PhoneInput placeholder="Secondary Phone" value={field.value ?? ''} onChange={field.onChange} className="border-b rounded-none border-x-0 border-t-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1" /></FormControl><FormMessage /></FormItem> )} />}
                            </div>
                            <Separator />
                            <div className="space-y-2">
                                <FormLabel>Location</FormLabel>
                                <FormField control={form.control} name="permanentLocation" render={({ field }) => ( <FormItem className="space-y-0"><FormControl><Input placeholder="Permanent Location" value={field.value ?? ''} onChange={field.onChange} className="border-b rounded-none border-x-0 border-t-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1" /></FormControl><FormMessage /></FormItem> )} />
                                {!!watchPermanentLocation && <FormField control={form.control} name="currentLocation" render={({ field }) => ( <FormItem className="space-y-0"><FormControl><Input placeholder="Current Location" value={field.value ?? ''} onChange={field.onChange} className="border-b rounded-none border-x-0 border-t-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1" /></FormControl><FormMessage /></FormItem> )} />}
                                {!!watchPermanentLocation && !!watchCurrentLocation && <FormField control={form.control} name="workLocation" render={({ field }) => ( <FormItem className="space-y-0"><FormControl><Input placeholder="Work Location" value={field.value ?? ''} onChange={field.onChange} className="border-b rounded-none border-x-0 border-t-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1" /></FormControl><FormMessage /></FormItem> )} />}
                                {!!watchPermanentLocation && !!watchCurrentLocation && !!watchWorkLocation && <FormField control={form.control} name="otherLocation" render={({ field }) => ( <FormItem className="space-y-0"><FormControl><Input placeholder="Other Location" value={field.value ?? ''} onChange={field.onChange} className="border-b rounded-none border-x-0 border-t-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1" /></FormControl><FormMessage /></FormItem> )} />}
                            </div>
                        </CardContent>
                    </Card>
                    <div className="flex justify-end"><Button variant="primary" type="solid" htmlType="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "Saving..." : "Save Changes"}</Button></div>
                </form>
            </Form>
                  </div>
                </div>
              </div>
            )} /> : (
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg leading-7">Contact Information</CardTitle>
                            <CardDescription className="text-sm leading-6">Manage your phone numbers and locations.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="space-y-2">
                                <FormLabel>Phone</FormLabel>
                                <FormField control={form.control} name="primaryPhone" render={({ field }) => ( <FormItem className="space-y-0"><FormControl><PhoneInput placeholder="Primary Phone" value={field.value ?? ''} onChange={field.onChange} className="border-b rounded-none border-x-0 border-t-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1" /></FormControl><FormMessage /></FormItem> )} />
                                {!!watchPrimaryPhone && (
                                    <FormField control={form.control} name="secondaryPhone" render={({ field }) => ( <FormItem className="space-y-0"><FormControl><PhoneInput placeholder="Secondary Phone" value={field.value ?? ''} onChange={field.onChange} className="border-b rounded-none border-x-0 border-t-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1" /></FormControl><FormMessage /></FormItem> )} />
                                )}
                            </div>
                            
                            <Separator />

                            <div className="space-y-2">
                                <FormLabel>Location</FormLabel>
                                 <FormField control={form.control} name="permanentLocation" render={({ field }) => ( <FormItem className="space-y-0"><FormControl><Input placeholder="Permanent Location" value={field.value ?? ''} onChange={field.onChange} className="border-b rounded-none border-x-0 border-t-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1" /></FormControl><FormMessage /></FormItem> )} />
                                 {!!watchPermanentLocation && (
                                     <FormField control={form.control} name="currentLocation" render={({ field }) => ( <FormItem className="space-y-0"><FormControl><Input placeholder="Current Location" value={field.value ?? ''} onChange={field.onChange} className="border-b rounded-none border-x-0 border-t-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1" /></FormControl><FormMessage /></FormItem> )} />
                                 )}
                                  {!!watchPermanentLocation && !!watchCurrentLocation && (
                                     <FormField control={form.control} name="workLocation" render={({ field }) => ( <FormItem className="space-y-0"><FormControl><Input placeholder="Work Location" value={field.value ?? ''} onChange={field.onChange} className="border-b rounded-none border-x-0 border-t-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1" /></FormControl><FormMessage /></FormItem> )} />
                                 )}
                                  {!!watchPermanentLocation && !!watchCurrentLocation && !!watchWorkLocation && (
                                     <FormField control={form.control} name="otherLocation" render={({ field }) => ( <FormItem className="space-y-0"><FormControl><Input placeholder="Other Location" value={field.value ?? ''} onChange={field.onChange} className="border-b rounded-none border-x-0 border-t-0 focus-visible:ring-0 focus-visible:ring-offset-0 px-1" /></FormControl><FormMessage /></FormItem> )} />
                                 )}
                            </div>
                        </CardContent>
                    </Card>
                     <div className="flex justify-end">
                        <Button variant="primary" type="solid" htmlType="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? "Saving..." : "Save Changes"}
                        </Button>
                    </div>
                </form>
            </Form>
            )}
        </div>
    )
}
