import { ApplicationConfigPage } from '@/app/(manage)/application/_route-impl/config/page';

type Props = {
  params: Promise<{ appid: string }>;
  searchParams: Promise<{ mode?: string; workingProfile?: string }>;
};

export default async function ApplicationConfigCanonicalPage({ params, searchParams }: Props) {
  const { appid } = await params;
  const { mode, workingProfile } = await searchParams;
  return ApplicationConfigPage({ applicationId: appid, mode, workingProfile });
}
