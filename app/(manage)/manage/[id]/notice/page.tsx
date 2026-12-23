

import { notFound } from "next/navigation";
import { getUserDetails, getAccountDetails } from "@/services/manage/users";
import { BlockServiceAccessForm, SendWarningForm } from "../forms";
import { BackButton } from "@neup/components/elements/backButton";
import { TitleSet } from '@neup/components/elements/titleset';
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';


export default async function UserNoticePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ workingProfile?: string }> }) {
    const { id } = await params;
    const { workingProfile } = await searchParams;
    const userDetails = await getUserDetails(id);
     if (!userDetails) {
        notFound();
    }
    
    const accountDetails = await getAccountDetails(id);

    return (
        <div className="grid gap-8">
            <div className="space-y-4">
                <BackButton backsTo={withWorkingProfile(`/manage/${id}`, workingProfile)} />
                 <TitleSet level={1}
                    title="Manage Notices & Actions"
                    subtitle={`Send warnings or apply administrative actions to @${userDetails.neupId}.`}
                    titleClassName="text-2xl leading-8"
                    subtitleClassName="text-sm leading-6"
                />
            </div>
            
            <SendWarningForm userId={userDetails.accountId} />

            <div className="border-t pt-8">
                <BlockServiceAccessForm 
                    userId={userDetails.accountId} 
                    currentBlock={accountDetails?.block || null} 
                />
            </div>
        </div>
    );
}
