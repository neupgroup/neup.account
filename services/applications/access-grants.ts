import prisma from "@neup/core/database/prisma";
import type { AccessApplicationRole } from "@neup/core/database/prisma";
import { applicationRolePermissions } from "@/services/applications/access-roles";

/** Normalized application grant data shared by application and bridge services. */
export type ApplicationAccessGrant = {
  id: string;
  applicationId: string;
  parentId: string;
  memberId: string;
  memberAccountId: string;
  role: AccessApplicationRole;
  roleId: string;
  roleName: string;
  permissions: string[];
};

/** Reads application grants from the canonical AccessApplication table. */
export async function listApplicationAccessGrants(input: {
  applicationId: string;
  parentId?: string;
  memberAccountId?: string;
  anyOf?: Array<{ parentId?: string; memberAccountId?: string }>;
}): Promise<ApplicationAccessGrant[]> {
  const scopeWhere = input.anyOf?.length
    ? {
        OR: input.anyOf.map((scope) => ({
          ...(scope.parentId ? { parentId: scope.parentId } : {}),
          ...(scope.memberAccountId
            ? { member: { accountId: scope.memberAccountId } }
            : {}),
        })),
      }
    : {
        ...(input.parentId ? { parentId: input.parentId } : {}),
        ...(input.memberAccountId
          ? { member: { accountId: input.memberAccountId } }
          : {}),
      };
  const rows = await prisma.accessApplication.findMany({
    where: {
      applicationId: input.applicationId,
      ...scopeWhere,
    },
    select: {
      id: true,
      applicationId: true,
      parentId: true,
      memberId: true,
      role: true,
      member: { select: { accountId: true } },
    },
    orderBy: [{ memberId: "asc" }, { role: "asc" }, { id: "asc" }],
  });

  return rows.map((row) => ({
    id: row.id,
    applicationId: row.applicationId,
    parentId: row.parentId,
    memberId: row.memberId,
    memberAccountId: row.member.accountId,
    role: row.role,
    roleId: row.role,
    roleName: row.role,
    permissions: applicationRolePermissions(row.role),
  }));
}

/** Returns the distinct fixed application roles granted to one account. */
export async function listApplicationRolesForAccount(
  accountId: string,
  applicationId: string,
): Promise<AccessApplicationRole[]> {
  const grants = await listApplicationAccessGrants({
    applicationId,
    memberAccountId: accountId,
  });
  return Array.from(new Set(grants.map((grant) => grant.role)));
}
