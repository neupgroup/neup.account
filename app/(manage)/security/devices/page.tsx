import {
    Card,
} from "@neup/components/ui/card";
import { getUserSessions } from "@/services/security/sessions";
import { SessionManager } from "@/app/(manage)/security/session-manager";
import { getActiveSession } from '@/services/account/verify';
import { BackButton } from "@neup/components/elements/backButton";
import { TitleSet } from '@neup/components/elements/titleset';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function DevicesPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
    const { workingProfile } = await searchParams;
    const activeAccountId = await getWorkingProfile(workingProfile);
    if (!activeAccountId) notFound();
    const [sessions, activeSession] = await Promise.all([
        getUserSessions(activeAccountId),
        getActiveSession()
    ]);
    const currentSessionId = activeSession?.accountId === activeAccountId ? activeSession.sessionId : null;


    return (
        <div className="grid gap-8">
            <BackButton backsTo="/manage/security" />
            <TitleSet level={1}
                title="Your Devices"
                subtitle="A list of devices that have been used to sign in to your account."
                titleClassName="text-2xl leading-8"
                subtitleClassName="text-sm leading-6"
            />
            <div className="space-y-2">
                <TitleSet level={2}
                    title="Session Management"
                    subtitle="You can sign out any session you don't recognize."
                    titleClassName="text-lg leading-7"
                    subtitleClassName="text-sm leading-6"
                />
                <Card>
                    <SessionManager
                        initialSessions={sessions}
                        currentSessionId={currentSessionId}
                        accountId={activeAccountId}
                    />
                </Card>
            </div>
        </div>
    )
}
