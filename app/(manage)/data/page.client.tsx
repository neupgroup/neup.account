import { permission } from "@neup/logica/permission";
import { getConnectedApplications } from "@/services/applications/connected";
import { CardGroup, CardGroupItem } from "@/components/ui/card-group";
import { withWorkingProfile } from "@/app/(manage)/manage/working-profile-href";
import { TitleSet } from '@neup/components/elements/titleset';

const pagePermissions = [
    permission("neup_account.data.delete_account.start", "for_individual", "page"),
    permission("neup_account.data.deactivate_account.start", "for_individual", "page"),
    permission("neup_account.data.materialization.view", "for_individual", "page"),
    permission("neup_account.data.materialization.modify", "for_individual", "page"),
    permission("access.connection.view.self", "for_individual", "page"),
    permission("neup_account.security.recent_activities.view", "for_individual", "page"),
];

/**
 * ::neup.documentation::manage-data-page-client
 * ::title Data And Privacy Client Page
 *
 * Renders the account data-and-privacy dashboard with available privacy actions and connected apps.
 *
 * ::public
 *
 * The page shows only the privacy features the current account can access, plus first-party and third-party application connections when available.
 *
 * ::public end
 *
 * ::private
 *
 * Visibility is determined by runtime permission checks against the shared data-permission groups and the connected-application service.
 *
 * ::private end
 *
 * ::end
 */
type DataPrivacyPermissions = {
    canViewAppConnections: boolean;
    canViewActivity: boolean;
    canRequestDeletion: boolean;
    canDeactivate: boolean;
    canManageMaterialization: boolean;
};

export default async function DataAndPrivacyPage({ permissions, workingProfile }: { permissions: DataPrivacyPermissions; workingProfile: string }) {
    const { canViewAppConnections, canViewActivity, canRequestDeletion, canDeactivate, canManageMaterialization } = permissions;

    const { firstParty, thirdParty } = canViewAppConnections ? await getConnectedApplications() : { firstParty: [], thirdParty: [] };

    const privacyFeatures = [
         {
            iconKey: 'activity',
            title: "Your Account Activity",
            description: "View a log of recent actions performed on your account.",
            href: "/data/activity",
            allowed: canViewActivity,
        },
        {
            iconKey: 'delete',
            title: "Delete Your Account",
            description: "Permanently delete your account and associated data.",
            href: "/data/delete",
            allowed: canRequestDeletion,
        },
        {
            iconKey: 'deactivate',
            title: "Deactivate Your Account",
            description: "Temporarily deactivate your account.",
            href: "/data/deactivate",
            allowed: canDeactivate,
        },
        {
            iconKey: 'schedule',
            title: "Schedule Deletion (Materialization)",
            description: "Request data deletion after a period of inactivity.",
            href: "/data/materialization",
            allowed: canManageMaterialization,
        },
    ] satisfies { iconKey: 'activity' | 'delete' | 'deactivate' | 'schedule' | 'appWindow'; title: string; description: string; href: string; allowed: boolean; }[];
    const visiblePrivacyFeatures = privacyFeatures.filter((feature) => feature.allowed);

    const appIconMap: Record<string, 'appWindow' | 'building' | 'chart' | 'share'> = {
        'app-window': 'appWindow',
        'building': 'building',
        'bar-chart': 'chart',
        'share-2': 'share',
    };


    return (
        <div className="grid gap-8">
            <div>
                <h1 className="font-bold tracking-tight text-2xl leading-8">Your Data with us</h1>
                <p className="text-muted-foreground text-sm leading-6">
                    Manage and understand how your data is used across Neup services.
                </p>
            </div>
            
             <div>
                <CardGroup>
                    {visiblePrivacyFeatures.map((feature) => (
                        <CardGroupItem key={feature.href} iconKey={feature.iconKey} title={feature.title} description={feature.description} href={withWorkingProfile(feature.href, workingProfile)} />
                    ))}
                </CardGroup>
            </div>

            {firstParty.length > 0 && (
                <div className="grid gap-2">
                    <TitleSet level={2}
                        title="Data within Neup Group"
                        subtitle="Your data is shared across Neup Group services to provide a seamless experience. Review each service to understand how your data is used."
                        titleClassName="text-lg leading-7"
                        subtitleClassName="text-sm leading-6"
                    />
                    <CardGroup>
                        {firstParty.map((app) => (
                            <CardGroupItem
                                key={app.id}
                                iconKey={app.icon && appIconMap[app.icon] ? appIconMap[app.icon] : 'appWindow'}
                                title={app.name}
                                description={app.description}
                                href={withWorkingProfile(`/connections/${encodeURIComponent(app.id)}`, workingProfile)}
                            />
                        ))}
                    </CardGroup>
                </div>
            )}

            {(thirdParty.length > 0 || canViewAppConnections) && (
                <div className="grid gap-2">
                    <TitleSet level={2}
                        title="Data Access"
                        subtitle="View and manage how your data is managed by our applications and others."
                        titleClassName="text-lg leading-7"
                        subtitleClassName="text-sm leading-6"
                    />
                    <CardGroup>
                        {thirdParty.slice(0, 5).map((app) => (
                            <CardGroupItem
                                key={app.id}
                                iconKey={app.icon && appIconMap[app.icon] ? appIconMap[app.icon] : 'share'}
                                title={app.name}
                                description={app.description}
                                href={withWorkingProfile(`/connections/${encodeURIComponent(app.id)}`, workingProfile)}
                            />
                        ))}
                        {canViewAppConnections && (
                            <CardGroupItem
                                iconKey="appWindow"
                                title="View all your connections."
                                description="Manage all applications and sites using your data."
                                href={withWorkingProfile('/connections', workingProfile)}
                            />
                        )}
                    </CardGroup>
                </div>
            )}
        </div>
    );
}
