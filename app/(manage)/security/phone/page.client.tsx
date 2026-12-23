
"use client";

import { useEffect, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useToast } from "@neup/core/hooks/useToast";
import { phoneFormSchema } from "@/services/security/schema";
import { getRecoveryPhone, addRecoveryPhone, removeRecoveryPhone } from "@/services/security/phone";

import { Button } from "@neup/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@neup/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@neup/components/ui/form";
import { PhoneInput } from "@neup/components/ui/phone-input";
import { Skeleton } from "@neup/components/ui/skeleton";
import { Loader2, Plus, Trash2 } from "@/components/icons";
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';
import { BackButton } from "@neup/components/elements/backButton";
import { TitleSet } from '@neup/components/elements/titleset';

type PhoneFormValues = z.infer<typeof phoneFormSchema>;

export default function RecoveryPhonePage({ workingProfile }: { workingProfile: string }) {
    const [phone, setPhone] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const { toast } = useToast();
    const [isSubmitting, startTransition] = useTransition();

    const form = useForm<PhoneFormValues>({
        resolver: zodResolver(phoneFormSchema),
        defaultValues: {
            phone: "",
        },
    });

    const fetchPhone = async () => {
        setLoading(true);
        const phone = await getRecoveryPhone();
        setPhone(phone);
        form.reset({ phone: "" }); // Reset form when fetching
        setLoading(false);
    };

    useEffect(() => {
        fetchPhone();
    }, []);

    const handleAdd = async (data: PhoneFormValues) => {
        startTransition(async () => {
            const result = await addRecoveryPhone(data);
            if (result.success) {
                toast({ title: "Success", description: "Recovery phone added.", className: "bg-accent text-accent-foreground" });
                await fetchPhone();
            } else {
                toast({ variant: "destructive", title: "Error", description: result.error });
            }
        });
    };
    
    const handleRemove = async () => {
         startTransition(async () => {
            const result = await removeRecoveryPhone();
            if (result.success) {
                toast({ title: "Success", description: "Recovery phone removed." });
                await fetchPhone();
            } else {
                toast({ variant: "destructive", title: "Error", description: result.error });
            }
        });
    }

    return (
        <div className="grid gap-8">
            <BackButton backsTo={withWorkingProfile("/manage/security", workingProfile)} />
            <div>
                <h1 className="font-bold tracking-tight text-2xl leading-8">Recovery Phone</h1>
                <p className="text-muted-foreground text-sm leading-6">
                    This number can be used to help you get back into your account if you're locked out.
                </p>
            </div>
            <div className="space-y-2">
                <TitleSet level={2}
                    title="Manage Phone Number"
                    subtitle="We will only use this number for account recovery purposes."
                    titleClassName="text-lg leading-7"
                    subtitleClassName="text-sm leading-6"
                />
                <Card>
                    <CardContent className="pt-6">
                        {loading ? (
                            <Skeleton className="h-10 w-full" />
                        ) : phone ? (
                            <div className="flex items-center justify-between rounded-md border border-input bg-background p-3">
                                <p className="font-mono text-sm">{phone}</p>
                                <Button type="ghost" variant="danger" size="icon" onClick={handleRemove} disabled={isSubmitting} className="h-8 w-8" htmlType="button" aria-label="Remove phone number" preIcon={isSubmitting ? (<Loader2 className="h-4 w-4 animate-spin" />) : (<Trash2 className="h-4 w-4" />)}>

                                </Button>
                            </div>
                        ) : (
                             <Form {...form}>
                                <form onSubmit={form.handleSubmit(handleAdd)} className="flex items-start gap-2">
                                    <FormField
                                        control={form.control}
                                        name="phone"
                                        render={({ field }) => (
                                            <FormItem className="flex-grow">
                                                <FormLabel className="sr-only">Phone Number</FormLabel>
                                                <FormControl>
                                                    <PhoneInput placeholder="Enter new recovery phone" {...field} value={field.value ?? ""} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <Button variant="primary" type="solid" htmlType="submit" disabled={isSubmitting} size="icon" className="flex-shrink-0" preIcon={isSubmitting ? (<Loader2 className="h-4 w-4 animate-spin" />) : (<Plus className="h-4 w-4" />)}>

                                        <span className="sr-only">Add Phone Number</span>
                                    </Button>
                                </form>
                            </Form>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
