'use server';

/*
::neup.documentation::services-applications-form-actions-manage-page-data

Server actions and page-data loaders for the application management UI.

This module loads the application-management sections used by the `/application`
route

::end
*/

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  deleteManagedApplication,
  getManagedApplications,
  canCurrentAccountCreateApplication,
  updateManagedApplicationStatus,
} from '@/services/applications/manage';
import { getSignedApplications } from '@/services/applications/connected';
import { getPersonalAccountId } from '@/services/account/verify';
import prisma from '@neup/core/database/prisma';
import { logError } from '@/services/error-logger';
import type { ApplicationSection, FlatAppItem } from '@/services/applications/types';
import { revalidateApplicationDetailRoutes } from '@/services/applications/revalidate-routes';


export type { FlatAppItem } from '@/services/applications/types';

// Aggregates managed and connected applications for the applications list page.
export async function getApplicationsPageData() {
  const managedApplications = await getManagedApplications();
  const { internal, external } = await getSignedApplications();
  const canCreateApplication = await canCurrentAccountCreateApplication();
  const connectedApplications = [...internal, ...external];

  const managedItems: FlatAppItem[] = managedApplications.map((app) => ({
    id: app.id,
    name: app.name,
    icon: app.icon || undefined,
    source: 'managed',
  }));

  const managedIds = new Set(managedItems.map((app) => app.id));
  const connectedItems: FlatAppItem[] = connectedApplications
    .filter((app) => !managedIds.has(app.id))
    .map((app) => ({
      id: app.id,
      name: app.name,
      icon: app.icon || undefined,
      source: 'connected',
    }));

  return {
    allApplications: [...managedItems, ...connectedItems],
    canCreateApplication,
  };
}

// Deletes an application and redirects back to the applications list.
export async function deleteManagedApplicationFromDetailsPage(
  applicationId: string,
  redirectTo: string = '/application',
  _formData?: FormData,
) {
  const result = await deleteManagedApplication(applicationId);
  if (result.success) {
    redirect(redirectTo);
  }
}

const statusOptions = ['development', 'active', 'rejected', 'blocked'] as const;
type AppStatus = (typeof statusOptions)[number];

// Updates application status from a form submission.
export async function updateManagedApplicationStatusFromForm(formData: FormData) {
  const appId = String(formData.get('appId') || '');
  const status = String(formData.get('status') || '') as AppStatus;
  if (!statusOptions.includes(status)) return;
  await updateManagedApplicationStatus({ appId, status });
}


// ---------------------------------------------------------------------------
// Connected-only loader (for /connections)
// ---------------------------------------------------------------------------

/**
 * Function getConnectedApplicationsPageData.
 *
 * Returns only the "Using" section — ApplicationConnections for the personal account.
 * Used by /connections which now shows only connected apps.
 */
export async function getConnectedApplicationsPageData(): Promise<{
  apps: FlatAppItem[];
  error: boolean;
}> {
  const personalAccountId = await getPersonalAccountId();
  if (!personalAccountId) return { apps: [], error: false };

  try {
    const connections = await prisma.connection.findMany({
      where: { accountId: personalAccountId },
      select: {
        connectedAt: true,
        application: {
          select: {
            id: true,
            name: true,
            icon: true,
          },
        },
      },
      orderBy: { connectedAt: 'desc' },
    });

    const apps: FlatAppItem[] = connections.map((conn) => ({
      id: conn.application.id,
      name: conn.application.name,
      icon: conn.application.icon || undefined,
      source: 'connected' as const,
      connectedAt: conn.connectedAt.toISOString(),
    }));

    return { apps, error: false };
  } catch (error) {
    await logError('database', error, 'getConnectedApplicationsPageData');
    return { apps: [], error: true };
  }
}

// ---------------------------------------------------------------------------
// Development loader for /application
// ---------------------------------------------------------------------------

/** Loads the current account's application development section. */
export async function getApplicationsManagePageData(): Promise<{
  sections: ApplicationSection[];
  canCreateApplication: boolean;
  hasPartialError: boolean;
} | null> {
  const [devResult, canCreateApplication] = await Promise.all([
    Promise.allSettled([getManagedApplications()]),
    canCurrentAccountCreateApplication(),
  ]);

  const sections: ApplicationSection[] = [];
  let hasPartialError = false;

  // Development section
  const devSettled = devResult[0];
  if (devSettled.status === 'fulfilled') {
    const managed = devSettled.value;
    const apps: FlatAppItem[] = managed.map((app) => ({
      id: app.id,
      name: app.name,
      icon: app.icon || undefined,
      source: 'managed' as const,
      status: app.status,
    }));
    sections.push({ label: 'Development', apps });
  } else {
    hasPartialError = true;
    sections.push({ label: 'Development', apps: [], error: true });
  }

  return { sections, canCreateApplication, hasPartialError };
}
