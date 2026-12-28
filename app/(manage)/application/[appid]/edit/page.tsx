import { ApplicationEditPage } from '@/app/(manage)/application/_route-impl/edit/page';

type Props = {
  params: Promise<{ appid: string }>;
  searchParams: Promise<{ workingProfile?: string }>;
};

export default async function ApplicationEditCanonicalPage({ params, searchParams }: Props) {
  const { appid } = await params;
  const { workingProfile } = await searchParams;
  return ApplicationEditPage({ applicationId: appid, workingProfile });
}
