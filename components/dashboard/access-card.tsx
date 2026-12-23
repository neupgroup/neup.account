
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neup/components/ui/card';
import { getConnectedApplications } from '@/services/applications/connected';

import { AppWindow, ChevronRight } from '@/components/icons';
import { FlowLinkButton } from '@/components/flow-link-button';
import { withWorkingProfile } from '@/components/nav-data';


/** Shows connected applications for the resolved working account. */
export async function AccessCard({ accountId, workingProfile }: { accountId?: string; workingProfile?: string }) {
    const { firstParty, thirdParty } = await getConnectedApplications(accountId);
    const totalApps = firstParty.length + thirdParty.length;

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-lg leading-7">Access & Sharing</CardTitle>
                <CardDescription className="text-sm leading-6">
                    You've granted {totalApps} app{totalApps === 1 ? '' : 's'} access to your data.
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                 <div className="space-y-2">
                    {firstParty.slice(0, 2).map((app) => (
                        <div key={app.id} className="flex items-center">
                            <AppWindow className="h-5 w-5 mr-3 text-muted-foreground" />
                            <span className="text-sm font-medium flex-grow">{app.name}</span>
                            <FlowLinkButton type="ghost" variant="tertiary" size="sm" href={withWorkingProfile(`/data/1/${app.id}`, workingProfile ?? null)}>
                                Manage
                            </FlowLinkButton>
                        </div>
                    ))}
                    {thirdParty.slice(0, 1).map((app) => (
                         <div key={app.id} className="flex items-center">
                            <AppWindow className="h-5 w-5 mr-3 text-muted-foreground" />
                            <span className="text-sm font-medium flex-grow">{app.name}</span>
                            <FlowLinkButton type="ghost" variant="tertiary" size="sm" href={withWorkingProfile(`/data/3/${app.id}`, workingProfile ?? null)}>
                                Manage
                            </FlowLinkButton>
                        </div>
                    ))}
                 </div>
                 <FlowLinkButton type="outlined" variant="primary" className="w-full" postIcon={<ChevronRight className=" h-4 w-4" />} href={withWorkingProfile('/data', workingProfile ?? null)}>
                    View All Apps
                </FlowLinkButton>
            </CardContent>
        </Card>
    );
}
