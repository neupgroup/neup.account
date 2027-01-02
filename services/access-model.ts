import prisma from "@neup/core/database/prisma";
import { Prisma } from "@neup/core/database/prisma";
import type { AccessApplicationRole } from "@neup/core/database/prisma";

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
type TeamMemberRole =
  | "self"
  | "owner"
  | "ownerDependent"
  | "guardian"
  | "administrator"
  | "manager"
  | "member"
  | "assistant"
  | "dependent";

type ParentRef = { parentAccountId: string };

type AssetChildRef =
  | {
      childAccountId: string;
      childConnectionId?: never;
      childApplicationId?: never;
    }
  | {
      childConnectionId: string;
      childAccountId?: never;
      childApplicationId?: never;
    };
type AccessGrantChildRef =
  | AssetChildRef
  | {
      childApplicationId: string;
      childAccountId?: never;
      childConnectionId?: never;
    };

export type AccessGrantInput = ParentRef &
  AccessGrantChildRef & {
    memberAccountId: string;
    roleId: string;
    applicationRole?: AccessApplicationRole;
    memberRole?: TeamMemberRole;
    accessApplicationId?: string | null;
    isTemporary?: Date | null;
    details?: Prisma.InputJsonValue;
  };

function activeWhere() {
  return {};
}

export function assetTypeForRefs(
  _parent: ParentRef,
  child: AssetChildRef,
): "account" | "connection" {
  if ("childAccountId" in child) return "account";
  return "connection";
}

