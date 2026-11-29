import { notFound } from "next/navigation";
import { getUserDetails, getAccountRoles, getAvailableRoles } from "@/services/manage/users";
import { BackButton } from "@neup/components/elements/backButton";
import { RoleEditor } from "./form";
import { TitleSet } from '@neup/components/elements/titleset';

export default async function UserPermissionsPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const userDetails = await getUserDetails(id);
    if (!userDetails) {
        notFound();
    }

    const [assignedRoles, availableRoles] = await Promise.all([
        getAccountRoles(id),
        getAvailableRoles(),
    ]);

    return (
        <div className="grid gap-8">
            <BackButton backsTo={`/manage/${id}`} />
            <TitleSet level={1}
                title="Manage Roles"
                subtitle={`Assign roles to @${userDetails.neupId}. Roles determine what the account can access.`}
                titleClassName="text-2xl leading-8"
                subtitleClassName="text-sm leading-6"
            />
            <RoleEditor
                accountId={id}
                availableRoles={availableRoles}
                initialAssignedRoleIds={assignedRoles.map((r) => r.id)}
            />
        </div>
    );
}
