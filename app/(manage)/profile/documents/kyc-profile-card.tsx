
"use client";

import { useState, useTransition, useEffect, useRef } from 'react';
import { notFound } from 'next/navigation';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useToast } from '@neup/core/hooks/useToast';
import { kycFormSchema, type KycFormValues } from '@/services/manage/profile/schema';
import { submitKyc } from '@/services/manage/profile/documents';
import { uploadFile } from '@/services/upload';

import { Button } from '@neup/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neup/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@neup/components/ui/form';
import { Input } from '@neup/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@neup/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@neup/components/ui/alert';
import { BackButton } from '@neup/components/elements/backButton';
import { Skeleton } from '@neup/components/ui/skeleton';
import { Loader2, Camera, ShieldCheck, CheckCircle2, ChevronDown } from 'lucide-react';
import { useSession } from '@/inapp/auth/session-context';
import { PROFILE_SECTION_PERMISSIONS, PROFILE_READ_PERMISSION, hasAnyPermission } from '@/inapp/permissions/profile-permissions';
import { permission } from '@neup/logica/permission';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@neup/components/ui/alert-dialog"
import { redirectInApp } from '@neup/core/helpers/link/navigation';
import { useSelectedProfilePage } from '../use-selected-profile-page';
import { CardGroupItem } from '@/components/ui/card-group';
import { Separator } from '@neup/components/ui/separator';
import { cn } from '@neup/core/utils';

const pagePermissions = [
    permission(PROFILE_READ_PERMISSION, 'for_individual', 'page'),
];

// Helper function to convert dataURL to File object
function dataURLtoFile(dataurl: string, filename: string): File {
    const arr = dataurl.split(',');
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch) {
        throw new Error('Invalid data URL');
    }
    const mime = mimeMatch[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, { type: mime });
}


function WebcamCapture({ onCapture, enabled = true }: { onCapture: (file: File) => void; enabled?: boolean }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
    const [cameraRequested, setCameraRequested] = useState(false);
    const {toast} = useToast();

    useEffect(() => {
        if (!enabled || !cameraRequested) return;
        let active = true;
        const getCameraPermission = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({video: true});
            if (!active) {
                stream.getTracks().forEach(track => track.stop());
                return;
            }
            streamRef.current = stream;
            setHasCameraPermission(true);

            if (videoRef.current) {
            videoRef.current.srcObject = stream;
            }
        } catch (error) {
            if (!active) return;
            console.error('Error accessing camera:', error);
            setHasCameraPermission(false);
            toast({
            variant: 'destructive',
            title: 'Camera Access Denied',
            description: 'Please enable camera permissions in your browser settings to use this app.',
            });
        }
        };

        void getCameraPermission();

        return () => {
            active = false;
            streamRef.current?.getTracks().forEach(track => track.stop());
            streamRef.current = null;
            if (videoRef.current) videoRef.current.srcObject = null;
        }
    }, [cameraRequested, enabled, toast]);

    /** Starts the camera only after the user explicitly asks to open it. */
    function openCamera() {
        setCameraRequested(true);
    }
    
    const handleCapture = () => {
        if (videoRef.current) {
            const canvas = document.createElement('canvas');
            canvas.width = videoRef.current.videoWidth;
            canvas.height = videoRef.current.videoHeight;
            canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL('image/jpeg');
            const file = dataURLtoFile(dataUrl, 'selfie.jpg');
            onCapture(file);
        }
    };

    return (
        <div className="space-y-2">
            {cameraRequested && <video ref={videoRef} className="w-full aspect-video rounded-md bg-muted" autoPlay muted playsInline />}
            {!cameraRequested && (
                <Button variant="primary" type="solid" htmlType="button" onClick={openCamera} disabled={!enabled} preIcon={<Camera className="h-4 w-4" />}>
                    Open camera for selfie
                </Button>
            )}
            {hasCameraPermission === false && (
                <Alert variant="destructive">
                    <AlertTitle>Camera Access Required</AlertTitle>
                    <AlertDescription>Please allow camera access to use this feature.</AlertDescription>
                </Alert>
            )}
            {cameraRequested && <Button variant="primary" type="solid" htmlType="button" onClick={handleCapture} disabled={!hasCameraPermission} preIcon={<Camera className="h-4 w-4" />}>Capture Selfie</Button>}
        </div>
    );
}

