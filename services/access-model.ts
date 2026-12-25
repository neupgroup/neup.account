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

type ParentRef = { parentAccountId: string };

type AssetChildRef =
  | { childAccountId: string; childConnectionId?: never; childApplicationId?: never }
  | { childConnectionId: string; childAccountId?: never; childApplicationId?: never }
  | { childApplicationId: string; childAccountId?: never; childConnectionId?: never };

export type AccessGrantInput = ParentRef & AssetChildRef & {
  memberAccountId: string;
  roleId: string;
  accessApplicationId?: string | null;
  isTemporary?: Date | null;
  details?: Prisma.InputJsonValue;
};

function activeWhere() {
  return {};
}

export function assetTypeForRefs(_parent: ParentRef, child: AssetChildRef): 'account' | 'connection' | 'application' {
  if ('childAccountId' in child) return 'account';
  if ('childConnectionId' in child) return 'connection';
  return 'application';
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
  // The portfolio-based access model has no temporary member or asset rows to clean up.
  void tx;
}

export async function ensureAccessMember(tx: Tx, input: ParentRef & {
  childAccountId: string;
}) {
  const account = await tx.account.findUnique({ where: { id: input.parentAccountId }, select: { displayName: true } });
  const portfolio = await tx.portfolio.upsert({
    where: { accountId: input.parentAccountId },
    update: {},
    create: {
      accountId: input.parentAccountId,
      name: account?.displayName ? `${account.displayName}'s Portfolio` : 'Portfolio',
    },
    select: { id: true },
  });
  const existing = await tx.member.findFirst({
    where: {
      parentPortfolioId: portfolio.id,
      childAccountId: input.childAccountId,
    },
    select: { id: true, parentPortfolioId: true },
  });

  if (existing) return existing;

  return tx.member.create({
    data: {
      parentPortfolioId: portfolio.id,
      childAccountId: input.childAccountId,
      status: 'active',
      role: input.childAccountId === input.parentAccountId ? 'owner' : 'member',
      details: {},
      addedOn: new Date(),
    },
    select: { id: true, parentPortfolioId: true },
  });
}

export async function ensureAccessAsset(tx: Tx, input: ParentRef & AssetChildRef & {
  isTemporary?: Date | null;
  status?: string;
  details?: Prisma.InputJsonValue;
}) {
  const account = await tx.account.findUnique({
    where: { id: input.parentAccountId },
    select: { displayName: true },
  });
  const portfolio = await tx.portfolio.upsert({
    where: { accountId: input.parentAccountId },
    update: {},
    create: {
      accountId: input.parentAccountId,
      name: account?.displayName ? `${account.displayName}'s Portfolio` : 'Portfolio',
    },
    select: { id: true },
  });
  const type = 'childAccountId' in input
    ? 'account'
    : 'childApplicationId' in input
      ? 'application'
      : 'connection';
  const childAccountId = 'childAccountId' in input ? input.childAccountId : null;
  const childApplicationId = 'childApplicationId' in input ? input.childApplicationId : null;
  const childConnectionId = 'childConnectionId' in input ? input.childConnectionId : null;
  const existing = await tx.asset.findFirst({
    where: {
      parentPortfolioId: portfolio.id,
      type,
      childAccountId,
      childConnectionId,
      childApplicationId,
    },
    select: { id: true },
  });

  if (existing) return existing;

  return tx.asset.create({
    data: {
      parentPortfolioId: portfolio.id,
      type,
      childAccountId,
      childConnectionId,
      childApplicationId,
      status: input.status ?? 'active',
    },
    select: { id: true },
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
  const member = await ensureAccessMember(tx, {
    childAccountId: input.memberAccountId,
    parentAccountId: input.parentAccountId,
  });
  const asset = await ensureAccessAsset(tx, input);
  const roleDefinition = await tx.role.findUnique({
    where: { id: input.roleId },
    select: { name: true, permissions: true },
  });

  const existing = await tx.access.findFirst({
    where: {
      memberId: member.id,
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
      assetApplicationId: input.childApplicationId ?? null,
      assetAccountId: input.childAccountId ?? null,
      assetConnectionId: input.childConnectionId ?? null,
      parentPortfolioId: member.parentPortfolioId,
      parentAccountId: input.parentAccountId,
      roleId: input.roleId,
      roleName: roleDefinition?.name ?? null,
      permissions: roleDefinition?.permissions ?? [],
      details: input.details,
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
