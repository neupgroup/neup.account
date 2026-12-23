import { RoleDetailsPage } from '@/app/(manage)/application/_route-impl/roles/[roleId]/page';

type Props = {
  params: Promise<{ appid: string; roleId: string }>;
  searchParams: Promise<{ mode?: string; workingProfile?: string }>;
};

export default async function RoleInfoEditCanonicalPage({ params, searchParams }: Props) {
  const { appid, roleId } = await params;
  const { mode, workingProfile } = await searchParams;
  return RoleDetailsPage({ applicationId: appid, roleId, mode, workingProfile, editingInfo: true });
}
