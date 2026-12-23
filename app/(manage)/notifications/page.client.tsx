"use client";

import type { AllNotifications } from '@/services/notifications';
import { NotificationManager } from '@/app/(manage)/notifications/notification-manager';

export default function NotificationsPage({ workingProfile, initialNotifications }: { accountId: string; workingProfile?: string; initialNotifications: AllNotifications }) {
    return (
        <div className="space-y-6">
            <div>
                <h1 className="font-bold tracking-tight text-2xl leading-8">Notifications</h1>
                <p className="text-muted-foreground text-sm leading-6">
                    Manage your account notifications and alerts.
                </p>
            </div>
            <NotificationManager initialNotifications={initialNotifications} workingProfile={workingProfile} />
        </div>
    );
}
