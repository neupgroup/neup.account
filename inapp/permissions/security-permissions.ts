import {
  ACCESS_APPLICATION_ADD_PERMISSIONS,
  ACCESS_APPLICATION_REMOVE_PERMISSIONS,
  ACCESS_APPLICATION_VIEW_PERMISSIONS,
  ACCESS_CONNECTION_ADD_PERMISSIONS,
  ACCESS_CONNECTION_REMOVE_PERMISSIONS,
  ACCESS_CONNECTION_VIEW_PERMISSIONS,
} from '@/inapp/permissions/access-view-permissions';

export const SECURITY_PERMISSION_GROUPS = {
  password: ['neup_account.security.password.modify'],
  totp: ['neup_account.security.totp.add', 'neup_account.security.totp.remove'],
  backup: ['neup_account.security.backup_codes.view', 'neup_account.security.backup_codes.create'],
  recoveryAccounts: [
    'neup_account.security.recovery_accounts.view',
    'neup_account.security.recovery_accounts.add',
    'neup_account.security.recovery_accounts.remove',
  ],
  recoveryPhone: [
    'neup_account.security.recovery_phone.view',
    'neup_account.security.recovery_phone.add',
    'neup_account.security.recovery_phone.remove',
  ],
  recoveryEmail: [
    'neup_account.security.recovery_email.view',
    'neup_account.security.recovery_email.add',
    'neup_account.security.recovery_email.remove',
  ],
  devices: ['neup_account.security.login_devices.view'],
  recentActivities: ['neup_account.security.recent_activities.view'],
  thirdParty: [
    ...ACCESS_CONNECTION_VIEW_PERMISSIONS,
    ...ACCESS_CONNECTION_ADD_PERMISSIONS,
    ...ACCESS_CONNECTION_REMOVE_PERMISSIONS,
    ...ACCESS_APPLICATION_VIEW_PERMISSIONS,
    ...ACCESS_APPLICATION_ADD_PERMISSIONS,
    ...ACCESS_APPLICATION_REMOVE_PERMISSIONS,
  ],
} as const;

export const SECURITY_HUB_PERMISSIONS = Array.from(
  new Set(Object.values(SECURITY_PERMISSION_GROUPS).flat().filter((permission) => permission.startsWith('neup_account.security.'))),
);

export const SECURITY_ACTION_PERMISSIONS = {
  password: 'neup_account.security.password.modify',
  totpAdd: 'neup_account.security.totp.add',
  totpRemove: 'neup_account.security.totp.remove',
  backupView: 'neup_account.security.backup_codes.view',
  backupCreate: 'neup_account.security.backup_codes.create',
  recoveryAccountsView: 'neup_account.security.recovery_accounts.view',
  recoveryAccountsAdd: 'neup_account.security.recovery_accounts.add',
  recoveryAccountsRemove: 'neup_account.security.recovery_accounts.remove',
  recoveryPhoneView: 'neup_account.security.recovery_phone.view',
  recoveryPhoneAdd: 'neup_account.security.recovery_phone.add',
  recoveryPhoneRemove: 'neup_account.security.recovery_phone.remove',
  recoveryEmailView: 'neup_account.security.recovery_email.view',
  recoveryEmailAdd: 'neup_account.security.recovery_email.add',
  recoveryEmailRemove: 'neup_account.security.recovery_email.remove',
  devicesView: 'neup_account.security.login_devices.view',
  recentActivitiesView: 'neup_account.security.recent_activities.view',
} as const;

export type SecurityHubItem = {
  href: string;
  title: string;
  description: string;
  permissions: readonly string[];
  section: 'signIn' | 'recovery' | 'checks';
};

export const SECURITY_HUB_ITEMS: SecurityHubItem[] = [
  {
    section: 'signIn',
    href: '/security/password',
    title: 'Password',
    description: 'Change your password regularly to keep your account secure.',
    permissions: SECURITY_PERMISSION_GROUPS.password,
  },
  {
    section: 'signIn',
    href: '/security/totp',
    title: 'Authenticator App',
    description: 'Use an app for an extra layer of security (2FA).',
    permissions: SECURITY_PERMISSION_GROUPS.totp,
  },
  {
    section: 'recovery',
    href: '/security/backup',
    title: 'Backup Codes',
    description: 'Save codes to use if you lose access to your other recovery methods.',
    permissions: SECURITY_PERMISSION_GROUPS.backup,
  },
  {
    section: 'recovery',
    href: '/security/account',
    title: 'Recovery Account',
    description: 'Designate other NeupID accounts that can help you recover yours.',
    permissions: SECURITY_PERMISSION_GROUPS.recoveryAccounts,
  },
  {
    section: 'recovery',
    href: '/security/phone',
    title: 'Recovery Phone',
    description: 'Add or update your recovery phone number.',
    permissions: SECURITY_PERMISSION_GROUPS.recoveryPhone,
  },
  {
    section: 'recovery',
    href: '/security/email',
    title: 'Recovery Email',
    description: 'Add or update your recovery email address.',
    permissions: SECURITY_PERMISSION_GROUPS.recoveryEmail,
  },
  {
    section: 'checks',
    href: '/security/devices',
    title: 'Your Devices',
    description: 'See where you\'re signed in.',
    permissions: SECURITY_PERMISSION_GROUPS.devices,
  },
  {
    section: 'checks',
    href: '/data',
    title: 'Third-Party Apps',
    description: 'Manage apps that have access to your account data.',
    permissions: SECURITY_PERMISSION_GROUPS.thirdParty,
  },
];
