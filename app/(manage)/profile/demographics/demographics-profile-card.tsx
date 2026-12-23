"use client"

import { useEffect, useState } from 'react'
import { notFound } from 'next/navigation'
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { format } from "date-fns"

import { updateUserProfile, parseDateString } from "@/services/profile"
import { useToast } from "@neup/core/hooks/useToast"
import { cn } from '@neup/core/utils'

import { Skeleton } from '@neup/components/ui/skeleton'
import { Button } from "@neup/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@neup/components/ui/card"
import { Input } from "@neup/components/ui/input"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@neup/components/ui/form"
import { RadioGroup, RadioGroupItem } from "@neup/components/ui/radio-group"
import { Popover, PopoverContent, PopoverTrigger } from "@neup/components/ui/popover"
import { Calendar } from "@neup/components/ui/calendar"
import { Label } from '@neup/components/ui/label'
import { ChevronDown, HeartHandshake, Loader2 } from "@/components/icons"
import { useSession } from '@/inapp/auth/session-context'
import { BackButton } from '@neup/components/elements/backButton'
import { PROFILE_SECTION_PERMISSIONS, PROFILE_READ_PERMISSION, hasAnyPermission } from '@/inapp/permissions/profile-permissions'
import { permission } from '@neup/logica/permission';
import { useSelectedProfilePage } from '../use-selected-profile-page';
import { CardGroupItem } from '@/components/ui/card-group';
import { Separator } from '@neup/components/ui/separator';
import { useProfileInitialData } from '../profile-initial-data';

const pagePermissions = [
    permission(PROFILE_READ_PERMISSION, 'for_individual', 'page'),
];


const demographicsFormSchema = z.object({
    gender: z.enum(["male", "female", "custom", "prefer_not_to_say"]),
    customGender: z.string().optional(),
    dateBirth: z.date({ required_error: "A date of birth is required." }).optional(),
});

type DemographicsFormValues = z.infer<typeof demographicsFormSchema>;

