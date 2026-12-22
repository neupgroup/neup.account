import type { Metadata } from 'next';
import { Card, CardContent } from "@neup/components/ui/card";
import { getFamilyGroups } from "@/services/manage/people/family";
import { FamilyManager } from "./family-manager";
import { PartnerManager } from "./partner-manager";
import { BackButton } from "@neup/components/elements/backButton";
import { getActiveAccountId } from '@/services/account/verify';
import { getUserProfile, checkPermissions } from '@/services/user';
import { notFound } from "next/navigation";
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';
import { permission } from '@neup/logica/permission';
import {
    ACCESS_FAMILY_MEMBER_UPDATE_PERMISSIONS,
    ACCESS_FAMILY_PARTNER_UPDATE_PERMISSIONS,
} from '@/inapp/permissions/access-view-permissions';

export const metadata: Metadata = formMetadata({ title: 'Family Management' });

const pagePermissions = [
    permission('access.family.member.update.self', 'for_individual', 'page'),
    permission('access.family.partner.update.self', 'for_individual', 'page'),
];

export default async function FamilySharingPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
    const { workingProfile } = await searchParams;
    const backHref = workingProfile ? `/access?workingProfile=${encodeURIComponent(workingProfile)}` : '/access';
    const activeAccountId = await getActiveAccountId();
    if (!activeAccountId) return <p>Please log in.</p>;

    const [canAddFamily, canAddPartner, activeProfile] = await Promise.all([
        checkPermissions([...ACCESS_FAMILY_MEMBER_UPDATE_PERMISSIONS]),
        checkPermissions([...ACCESS_FAMILY_PARTNER_UPDATE_PERMISSIONS]),
        getUserProfile(activeAccountId),
    ]);
    const allowsFamilySettings =
        activeProfile?.accountType === 'individual' || activeProfile?.accountType === 'dependent';
    if ((!canAddFamily && !canAddPartner) || !allowsFamilySettings) {
        notFound();
    }

    const familyGroups = await getFamilyGroups();

    return (
        <div className="grid gap-8">
            <BackButton backsTo={backHref} />
            <div>
                <h1 className="font-bold tracking-tight text-2xl leading-8">Family Sharing</h1>
                <p className="text-muted-foreground text-sm leading-6">
                    Share your subscriptions and manage accounts with your family members.
                </p>
            </div>
            
            {familyGroups.length > 0 ? (
                familyGroups.map(async (group) => {
                    const isOwner = group.createdBy === activeAccountId;
                    const canAddMoreFamily = group.members.filter(m => !m.hidden).length < 5;
                    const ownerProfile = await getUserProfile(group.createdBy);
                    const ownerName = ownerProfile?.nameDisplay || `${ownerProfile?.nameFirst} ${ownerProfile?.nameLast}`.trim() || 'A User';

                    return (
                        <div key={group.id} className="space-y-2">
                             <TitleSet level={2}
                                title={isOwner ? "Your Family Group" : `Family of ${ownerName}`}
                                subtitle={isOwner ? "You can add up to 5 members." : "You are a member of this family."}
                                titleClassName="text-lg leading-7"
                                subtitleClassName="text-sm leading-6"
                             />
                            <Card>
                                <CardContent className="p-6">
                                    <FamilyManager familyGroup={group} canAddMore={canAddMoreFamily} isOwner={isOwner} />
                                </CardContent>
                            </Card>
                        </div>
                    );
                })
            ) : canAddFamily ? (
                 <div className="space-y-2">
                    <TitleSet level={2}
                        title="Your Family"
                        subtitle="You haven't created or joined a family yet. Invite someone to start one!"
                        titleClassName="text-lg leading-7"
                        subtitleClassName="text-sm leading-6"
                    />
                     <Card>
                        <CardContent className="p-6">
                            <FamilyManager familyGroup={{ id: 'temp', createdBy: activeAccountId, members: [] }} canAddMore={true} isOwner={true} />
                        </CardContent>
                    </Card>
                 </div>
            ) : null }
            
             {canAddPartner && (
                <div className="space-y-2">
                    <TitleSet level={2}
                        title="Add Your Partner (Private)"
                        subtitle="Add one partner to your family group. This relationship can be kept private from other family members or made public."
                        titleClassName="text-lg leading-7"
                        subtitleClassName="text-sm leading-6"
                    />
                    <Card>
                        <CardContent className="p-6">
                            <PartnerManager initialFamilyGroup={familyGroups[0] || null} />
                        </CardContent>
                    </Card>
                </div>
             )}
        </div>
    );
}
