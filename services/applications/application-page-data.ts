import type {
  ApplicationSection,
  FlatAppItem,
} from "@/services/applications/types";
import {
  canCurrentAccountCreateApplication,
  getManagedApplications,
} from "@/services/applications/manage";

/** Loads the current account's application management sections. */
export async function getApplicationsManagePageData(): Promise<{
  sections: ApplicationSection[];
  canCreateApplication: boolean;
  hasPartialError: boolean;
} | null> {
  const [managedResult, canCreateApplication] = await Promise.all([
    Promise.allSettled([getManagedApplications()]),
    canCurrentAccountCreateApplication(),
  ]);

  const sections: ApplicationSection[] = [];
  let hasPartialError = false;
  const managedSettled = managedResult[0];

  if (managedSettled.status === "fulfilled") {
    const apps: FlatAppItem[] = managedSettled.value.map((app) => ({
      id: app.id,
      name: app.name,
      icon: app.icon || undefined,
      source: "managed",
      status: app.status,
    }));
    sections.push({ label: "Development", apps });
  } else {
    hasPartialError = true;
    sections.push({ label: "Development", apps: [], error: true });
  }

  return { sections, canCreateApplication, hasPartialError };
}
