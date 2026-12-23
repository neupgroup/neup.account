import { notFound } from 'next/navigation';
import { BackButton } from '@neup/components/elements/backButton';
import { checkPermissions } from '@/services/user';
import { getSocialLinks } from '@/services/manage/site/socials';
import { SocialLinksManager } from '../../../config/socials/social-links-manager';
import { permission } from '@neup/logica/permission';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { requireAnyPermission404 } from '@/services/account/permission-guards';
import { withWorkingProfile } from '@/app/(manage)/manage/working-profile-href';

const pagePermissions = [
  permission('site.socials.read', 'for_individual', 'page'),
  permission('site.socials.update', 'for_individual', 'page'),
];

/**
 * ::neup.documentation::manage-site-config-socials-page
 * ::title Site Social Links Manage Page
 *
 * Renders the root-managed interface for listing and updating footer social links.
 *
 * ::public
 *
 * Users need `site.socials.read` to view the page, while `site.socials.update` also unlocks the editing actions inside the manager.
 *
 * ::public end
 *
 * ::private
 *
 * The page accepts root-managed access because permission checks flow through the selected-account access model before loading the social-link service.
 *
 * ::private end
 *
 * ::end
 */
export default async function SiteConfigSocialsPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
  const { workingProfile } = await searchParams;
  const accountId = await getWorkingProfile(workingProfile);
  if (!accountId) notFound();
  await requireAnyPermission404(['site.socials.read', 'site.socials.update'], accountId);
  const canView =
    (await checkPermissions(['site.socials.read'])) ||
    (await checkPermissions(['site.socials.update']));
  if (!canView) {
    notFound();
  }

  const initialLinks = await getSocialLinks(workingProfile || accountId);

  return (
    <div className="grid gap-8">
      <BackButton backsTo={withWorkingProfile("/site/config", workingProfile || accountId)} />
      <div>
        <h1 className="font-bold tracking-tight text-2xl leading-8">Footer Social Accounts</h1>
        <p className="text-muted-foreground text-sm leading-6">
          Add and manage social media links shown in the website footer.
        </p>
      </div>
      <SocialLinksManager initialLinks={initialLinks} workingProfile={workingProfile || accountId} />
    </div>
  );
}
