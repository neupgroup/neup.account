import prisma from "@neup/core/database/prisma";

/** Canonical connection-grant row shape shared by application and bridge services. */
export type ApplicationConnectionGrant = {
  id: string;
  memberId: string;
  memberAccountId: string;
  memberConnectionId: string;
  applicationId: string;
  assetId: string;
  assetConnectionId: string;
  roleId: string;
  status: string;
};

/** Reads connection access grants from AccessConnection with normalized filters. */
export async function listApplicationConnectionGrants(input: {
  applicationId?: string;
  parentId?: string;
  assetConnectionId?: string;
  memberAccountId?: string;
}): Promise<ApplicationConnectionGrant[]> {
  const rows = await prisma.accessConnection.findMany({
    where: {
      ...(input.applicationId ? { applicationId: input.applicationId } : {}),
      ...(input.assetConnectionId
        ? { assetConnectionId: input.assetConnectionId }
        : {}),
      ...(input.memberAccountId
        ? { memberAccountId: input.memberAccountId }
        : {}),
      ...(input.parentId ? { asset: { parentAccountId: input.parentId } } : {}),
    },
    select: {
      id: true,
      memberId: true,
      memberAccountId: true,
      memberConnectionId: true,
      applicationId: true,
      assetId: true,
      assetConnectionId: true,
      roleId: true,
      status: true,
    },
    orderBy: [{ memberAccountId: "asc" }, { roleId: "asc" }, { id: "asc" }],
  });
  return rows;
}
