import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neup/components/ui/card';
import { getUserSessions } from '@/services/security/sessions';

import { Laptop, ChevronRight } from '@/components/icons';
import { FlowLinkButton } from '@/components/flow-link-button';


/** Shows active sessions for the selected account. */
export async function SecurityCard({ accountId, workingProfile }: { accountId?: string; workingProfile?: string }) {
    const sessions = await getUserSessions(accountId);

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-lg leading-7">Security & Sessions</CardTitle>
                <CardDescription className="text-sm leading-6">
                    {sessions.length} active device{sessions.length === 1 ? '' : 's'}. Trust only the devices you recognize.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                 <div className="space-y-2">
                    {sessions.slice(0, 3).map((session) => (
                        <div key={session.id} className="flex items-center">
                            <Laptop className="h-5 w-5 mr-3 text-muted-foreground" />
                            <span className="text-sm font-medium flex-grow truncate">{session.userAgent}</span>
                            <span className="text-xs text-muted-foreground">{session.lastLoggedIn}</span>
                        </div>
                    ))}
                 </div>
                 <FlowLinkButton type="outlined" variant="primary" className="w-full" postIcon={<ChevronRight className=" h-4 w-4" />} href={workingProfile ? `/security/devices?workingProfile=${encodeURIComponent(workingProfile)}` : '/security/devices'}>
                    Manage All Devices
                </FlowLinkButton>
            </CardContent>
        </Card>
    );
}
