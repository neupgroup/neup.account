import { notFound } from "next/navigation";
import { getUserDetails } from "@/services/manage/users";
import { BackButton } from "@neup/components/elements/backButton";
import { TitleSet } from '@neup/components/elements/titleset';
import { DeletionManager } from "./form";
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';

export default async function UserDeletionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ workingProfile?: string }> }) {
    const { id } = await params;
    const { workingProfile } = await searchParams;
    const userDetails = await getUserDetails(id);
    if (!userDetails) {
        notFound();
    }
    
    return (
        <div className="grid gap-8">
            <div className="space-y-4">
                <BackButton backsTo={withWorkingProfile(`/manage/${id}`, workingProfile)} />
                <TitleSet level={1}
                    title="Account Deletion"
                    subtitle={`Manage the deletion process for @${userDetails.neupId}.`}
                    titleClassName="text-2xl leading-8"
                    subtitleClassName="text-sm leading-6"
                />
            </div>
            
            <DeletionManager accountId={userDetails.accountId} workingProfile={workingProfile} />
        </div>
    );
}
