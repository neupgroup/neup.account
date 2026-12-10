import {
  ACCESS_APPLICATION_VIEW_PERMISSIONS,
  ACCESS_CONNECTION_VIEW_PERMISSIONS,
} from '@/inapp/permissions/access-view-permissions';

export const DATA_PRIVACY_PERMISSION_GROUPS = {
  terms: ['neup_account.data.agreed_terms.view'],
  deleteAccount: ['neup_account.data.delete_account.start'],
  deactivateAccount: ['neup_account.data.deactivate_account.start'],
  materialization: ['neup_account.data.materialization.view', 'neup_account.data.materialization.modify'],
  appConnections: [...ACCESS_CONNECTION_VIEW_PERMISSIONS, ...ACCESS_APPLICATION_VIEW_PERMISSIONS],
  recentActivities: ['neup_account.security.recent_activities.view'],
} as const;

export const DATA_PRIVACY_NAV_PERMISSIONS = Array.from(
  new Set(Object.values(DATA_PRIVACY_PERMISSION_GROUPS).flat()),
);
