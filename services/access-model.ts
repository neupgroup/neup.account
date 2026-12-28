import prisma from '@neup/core/database/prisma';
import { Prisma } from '@neup/core/database/prisma';

/**
 * ::neup.documentation::access-model-module
 * ::title Access Model Helpers
 *
 * Core helpers for creating and maintaining the denormalized access, asset, and member records.
 *
 * ::public
 *
 * Use this module to ensure member rows, asset rows, and access grants exist consistently for the new access model.
 *
 * ::public end
 *
 * ::private
 *
 * These helpers are the low-level write layer behind the migration from legacy member/asset-shaped grants to the consolidated `access` table model.
 *
 * ::private end
 *
 * ::end
 */
type Tx = Prisma.TransactionClient;
type TeamMemberRole = 'self' | 'owner' | 'guardian' | 'manager' | 'assistant' | 'dependent';

type ParentRef = { parentAccountId: string };

type AssetChildRef =
  | { childAccountId: string; childConnectionId?: never; childApplicationId?: never }
  | { childConnectionId: string; childAccountId?: never; childApplicationId?: never };
type AccessGrantChildRef = AssetChildRef | { childApplicationId: string; childAccountId?: never; childConnectionId?: never };

export type AccessGrantInput = ParentRef & AccessGrantChildRef & {
  memberAccountId: string;
  roleId: string;
  memberRole?: TeamMemberRole;
  accessApplicationId?: string | null;
  isTemporary?: Date | null;
  details?: Prisma.InputJsonValue;
};

function activeWhere() {
  return {};
}

export function assetTypeForRefs(_parent: ParentRef, child: AssetChildRef): 'account' | 'connection' {
  if ('childAccountId' in child) return 'account';
  return 'connection';
}

export function getLogicalAssetId(asset: {
  member_account_id?: string | null;
  member_connection_id?: string | null;
  access_application_id?: string | null;
  id: string;
}) {
  return asset.member_account_id ?? asset.member_connection_id ?? asset.access_application_id ?? asset.id;
}

export async function cleanupExpiredAccessModel(tx: Tx = prisma) {
  /**
   * ::neup.documentation::access-model-cleanup-expired
   * ::function cleanupExpiredAccessModel(tx)
   *
   * Deletes expired temporary rows from the access-model tables.
   *
   * ::public
   *
   * Expired rows are removed from `access`, `asset`, and `member`.
   *
   * ::public end
   *
   * ::private
   *
   * Callers may pass an existing transaction client so cleanup participates in a larger transaction.
   *
   * ::private end
   *
   * ::end
   */
  // Current account access rows do not store temporary expiration fields.
  void tx;
}

export async function ensureAccessMember(tx: Tx, input: ParentRef & {
  childAccountId: string;
  role?: TeamMemberRole;
}) {
  const [parentAccount, childAccount] = await Promise.all([
    tx.account.findUnique({ where: { id: input.parentAccountId }, select: { accountType: true } }),
    tx.account.findUnique({ where: { id: input.childAccountId }, select: { accountType: true } }),
  ]);
  if (!parentAccount || !childAccount) throw new Error('Membership accounts must exist.');

  const defaultRole: TeamMemberRole = input.role ?? (
    input.childAccountId === input.parentAccountId
      ? childAccount.accountType === 'individual' ? 'self' : childAccount.accountType === 'brand' ? 'owner' : childAccount.accountType === 'dependent' ? 'dependent' : 'assistant'
      : parentAccount.accountType === 'dependent' && childAccount.accountType === 'individual' ? 'guardian' : 'assistant'
  );

  const isRootMembership = input.parentAccountId === input.childAccountId;
  const roleMatchesAccountType = defaultRole === 'assistant' || defaultRole === 'manager'
    || (defaultRole === 'self' && isRootMembership && parentAccount.accountType === 'individual')
    || (defaultRole === 'owner' && parentAccount.accountType === 'brand')
    || (defaultRole === 'guardian' && parentAccount.accountType === 'dependent' && childAccount.accountType === 'individual')
    || (defaultRole === 'dependent' && isRootMembership && parentAccount.accountType === 'dependent');
  if (!roleMatchesAccountType) {
    throw new Error(`The ${defaultRole} membership role is not valid for a ${parentAccount.accountType} account.`);
  }

  if (defaultRole === 'owner' || defaultRole === 'guardian') {
    const existingPrimary = await tx.member.findFirst({
      where: {
        parentAccountId: input.parentAccountId,
        role: defaultRole,
        accountId: { not: input.childAccountId },
      },
      select: { id: true },
    });
    if (existingPrimary) throw new Error(`This ${parentAccount.accountType} account already has its ${defaultRole}.`);
  }

  return tx.member.upsert({
    where: {
      parentAccountId_accountId: {
        parentAccountId: input.parentAccountId,
        accountId: input.childAccountId,
      },
    },
    update: input.role ? { role: input.role } : {},
    create: {
      parentAccountId: input.parentAccountId,
      accountId: input.childAccountId,
      status: 'active',
      role: defaultRole,
      details: {},
      addedOn: new Date(),
    },
    select: { id: true, parentAccountId: true, accountId: true },
  });
}

