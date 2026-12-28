import type { Metadata } from 'next';
import { ApplicationUsersPage } from '@/app/(manage)/application/_route-impl/users/page';
import { formMetadata } from '@neup/core/metadata';
import { getApplicationDetailsForViewerV2 } from '@/services/applications/manage';
import { getQueryParam } from '@/app/(manage)/application/_lib/query-param';

type Props = {
  params: Promise<{ appid: string }>;
  searchParams: Promise<{ role?: string | string[]; workingProfile?: string }>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { appid } = await params;
  const details = await getApplicationDetailsForViewerV2(appid);
  return formMetadata({
    title: details?.name ? `Users, ${details.name} Management` : 'Users, Application Management',
  });
}

export default async function ApplicationUsersCanonicalPage({ params, searchParams }: Props) {
  const { appid } = await params;
  const { role, workingProfile } = await searchParams;
  return ApplicationUsersPage({ applicationId: appid, role: getQueryParam(role), workingProfile });
}
