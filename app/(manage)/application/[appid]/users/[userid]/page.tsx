import { ApplicationUserDetailsPage } from '@/app/(manage)/application/_route-impl/users/[connId]/page';

type Props = {
  params: Promise<{ appid: string; userid: string }>;
  searchParams: Promise<{
    query?: string;
    role?: string;
    status?: string;
    activeSince?: string;
    sort?: string;
    workingProfile?: string;
  }>;
};

export default async function ApplicationUserDetailsCanonicalPage({ params, searchParams }: Props) {
  const { appid, userid } = await params;
  const { query, role, status, activeSince, sort, workingProfile } = await searchParams;
  return ApplicationUserDetailsPage({
    appId: appid,
    connId: userid,
    query,
    role,
    status,
    activeSince,
    sort,
    workingProfile,
  });
}
