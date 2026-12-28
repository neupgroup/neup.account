'use client';

import { AppWindow, ChevronRight, Plus, type LucideIcon } from '@/components/icons';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';
import { Badge } from '@neup/components/ui/badge';
import type { FlatAppItem } from '@/services/applications/types';
import { applicationHref } from '@/app/(manage)/application/_lib/query-param';

function iconFor(appIcon?: string): LucideIcon {
  const iconMap: Record<string, LucideIcon> = { 'app-window': AppWindow };
  return appIcon ? (iconMap[appIcon] || AppWindow) : AppWindow;
}

function AppRow({ app, workingProfile }: { app: FlatAppItem; workingProfile?: string }) {
  const Icon = iconFor(app.icon);
  return (
    <CardGroupItem
      href={applicationHref('/application', app.id, workingProfile ? { workingProfile } : undefined)}
      className="group justify-between"
    >
      <div className="flex min-w-0 flex-1 items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-muted/60">
            <Icon className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              <p className="truncate text-base font-medium leading-6">{app.name}</p>
              {app.status === 'development' && <Badge variant="secondary">Dev</Badge>}
            </div>
            <p className="truncate font-mono text-sm text-muted-foreground">{app.slug ?? app.id}</p>
          </div>
        </div>
      </div>
    </CardGroupItem>
  );
}

function CreateAppRow({ workingProfile }: { workingProfile?: string }) {
  const query = workingProfile ? `?workingProfile=${encodeURIComponent(workingProfile)}` : '';
  return (
    <CardGroupItem href={`/application/add${query}`} className="group justify-between">
      <div className="flex min-w-0 flex-1 items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-muted/60">
            <Plus className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-medium leading-6 text-muted-foreground">Create Application</p>
            <p className="truncate text-sm text-muted-foreground/80">Register a new app and configure it later.</p>
          </div>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </div>
    </CardGroupItem>
  );
}

type Props = {
  sections: Array<{ label: 'Development'; apps: FlatAppItem[]; error?: boolean }>;
  canCreateApplication: boolean;
  workingProfile?: string;
};

export function ApplicationsPillView({ sections, canCreateApplication, workingProfile }: Props) {
  const section = sections[0];
  if (!section) return null;

  return (
    <div className="grid gap-4">
      {section.error ? (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="px-4 py-8 text-center text-sm text-muted-foreground sm:px-5">
            Could not load this section.
          </div>
        </div>
      ) : section.apps.length === 0 && !canCreateApplication ? (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="px-4 py-8 text-center text-sm text-muted-foreground sm:px-5">No applications found.</div>
        </div>
      ) : (
        <CardGroup>
          {canCreateApplication && <CreateAppRow workingProfile={workingProfile} />}
          {section.apps.map((app) => <AppRow key={app.id} app={app} workingProfile={workingProfile} />)}
          {section.apps.length === 0 && canCreateApplication && (
            <CardGroupItem className="justify-center text-center text-sm text-muted-foreground">
              No applications found.
            </CardGroupItem>
          )}
        </CardGroup>
      )}
    </div>
  );
}
