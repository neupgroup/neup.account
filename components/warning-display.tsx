"use client";

import { useEffect, useState, useTransition } from 'react';
import { getNotifications, markNotificationAsRead } from '@/services/notifications';
import { Alert, AlertDescription, AlertTitle } from '@neup/components/ui/alert';
import { Button } from '@neup/components/ui/button';
import { AlertTriangle, X, Bell } from '@/components/icons';
import { cn } from '@neup/core/utils';
import { Skeleton } from '@neup/components/ui/skeleton';
import { usePathname, useSearchParams } from 'next/navigation';
import { useRouter } from 'next/navigation';
import { cva, type VariantProps } from 'class-variance-authority';
import type { Notification as NotificationType } from '@/services/notifications';

export function NotificationBell({ className }: { className?: string}) {
    const [hasNotifications, setHasNotifications] = useState(false);
    const [loading, setLoading] = useState(true);
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const router = useRouter();
    const workingProfile = searchParams.get('workingProfile')?.trim() || undefined;

    useEffect(() => {
        const fetchNotifications = async () => {
            setLoading(true);
            const fetchedNotifications = await getNotifications(workingProfile);
            const unreadCount = fetchedNotifications.sticky.length + fetchedNotifications.requests.length;
            setHasNotifications(unreadCount > 0);
            setLoading(false);
        };

        fetchNotifications();
    }, [pathname, workingProfile]);

    if (loading) {
        return <Skeleton className={cn("h-6 w-6 rounded-full", className)} />;
    }

    if (hasNotifications) {
        return (
            <div className={cn("relative", className)}>
                <Bell className="h-full w-full" />
                <span className="absolute top-0 right-0 flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                </span>
            </div>
        );
    }
    
    return <Bell className={className} />;
}


const warningVariants = cva(
  "relative w-full rounded-lg border p-4 [&>svg~*]:pl-7 [&>svg+div]:translate-y-[-3px] [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4",
  {
    variants: {
      noticeType: {
        general: "bg-blue-50 border-blue-200 text-blue-800 [&>svg]:text-blue-500",
        success: "bg-green-50 border-green-200 text-green-800 [&>svg]:text-green-500",
        warning: "bg-orange-50 border-orange-200 text-orange-800 [&>svg]:text-orange-500",
        error: "bg-destructive/10 border-destructive/20 text-destructive [&>svg]:text-destructive",
      },
    },
    defaultVariants: {
      noticeType: "general",
    },
  }
)

export function WarningDisplay({ accountId }: { accountId?: string } = {}) {
    const [warnings, setWarnings] = useState<NotificationType[]>([]);
    const [loading, setLoading] = useState(true);
    const [isPending, startTransition] = useTransition();

    useEffect(() => {
        let active = true;
        const fetchWarnings = async () => {
            const { sticky } = await getNotifications(accountId);
            if (!active) return;
            setWarnings(sticky as NotificationType[]);
            setLoading(false);
        };

        fetchWarnings();
        return () => { active = false; };
    }, [accountId]);

    const handleDismiss = async (warningId: string) => {
        startTransition(async () => {
            await markNotificationAsRead(warningId, accountId);
            setWarnings(prev => prev.filter(w => w.id !== warningId));
            router.refresh();
        });
    };

    if (loading) {
        // Don't render a skeleton if we are not sure there are warnings.
        return null;
    }

    if (warnings.length === 0) {
        return null;
    }

    return (
        <div className="space-y-4 mb-4">
            {warnings.map(warning => (
                <div key={warning.id} className={cn(warningVariants({ noticeType: warning.noticeType }))}>
                     <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3">
                             <AlertTriangle className="h-4 w-4" />
                            <div className="flex-1">
                                <h5 className="mb-1 font-medium tracking-tight text-lg leading-7">Important Notice</h5>
                                <div className="text-sm [&_p]:leading-relaxed" dangerouslySetInnerHTML={{ __html: warning.message || "" }} />
                            </div>
                        </div>
                        {warning.persistence === 'dismissable' && (
                             <Button
                                type="ghost" variant="tertiary"
                                size="icon"
                                className="h-6 w-6 flex-shrink-0"
                                onClick={() => handleDismiss(warning.id)}
                                disabled={isPending}
                                aria-label="Dismiss warning"
                             htmlType="button" preIcon={<X className="h-4 w-4" />}>

                            </Button>
                        )}
                    </div>
                </div>
            ))}
        </div>
    );
}
