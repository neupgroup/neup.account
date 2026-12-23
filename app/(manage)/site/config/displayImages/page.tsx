import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { checkPermissions } from '@/services/user';
import { getResources } from '@/services/manage/site/resources';
import { DisplayImagesManager } from '../../../config/displayImages/display-images-manager.client';
import { permission } from '@neup/logica/permission';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';

const pagePermissions = [
  permission('root.display_images.view', 'for_individual', 'page'),
  permission('root.display_images.add', 'for_individual', 'page'),
  permission('root.display_images.delete', 'for_individual', 'page'),
  permission('root.display_images.update', 'for_individual', 'page'),
];

export default async function SiteConfigDisplayImagesPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
  const { workingProfile } = await searchParams;
  const accountId = await getWorkingProfile(workingProfile);
  if (!accountId) notFound();
  await requireAnyPermission404(['root.display_images.view'], accountId);
  const canView = await checkPermissions(['root.display_images.view']);
  if (!canView) {
    notFound();
  }

  const resources = await getResources(workingProfile || accountId);
  const canAdd = await checkPermissions(['root.display_images.add']);
  const canDelete = await checkPermissions(['root.display_images.delete']);
  const canUpdate = await checkPermissions(['root.display_images.update']);

  return (
    <div className="grid gap-8">
      <BackButton backsTo={withWorkingProfile("/site/config", workingProfile || accountId)} />
      <div>
        <h1 className="font-bold tracking-tight text-2xl leading-8">Display Images</h1>
        <p className="text-muted-foreground text-sm leading-6">
          Manage image resources used for profile photos, public illustrations, and future image categories.
        </p>
      </div>
      <DisplayImagesManager
        initialResources={resources}
        canAdd={canAdd}
        canDelete={canDelete}
        canUpdate={canUpdate}
        workingProfile={workingProfile || accountId}
      />
    </div>
  );
}
