import { getWorkingProfile } from '@/services/account/access-profile-context';
import { notFound } from 'next/navigation';
import NotificationsPageClient from './page.client';
import { getNotifications } from '@/services/notifications';

type NotificationsPageProps = {
    searchParams: Promise<{ workingProfile?: string }>;
};

export default async function NotificationsPage({ searchParams }: NotificationsPageProps) {
    const { workingProfile } = await searchParams;
    const accountId = await getWorkingProfile(workingProfile);
    if (!accountId) {
        notFound();
    }
    const notifications = await getNotifications(accountId);

    return <NotificationsPageClient accountId={accountId} workingProfile={workingProfile} initialNotifications={notifications} />;
}