export default function DemographicsPage({ inline = false }: { inline?: boolean } = {}) {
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
        targetProfile,
        profileBackHref,
    } = useSelectedProfilePage({
        requiredPermissions: inline ? [] : PROFILE_SECTION_PERMISSIONS.demographics,
        sessionAccountId,
        personalAccountId,
        sessionPermissions,
        sessionProfile,
    });

    if (!inline && selectedProfileDenied) {
        notFound();
    }

    if (!inline && !sessionLoading && !loadingSelectedProfile && targetProfile?.accountType === 'brand') {
        notFound();
    }

    if (!inline && !sessionLoading && !loadingSelectedProfile && !hasFullPersonalAccess && !hasAnyPermission(targetPermissions, PROFILE_SECTION_PERMISSIONS.demographics)) {
        notFound();
    }

    const [dateInput, setDateInput] = useState<string>(
        initialProfileData?.selectedProfile.profile.dateBirth
            ? format(new Date(initialProfileData.selectedProfile.profile.dateBirth), 'yyyy-MM-dd')
            : '',
    );
    const [isParsingDate, setIsParsingDate] = useState(false);

    const form = useForm<DemographicsFormValues>({
        resolver: zodResolver(demographicsFormSchema),
        defaultValues: {
            gender: (initialProfileData?.selectedProfile.profile.gender?.startsWith('c.') ? 'custom' : initialProfileData?.selectedProfile.profile.gender || "prefer_not_to_say") as DemographicsFormValues['gender'],
            dateBirth: initialProfileData?.selectedProfile.profile.dateBirth ? new Date(initialProfileData.selectedProfile.profile.dateBirth) : undefined,
            customGender: "",
        },
    });

    useEffect(() => {
        if (targetProfile) {
            let formGender = targetProfile.gender || 'prefer_not_to_say';
            let formCustomGender = "";

            if (formGender.startsWith('c.')) {
                formCustomGender = formGender.substring(2);
                formGender = 'custom';
            }
            
            const dobDate = targetProfile.dateBirth ? new Date(targetProfile.dateBirth) : undefined;
            if (dobDate) {
                 setDateInput(format(dobDate, 'yyyy-MM-dd'));
            }

            form.reset({
                gender: formGender as "male" | "female" | "custom" | "prefer_not_to_say",
                customGender: formCustomGender,
                dateBirth: dobDate,
            });
            setLoading(false);
        }
    }, [targetProfile, form]);

    const handleDateInputBlur = async () => {
        if (!dateInput) return;
        if (dateInput.length > 30) {
            form.setError("dateBirth", { type: "manual", message: "Input must be 30 characters or less." });
            return;
        }

        const currentDate = form.getValues("dateBirth");
        if (currentDate && dateInput === format(currentDate, 'yyyy-MM-dd')) {
            form.clearErrors('dateBirth');
            return;
        }

        setIsParsingDate(true);
        form.clearErrors('dateBirth');
        const result = await parseDateString(dateInput);
        setIsParsingDate(false);

        if (result.success && result.date) {
            const newDate = new Date(result.date + 'T00:00:00');
            form.setValue('dateBirth', newDate, { shouldDirty: true, shouldValidate: true });
            setDateInput(format(newDate, 'yyyy-MM-dd'));
        } else {
            form.setError('dateBirth', { type: 'manual', message: result.error || 'Invalid date format.' });
        }
    };



    async function onSubmit(data: DemographicsFormValues) {
        if (!targetAccountId) {
            toast({ variant: "destructive", title: "Error", description: "Not authenticated." });
            return;
        }
        
        let finalGender = data.gender;
        if (data.gender === 'custom') {
            finalGender = `c.${data.customGender?.trim() || 'custom'}` as any;
        }

        const result = await updateUserProfile(targetAccountId, { ...data, gender: finalGender });

        if (result.success) {
            toast({ title: "Success", description: "Demographics updated successfully.", className: "bg-accent text-accent-foreground" });
        } else {
            toast({ variant: "destructive", title: "Error", description: result.error });
        }
    }
    
    if (loading || loadingSelectedProfile) {
        return <Skeleton className="h-64 w-full" />
    }

    return (
         <div className={inline ? 'contents' : 'space-y-8'}>
            {!inline && <BackButton backsTo={profileBackHref} />}
            <CardGroupItem key={targetAccountId} id="demographics" children={({ expanded, toggle }) => (
              <div className="w-full">
                {inline ? (
                    <button type="button" aria-expanded={expanded} onClick={toggle} className="flex w-full items-center justify-between text-left text-card-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span className="flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><HeartHandshake className="h-5 w-5" /></span><span><span className="block font-medium">Demographics</span><span className="mt-1 block text-sm text-muted-foreground">Manage your gender and date of birth.</span></span></span>
                        <ChevronDown className={cn('h-5 w-5 transition-transform', expanded && 'rotate-180')} />
                    </button>
                ) : null}
            <div className={inline ? cn('grid transition-[grid-template-rows,opacity] duration-[var(--card-group-transition-duration)] ease-in-out motion-reduce:transition-none', expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0') : undefined} aria-hidden={inline && !expanded} inert={inline && !expanded}>
            <div className={inline ? 'min-h-0 overflow-hidden' : undefined}>
            {inline && <Separator className="my-4" />}
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg leading-7">Demographics</CardTitle>
                            <CardDescription className="text-sm leading-6">Manage your gender and date of birth.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <FormField
                                control={form.control}
                                name="gender"
                                render={({ field }) => (
                                <FormItem className="space-y-3">
                                    <FormLabel>Gender</FormLabel>
                                    <FormControl>
                                        <RadioGroup onValueChange={field.onChange} value={field.value} className="grid grid-cols-2 gap-4">
                                            <FormItem><RadioGroupItem value="male" id="gender-male" className="peer sr-only" /><Label htmlFor="gender-male" className="flex h-full cursor-pointer items-center justify-center rounded-md border-2 border-muted bg-popover p-4 font-normal hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary">Male</Label></FormItem>
                                            <FormItem><RadioGroupItem value="female" id="gender-female" className="peer sr-only" /><Label htmlFor="gender-female" className="flex h-full cursor-pointer items-center justify-center rounded-md border-2 border-muted bg-popover p-4 font-normal hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary">Female</Label></FormItem>
                                            <FormItem><RadioGroupItem value="prefer_not_to_say" id="gender-pnts" className="peer sr-only" /><Label htmlFor="gender-pnts" className="flex h-full cursor-pointer items-center justify-center rounded-md border-2 border-muted bg-popover p-4 font-normal hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary">Prefer not to say</Label></FormItem>
                                            <FormItem>
                                                <RadioGroupItem value="custom" id="gender-custom" className="peer sr-only" />
                                                <Label
                                                    htmlFor="gender-custom"
                                                    className={cn( "flex h-full cursor-pointer items-center justify-between rounded-md border-2 border-muted bg-popover p-4 font-normal hover:bg-accent hover:text-accent-foreground", field.value === 'custom' && "border-primary" )}
                                                >
                                                    <span>Custom</span>
                                                    {field.value === 'custom' && (
                                                        <FormField
                                                            control={form.control}
                                                            name="customGender"
                                                            render={({ field: customField }) => (
                                                                <Input {...customField} value={customField.value ?? ''} placeholder="Specify" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }} className="ml-2 h-8 w-auto flex-grow" />
                                                            )}
                                                        />
                                                    )}
                                                </Label>
                                            </FormItem>
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="dateBirth"
                                render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Date of birth</FormLabel>
                                    <div className="relative w-full max-w-[240px]">
                                        <Input
                                            placeholder="YYYY-MM-DD or e.g. June 12 2002"
                                            value={dateInput}
                                            onChange={(e) => setDateInput(e.target.value)}
                                            onBlur={handleDateInputBlur}
                                            disabled={isParsingDate}
                                            className="pr-10"
                                        />
                                        {isParsingDate && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin" />}
                                    </div>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </CardContent>
                    </Card>
                    <div className="flex justify-end">
                        <Button variant="primary" type="solid" htmlType="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? "Saving..." : "Save Changes"}
                        </Button>
                    </div>
                </form>
            </Form>
            </div>
            </div>
              </div>
            )} />
        </div>
    )
}
