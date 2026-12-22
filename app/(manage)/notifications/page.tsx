import { getWorkingProfile } from '@/services/account/access-profile-context';
import { notFound } from 'next/navigation';
import NotificationsPageClient from './page.client';

type NotificationsPageProps = {
    searchParams: Promise<{ workingProfile?: string }>;
};

export default async function NotificationsPage({ searchParams }: NotificationsPageProps) {
    const { workingProfile } = await searchParams;
    const accountId = await getWorkingProfile(workingProfile);
    if (!accountId) {
        notFound();
    }

    return <NotificationsPageClient accountId={accountId} />;
}
