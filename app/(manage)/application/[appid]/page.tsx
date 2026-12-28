import type { Metadata } from 'next';
import { ApplicationDetailPage } from '@/app/(manage)/application/_components/application-detail-page';
import { formMetadata } from '@neup/core/metadata';
import { getApplicationDetailsForViewerV2 } from '@/services/applications/manage';

type Props = {
  params: Promise<{ appid: string }>;
  searchParams: Promise<{ workingProfile?: string }>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { appid } = await params;
  const { workingProfile } = await searchParams;
  const details = await getApplicationDetailsForViewerV2(appid);
  return formMetadata({
    title: details?.name ? `${details.name}'s Management` : 'Application Management',
  });
}

export default async function ApplicationCanonicalPage({ params, searchParams }: Props) {
  const { appid } = await params;
  const { workingProfile } = await searchParams;
  return <ApplicationDetailPage applicationId={appid} workingProfile={workingProfile} />;
}
