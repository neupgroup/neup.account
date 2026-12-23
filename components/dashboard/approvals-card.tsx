import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neup/components/ui/card';

import { getNotifications } from '@/services/notifications';
import { Badge } from '@neup/components/ui/badge';
import { UserCheck } from '@/components/icons';
import { FlowLinkButton } from '@/components/flow-link-button';
import { withWorkingProfile } from '@/components/nav-data';


/** Shows outstanding requests for the selected account. */
export async function ApprovalsCard({ accountId, workingProfile }: { accountId?: string; workingProfile?: string }) {
    const { requests } = await getNotifications(accountId);

    if (requests.length === 0) {
        return null;
    }
    
    function getActionText(action: string, senderName: string): string {
        if (action === 'family_invitation') {
            return `${senderName} has invited you to join their family.`;
        }
        if (action === 'neupid_request') {
            return `${senderName} has requested a new NeupID.`;
        }
        if (action === 'access_invitation') {
            return `${senderName} wants to manage your account.`;
        }
        return 'You have a new request.';
    }


    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-lg leading-7">Requests & Approvals</CardTitle>
                <CardDescription className="text-sm leading-6">
                    {requests.length} request{requests.length === 1 ? '' : 's'} awaiting your review.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <ul className="space-y-3">
                    {requests.slice(0, 3).map((req) => (
                        <li key={req.id} className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <UserCheck className="h-5 w-5 text-muted-foreground" />
                                <div>
                                    <p className="text-sm font-medium">{req.senderName}</p>
                                    <p className="text-xs text-muted-foreground">{getActionText(req.action, req.senderName || '')}</p>
                                </div>
                            </div>
                                <FlowLinkButton type="tinted" variant="primary" size="sm" href={withWorkingProfile('/manage/notifications', workingProfile ?? null)}>
                                Review
                            </FlowLinkButton>
                        </li>
                    ))}
                </ul>
            </CardContent>
        </Card>
    );
}
