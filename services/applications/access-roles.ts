import type { AccessApplicationRole } from '@neup/core/database/prisma';
import { getApplicationPermissionNames, type ApplicationPermissionBase } from '@/services/applications/permission-definitions';

/** Resolves fixed application access roles to the permission names they grant. */
export function applicationRolePermissions(role: AccessApplicationRole): string[] {
  const roleBases: Partial<Record<AccessApplicationRole, ApplicationPermissionBase[]>> = {
    administrator: ['view', 'basics.edit', 'config.view', 'config.update', 'create', 'delete', 'logs.view', 'devlogs.view', 'devlogs.clear', 'roles.view', 'roles.manage', 'roles.resetPush', 'account.view', 'account.delete', 'account.profile.update', 'account.role.update', 'account.connection.assign', 'user.view', 'user.remove', 'user.updateBasics', 'user.updateRole', 'user.role.assignPublicRoles', 'user.role.assignPublicRequestableRoles', 'user.role.assignRootRoles'],
    manager: ['view', 'basics.edit', 'config.view', 'config.update', 'logs.view', 'devlogs.view', 'roles.view', 'roles.manage', 'account.view', 'account.profile.update', 'account.role.update', 'user.view', 'user.updateBasics', 'user.updateRole'],
    developerAdministrator: ['view', 'basics.edit', 'config.view', 'config.update', 'logs.view', 'devlogs.view', 'devlogs.clear', 'roles.view', 'roles.manage', 'roles.resetPush'],
    developerManager: ['view', 'basics.edit', 'config.view', 'config.update', 'logs.view', 'devlogs.view', 'roles.view', 'roles.manage'],
    developer: ['view', 'config.view', 'logs.view', 'devlogs.view', 'roles.view'],
    analyst: ['view', 'config.view', 'logs.view', 'devlogs.view', 'account.view', 'user.view'],
    reporter: ['view', 'logs.view', 'devlogs.view', 'account.view', 'user.view'],
    userAdministrator: ['view', 'account.view', 'account.delete', 'account.profile.update', 'account.role.update', 'account.connection.assign', 'user.view', 'user.remove', 'user.updateBasics', 'user.updateRole', 'user.role.assignPublicRoles', 'user.role.assignPublicRequestableRoles', 'user.role.assignRootRoles'],
    userManager: ['view', 'account.view', 'account.profile.update', 'account.role.update', 'user.view', 'user.updateBasics', 'user.updateRole', 'user.role.assignPublicRoles', 'user.role.assignPublicRequestableRoles'],
    userReporter: ['view', 'account.view', 'user.view'],
    planAdministrator: ['view'],
    planManager: ['view'],
    planReporter: ['view'],
    financeAdministrator: ['view'],
    financeManager: ['view'],
    financeReporter: ['view'],
    viewer: ['view'],
  };
  return getApplicationPermissionNames(roleBases[role] ?? ['view'], role === 'administrator' ? ['public', 'managed', 'root'] : ['public', 'managed']);
}
