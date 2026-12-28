import { ApplicationRequestsPage } from '@/app/(manage)/application/_route-impl/requests/page';

type Props = {
  params: Promise<{ appid: string }>;
  searchParams: Promise<{ workingProfile?: string }>;
};

export default async function ApplicationRequestsCanonicalPage({ params, searchParams }: Props) {
  const { appid } = await params;
  const { workingProfile } = await searchParams;
  return ApplicationRequestsPage({ applicationId: appid, workingProfile });
}
