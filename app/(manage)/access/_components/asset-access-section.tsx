import Link from 'next/link';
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
        {canManage && (
          <div className="flex gap-2">
            <Link href={manageHref} className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-accent">{manageLabel}</Link>
          </div>
        )}
      </div>
      <CardGroup>
        {members.length ? members.map((member) => (
          <CardGroupItem key={member.id} href={member.href} iconKey="access" title={member.name} description={member.description} />
        )) : <CardGroupItem title="No accounts assigned" description="Accounts assigned to this asset will appear here." />}
      </CardGroup>
    </section>
  );
}
