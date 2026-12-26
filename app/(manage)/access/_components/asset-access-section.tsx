import { TitleSet } from '@neup/components/elements/titleset';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';

export type AssetAccessMember = {
  id: string;
  name: string;
  description: string;
  href?: string;
};

/** Renders the shared assigned-account list and access actions for any asset detail. */
export function AssetAccessSection({
  members,
  description,
  canManage,
  manageHref,
  manageLabel = 'Manage assignments',
}: {
  members: AssetAccessMember[];
  description: string;
  canManage: boolean;
  manageHref: string;
  manageLabel?: string;
}) {
  return (
    <section className="grid gap-3" aria-label="Assigned accounts">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <TitleSet level={2} title="Assigned accounts" subtitle={description} titleClassName="text-lg leading-7" subtitleClassName="text-sm leading-6" />
      </div>
      <CardGroup>
        {canManage && (
          <CardGroupItem
            href={manageHref}
            iconKey="access"
            title={manageLabel}
            description="Choose team members and roles for this account asset."
          />
        )}
        {members.length ? members.map((member) => (
          <CardGroupItem key={member.id} href={member.href} iconKey="access" title={member.name} description={member.description} />
        )) : <CardGroupItem title="No accounts assigned" description="Accounts assigned to this asset will appear here." />}
      </CardGroup>
    </section>
  );
}