export default function KycPage({ inline = false }: { inline?: boolean } = {}) {
    const [isPending, startTransition] = useTransition();
    const router = useRouter();
    const { toast } = useToast();
    const [isSubmitted, setIsSubmitted] = useState(false);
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
        requiredPermissions: inline ? [] : PROFILE_SECTION_PERMISSIONS.kyc,
        sessionAccountId,
        personalAccountId,
        sessionPermissions,
        sessionProfile,
    });

    if (!inline && selectedProfileDenied) {
        notFound();
    }

    if (!inline && !sessionLoading && !loadingSelectedProfile && !hasFullPersonalAccess && !hasAnyPermission(targetPermissions, PROFILE_SECTION_PERMISSIONS.kyc)) {
        notFound();
    }

    const form = useForm<KycFormValues>({
        resolver: zodResolver(kycFormSchema),
        defaultValues: {
            documentType: 'passport',
        }
    });

    const onSubmit = (data: KycFormValues) => {
        if (!targetAccountId) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not identify user.' });
            return;
        }

        startTransition(async () => {
            try {
                toast({title: "Uploading files...", description: "Please wait while we upload your documents."});

                const [docUploadResult, selfieUploadResult] = await Promise.all([
                    uploadFile(data.documentPhoto, "neup.account", crypto.randomUUID(), data.documentPhoto.name, targetAccountId),
                    uploadFile(data.selfiePhoto, "neup.account", crypto.randomUUID(), data.selfiePhoto.name, targetAccountId),
                ]);

                if (!docUploadResult.success || !selfieUploadResult.success || !docUploadResult.contentId || !selfieUploadResult.contentId) {
                    toast({ variant: "destructive", title: "Upload Failed", description: docUploadResult.error || selfieUploadResult.error || "Could not upload files." });
                    return;
                }

                toast({title: "Upload complete!", description: "Submitting your information for review."});

                const submissionData = {
                    documentType: data.documentType,
                    documentId: data.documentId,
                    documentPhotoUrl: docUploadResult.url as string,
                    documentPhotoContentId: docUploadResult.contentId,
                    selfiePhotoUrl: selfieUploadResult.url as string,
                    selfiePhotoContentId: selfieUploadResult.contentId,
                };

                const result = await submitKyc(targetAccountId, submissionData);
                if (result.success) {
                    setIsSubmitted(true);
                } else {
                    toast({ variant: 'destructive', title: 'Submission Failed', description: result.error });
                }
            } catch (e) {
                console.error(e);
                toast({ variant: 'destructive', title: 'Error', description: "An unexpected error occurred." });
            }
        });
    };

    if (loadingSelectedProfile) {
        return inline ? <div className="h-16 animate-pulse rounded-xl bg-muted" aria-label="Loading verification form" /> : <Skeleton className="h-64 w-full" />;
    }

    if (isSubmitted && !inline) { // Success screen
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
                <CheckCircle2 className="h-16 w-16 text-green-500 mb-4" />
                <h1 className="font-bold text-2xl leading-8">KYC Submitted Successfully!</h1>
                <p className="text-muted-foreground mt-2 text-sm leading-6">Your information is now under review. We will notify you once the process is complete.</p>
                <Button variant="primary" type="solid" onClick={() => redirectInApp(router, profileBackHref)} className="mt-6" htmlType="button">Back to Profile</Button>
            </div>
        )
    }

    return (
        <div className={inline ? 'contents' : 'grid gap-8'}>
            {!inline && <BackButton backsTo={profileBackHref} />}
            {!inline && <>
            <div>
                <h1 className="font-bold tracking-tight text-2xl leading-8">KYC & Verification</h1>
                <p className="text-muted-foreground text-sm leading-6">Verify your identity to unlock all features of your account.</p>
            </div>
            </>}

            {inline ? <CardGroupItem key={targetAccountId} id="kyc-verification" children={({ expanded, toggle }) => (
              <div className="w-full">
                <button type="button" aria-expanded={expanded} onClick={toggle} className="flex w-full items-center justify-between text-left text-card-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><ShieldCheck className="h-5 w-5" /></span><span><span className="block font-medium">KYC & Verification</span><span className="mt-1 block text-sm text-muted-foreground">Submit documents to verify your identity.</span></span></span>
                    <ChevronDown className={cn('h-5 w-5 transition-transform', expanded && 'rotate-180')} />
                </button>
                <div className={cn('grid transition-[grid-template-rows,opacity] duration-[var(--card-group-transition-duration)] ease-in-out motion-reduce:transition-none', expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')} aria-hidden={!expanded} inert={!expanded}>
                  <div className="min-h-0 overflow-hidden"><Separator className="my-4" />
                    {isSubmitted ? (
                        <div className="flex flex-col items-center justify-center rounded-xl border p-8 text-center">
                            <CheckCircle2 className="mb-4 h-16 w-16 text-green-500" />
                            <h2 className="text-xl font-bold">KYC Submitted Successfully!</h2>
                            <p className="mt-2 text-sm text-muted-foreground">Your information is now under review. We will notify you once the process is complete.</p>
                        </div>
                    ) : <KycSubmissionForm form={form} onSubmit={onSubmit} isPending={isPending} cameraEnabled={expanded} />}
                  </div>
                </div>
              </div>
            )} /> : <KycSubmissionForm form={form} onSubmit={onSubmit} isPending={isPending} />}

        </div>
    );
}

/** Renders the document and selfie verification submission form. */
function KycSubmissionForm({ form, onSubmit, isPending, cameraEnabled = true }: { form: ReturnType<typeof useForm<KycFormValues>>; onSubmit: (data: KycFormValues) => void; isPending: boolean; cameraEnabled?: boolean }) {
    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <Card>
                    <CardHeader><CardTitle className="text-lg leading-7">Document Upload</CardTitle><CardDescription className="text-sm leading-6">Upload a government-issued ID and a selfie.</CardDescription></CardHeader>
                    <CardContent className="space-y-6">
                        <FormField name="documentType" control={form.control} render={({ field }) => (
                            <FormItem><FormLabel>Document Type</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="passport">Passport</SelectItem><SelectItem value="license">Driver's License</SelectItem><SelectItem value="national_id">National ID Card</SelectItem></SelectContent></Select><FormMessage /></FormItem>
                        )} />
                        <FormField name="documentId" control={form.control} render={({ field }) => <FormItem><FormLabel>Document ID Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>} />
                        <FormField name="documentPhoto" control={form.control} render={({ field }) => <FormItem><FormLabel>Photo of Document</FormLabel><FormControl><Input type="file" accept="image/*,application/pdf" onChange={(event) => field.onChange(event.target.files?.[0] || null)} /></FormControl><FormMessage /></FormItem>} />
                        <FormField name="selfiePhoto" control={form.control} render={({ field }) => <FormItem><FormLabel>Selfie</FormLabel><FormControl><WebcamCapture enabled={cameraEnabled} onCapture={(file) => field.onChange(file)} /></FormControl><FormMessage /></FormItem>} />
                    </CardContent>
                </Card>
                <div className="flex justify-end">
                    <AlertDialog>
                        <AlertDialogTrigger asChild><Button variant="primary" type="solid" htmlType="button" disabled={isPending || !form.formState.isValid} preIcon={isPending && <Loader2 className="h-4 w-4 animate-spin" />}>Submit for Verification</Button></AlertDialogTrigger>
                        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Submit KYC Information?</AlertDialogTitle><AlertDialogDescription>Please confirm you want to submit these details for review. This action cannot be undone.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={form.handleSubmit(onSubmit)}>Yes, Submit</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
                    </AlertDialog>
                </div>
            </form>
        </Form>
    );
}