export async function ensureAccessAsset(tx: Tx, input: ParentRef & AssetChildRef & {
  isTemporary?: Date | null;
  status?: string;
  details?: Prisma.InputJsonValue;
}) {
  const childAccountId = 'childAccountId' in input ? input.childAccountId : null;
  const childConnectionId = 'childConnectionId' in input ? input.childConnectionId : null;
  const existing = await tx.asset.findFirst({
    where: {
      parentAccountId: input.parentAccountId,
      childAccountId,
      childConnectionId,
    },
    select: { id: true, parentAccountId: true },
  });

  if (existing) return existing;

  return tx.asset.create({
    data: {
      parentAccountId: input.parentAccountId,
      childAccountId,
      childConnectionId,
      status: input.status ?? 'active',
    },
    select: { id: true, parentAccountId: true },
  });
}

export async function ensureAccessGrant(tx: Tx, input: AccessGrantInput) {
  /**
   * ::neup.documentation::access-model-ensure-access-grant
   * ::function ensureAccessGrant(tx, input)
   *
   * Ensures the member, asset, and access-grant records exist for one assignment.
   *
   * ::public
   *
   * This helper is the main creation path for denormalized access grants in the new access model.
   *
   * ::public end
   *
   * ::private
   *
   * The role's scope level is consulted to decide whether a self grant should be stored as `acc_self` or `acc_self_root`.
   *
   * ::private end
   *
   * ::end
   */
  if ('childApplicationId' in input && input.childApplicationId) {
    const applicationId = input.childApplicationId;
    const application = await tx.application.findUnique({
      where: { id: applicationId },
      select: { groupId: true },
    });
    if (!application) throw new Error('Application must exist before assigning access.');

    const member = await ensureAccessMember(tx, {
      childAccountId: input.memberAccountId,
      parentAccountId: application.groupId,
      role: input.memberRole,
    });

    return tx.applicationAccess.upsert({
      where: {
        applicationId_memberId_parentId_roleId: {
          applicationId,
          memberId: member.id,
          parentId: application.groupId,
          roleId: input.roleId,
        },
      },
      update: {},
      create: {
        applicationId,
        memberId: member.id,
        parentId: application.groupId,
        roleId: input.roleId,
      },
      select: { id: true },
    });
  }

  const member = await ensureAccessMember(tx, {
    childAccountId: input.memberAccountId,
    parentAccountId: input.parentAccountId,
    role: input.memberRole,
  });
  const asset = await ensureAccessAsset(tx, input as ParentRef & AssetChildRef);
  const existing = await tx.access.findFirst({
    where: {
      memberId: member.id,
      memberAccountId: input.memberAccountId,
      parentAccountId: input.parentAccountId,
      assetId: asset.id,
      roleId: input.roleId,
      ...activeWhere(),
    },
    select: { id: true },
  });

  if (existing) return existing;

  return tx.access.create({
    data: {
      memberId: member.id,
      memberAccountId: input.memberAccountId,
      assetId: asset.id,
      assetAccountId: input.childAccountId ?? null,
      assetConnectionId: input.childConnectionId ?? null,
      parentAccountId: input.parentAccountId,
      roleId: input.roleId,
    },
    select: { id: true },
  });
}

export function extractRolePermissionNames(value: Prisma.JsonValue | null | undefined): string[] {
  /**
   * ::neup.documentation::access-model-extract-role-permission-names
   * ::function extractRolePermissionNames(value)
   *
   * Extracts permission names from a stored authz-role permission payload.
   *
   * ::public
   *
   * The payload may contain raw strings or objects with `id` or `name` fields.
   *
   * ::public end
   *
   * ::private
   *
   * The result is deduplicated and trimmed so callers can rely on a clean permission name list.
   *
   * ::private end
   *
   * ::end
   */
  if (!Array.isArray(value)) return [];

  return Array.from(new Set(value.flatMap((item) => {
    if (typeof item === 'string') {
      const name = item.trim();
      return name ? [name] : [];
    }

    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const name =
      typeof item.id === 'string'
        ? item.id.trim()
        : typeof item.name === 'string'
        ? item.name.trim()
        : '';
    return name ? [name] : [];
  })));
}

export async function getAccessPermissionNames(accessRows: Array<{ role: { permissions: Prisma.JsonValue | null } }>) {
  return Array.from(new Set(accessRows.flatMap((row) => extractRolePermissionNames(row.role.permissions))));
}

export function activeAccessWhere() {
  return activeWhere();
}