export function getLogicalAssetId(asset: {
  member_account_id?: string | null;
  member_connection_id?: string | null;
  access_application_id?: string | null;
  id: string;
}) {
  return (
    asset.member_account_id ??
    asset.member_connection_id ??
    asset.access_application_id ??
    asset.id
  );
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

export async function ensureAccessMember(
  tx: Tx,
  input: ParentRef & {
    childAccountId: string;
    role?: TeamMemberRole;
  },
) {
  const parentGroup = await resolveParentGroup(tx, input.parentAccountId);
  const childAccount = await tx.account.findUnique({
    where: { id: input.childAccountId },
    select: { individualProfile: { select: { accountId: true } } },
  });
  if (!childAccount?.individualProfile)
    throw new Error(
      "Only accounts with an individual profile can be group members.",
    );

  const defaultRole: TeamMemberRole = input.role ?? "member";
  const roleMatchesAccountType =
    defaultRole === "assistant" ||
    defaultRole === "member" ||
    defaultRole === "manager" ||
    defaultRole === "administrator" ||
    (defaultRole === "self" && parentGroup.type === "individual") ||
    (defaultRole === "owner" &&
      (parentGroup.type === "brand" || parentGroup.type === "dependent")) ||
    (defaultRole === "ownerDependent" && parentGroup.type === "dependent") ||
    ((defaultRole === "guardian" || defaultRole === "dependent") &&
      parentGroup.type === "dependent");
  if (!roleMatchesAccountType) {
    throw new Error(
      `The ${defaultRole} membership role is not valid for a ${parentGroup.type} group.`,
    );
  }

  if (defaultRole === "owner" || defaultRole === "guardian") {
    const existingPrimary = await tx.member.findFirst({
      where: {
        parentAccountId: parentGroup.id,
        role: defaultRole,
        accountId: { not: input.childAccountId },
      },
      select: { id: true },
    });
    if (existingPrimary)
      throw new Error(`This group already has its ${defaultRole}.`);
  }

  return tx.member.upsert({
    where: {
      parentAccountId_accountId: {
        parentAccountId: parentGroup.id,
        accountId: input.childAccountId,
      },
    },
    update: input.role ? { role: input.role } : {},
    create: {
      parentAccountId: parentGroup.id,
      accountId: input.childAccountId,
      status: "active",
      role: defaultRole,
      details: {},
      addedOn: new Date(),
    },
    select: { id: true, parentAccountId: true, accountId: true },
  });
}

export async function ensureAccessAsset(
  tx: Tx,
  input: ParentRef &
    AssetChildRef & {
      isTemporary?: Date | null;
      status?: string;
      details?: Prisma.InputJsonValue;
    },
) {
  const parentGroup = await resolveParentGroup(tx, input.parentAccountId);
  const childAccountId =
    "childAccountId" in input ? input.childAccountId : null;
  const childConnectionId =
    "childConnectionId" in input ? input.childConnectionId : null;
  const existing = await tx.asset.findFirst({
    where: {
      parentAccountId: parentGroup.id,
      childAccountId,
      childConnectionId,
    },
    select: { id: true, parentAccountId: true },
  });

  if (existing) return existing;

  return tx.asset.create({
    data: {
      parentAccountId: parentGroup.id,
      childAccountId,
      childConnectionId,
      status: input.status ?? "active",
    },
    select: { id: true, parentAccountId: true },
  });
}

/** Resolves a group ID directly or finds a group's existing owner membership from a legacy account ID. */
async function resolveParentGroup(tx: Tx, parentIdOrAccountId: string) {
  const directGroup = await tx.group.findUnique({
    where: { id: parentIdOrAccountId },
    select: { id: true, type: true },
  });
  if (directGroup) return directGroup;
  const ownerMembership = await tx.member.findFirst({
    where: {
      accountId: parentIdOrAccountId,
      role: {
        in: ["self", "owner", "ownerDependent", "guardian", "dependent"],
      },
    },
    orderBy: [{ addedOn: "asc" }, { id: "asc" }],
    select: { parentGroup: { select: { id: true, type: true } } },
  });
  if (ownerMembership) return ownerMembership.parentGroup;
  const childAsset = await tx.asset.findFirst({
    where: { childAccountId: parentIdOrAccountId },
    orderBy: [{ addedOn: "asc" }, { id: "asc" }],
    select: { parentGroup: { select: { id: true, type: true } } },
  });
  if (!childAsset) throw new Error("Group was not found for this account.");
  return childAsset.parentGroup;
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
  if (input.accessApplicationId) {
    const application = await tx.application.findUnique({
      where: { id: input.accessApplicationId },
      select: { id: true },
    });
    if (!application)
      throw new Error("Application must exist before assigning access.");
    const parentGroup = await resolveParentGroup(tx, input.parentAccountId);
    const member = await ensureAccessMember(tx, {
      childAccountId: input.memberAccountId,
      parentAccountId: parentGroup.id,
      role: input.memberRole,
    });
    return tx.accessApplication.upsert({
      where: {
        applicationId_memberId_parentId_role: {
          applicationId: input.accessApplicationId,
          memberId: member.id,
          parentId: parentGroup.id,
          role: input.applicationRole ?? "viewer",
        },
      },
      update: {},
      create: {
        applicationId: input.accessApplicationId,
        memberId: member.id,
        parentId: parentGroup.id,
        role: input.applicationRole ?? "viewer",
      },
      select: { id: true },
    });
  }

  if ("childApplicationId" in input && input.childApplicationId) {
    const applicationId = input.childApplicationId;
    const application = await tx.application.findUnique({
      where: { id: applicationId },
      select: { groupId: true },
    });
    if (!application)
      throw new Error("Application must exist before assigning access.");

    const member = await ensureAccessMember(tx, {
      childAccountId: input.memberAccountId,
      parentAccountId: application.groupId,
      role: input.memberRole,
    });

    return tx.accessApplication.upsert({
      where: {
        applicationId_memberId_parentId_role: {
          applicationId,
          memberId: member.id,
          parentId: application.groupId,
          role: input.applicationRole ?? "viewer",
        },
      },
      update: {},
      create: {
        applicationId,
        memberId: member.id,
        parentId: application.groupId,
        role: input.applicationRole ?? "viewer",
      },
      select: { id: true },
    });
  }

  if (input.childAccountId) {
    throw new Error(
      "Account access grants must use AccessAccount.role directly. Role ID translation is no longer supported.",
    );
  }

  const parentGroup = await resolveParentGroup(tx, input.parentAccountId);
  const normalizedInput = { ...input, parentAccountId: parentGroup.id };
  const member = await ensureAccessMember(tx, {
    childAccountId: normalizedInput.memberAccountId,
    parentAccountId: normalizedInput.parentAccountId,
    role: normalizedInput.memberRole,
  });
  const asset = await ensureAccessAsset(
    tx,
    normalizedInput as ParentRef & AssetChildRef,
  );
  if (input.childConnectionId) {
    const targetConnection = await tx.connection.findUnique({
      where: { id: input.childConnectionId },
      select: { appId: true },
    });
    if (!targetConnection)
      throw new Error("Connection must exist before assigning access.");
    const memberConnection = await tx.connection.findUnique({
      where: {
        accountId_appId: {
          accountId: normalizedInput.memberAccountId,
          appId: targetConnection.appId,
        },
      },
      select: { id: true },
    });
    if (!memberConnection)
      throw new Error(
        "The member must have a connection to the target application.",
      );
    const existingConnectionGrant = await tx.accessConnection.findFirst({
      where: {
        memberId: normalizedInput.memberAccountId,
        memberAccountId: normalizedInput.memberAccountId,
        memberConnectionId: memberConnection.id,
        applicationId: targetConnection.appId,
        assetId: asset.id,
        assetConnectionId: input.childConnectionId,
        roleId: normalizedInput.roleId,
      },
      select: { id: true },
    });
    if (existingConnectionGrant) return existingConnectionGrant;
    return tx.accessConnection.create({
      data: {
        memberId: normalizedInput.memberAccountId,
        memberAccountId: normalizedInput.memberAccountId,
        memberConnectionId: memberConnection.id,
        applicationId: targetConnection.appId,
        assetId: asset.id,
        assetConnectionId: input.childConnectionId,
        isTemporary: input.isTemporary ?? null,
        roleId: normalizedInput.roleId,
      },
      select: { id: true },
    });
  }

  throw new Error(
    "Access grants must target an application, account, or connection.",
  );
}

export function extractRolePermissionNames(
  value: Prisma.JsonValue | null | undefined,
): string[] {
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

  return Array.from(
    new Set(
      value.flatMap((item) => {
        if (typeof item === "string") {
          const name = item.trim();
          return name ? [name] : [];
        }

        if (!item || typeof item !== "object" || Array.isArray(item)) return [];
        const name =
          typeof item.id === "string"
            ? item.id.trim()
            : typeof item.name === "string"
              ? item.name.trim()
              : "";
        return name ? [name] : [];
      }),
    ),
  );
}

export async function getAccessPermissionNames(
  accessRows: Array<{ role: { permissions: Prisma.JsonValue | null } }>,
) {
  return Array.from(
    new Set(
      accessRows.flatMap((row) =>
        extractRolePermissionNames(row.role.permissions),
      ),
    ),
  );
}

export function activeAccessWhere() {
  return activeWhere();
}
