import 'dotenv/config';
import prisma, { Prisma } from '@neup/core/database/prisma';

const TARGET_NEUP_ID = 'neupkishor';

type LegacyBrandGrant = {
  access_id: string;
  legacy_member_id: string;
  member_account_id: string;
  brand_account_id: string;
  legacy_role_id: string;
  legacy_asset_id: string;
  role_record_id: string | null;
};

type TargetPortfolio = { id: string; name: string; accountId: string | null };

/** Copies active grants on the portfolio's brand assets into portfolio membership and the new access table. */
async function migrateBrandAccessToPortfolio() {
  return prisma.$transaction(async (transaction) => {
    const legacyTable = await transaction.$queryRaw<Array<{ table_name: string | null }>>`
      SELECT to_regclass('public.access_legacy')::text AS table_name
    `;
    if (!legacyTable[0]?.table_name) {
      throw new Error('The archived access_legacy table is missing; no data was changed.');
    }

    const identity = await transaction.neupId.findFirst({
      where: { OR: [{ id: TARGET_NEUP_ID }, { neupId: TARGET_NEUP_ID }], isPrimary: true },
      select: { accountId: true },
    });
    if (!identity) throw new Error(`Primary NeupID ${TARGET_NEUP_ID} was not found.`);

    const portfolio = await transaction.portfolio.findUnique({
      where: { accountId: identity.accountId },
      select: { id: true, name: true, accountId: true },
    });
    if (!portfolio) throw new Error(`No primary portfolio exists for NeupID ${TARGET_NEUP_ID}.`);

    const grants = await transaction.$queryRaw<LegacyBrandGrant[]>(Prisma.sql`
      SELECT DISTINCT
        legacy_access.id AS access_id,
        legacy_access.member_id AS legacy_member_id,
        legacy_access.member_account_id AS member_account_id,
        legacy_access.parent_account_id AS brand_account_id,
        legacy_access.role_id AS legacy_role_id,
        legacy_access.asset_id AS legacy_asset_id,
        role_record.id AS role_record_id
      FROM "access_legacy" AS legacy_access
      JOIN "assets" AS portfolio_asset
        ON portfolio_asset.portfolio_id = ${portfolio.id}
       AND portfolio_asset.type = 'account'::"portfolio_asset_type"
       AND portfolio_asset.child_account_id = legacy_access.parent_account_id
       AND portfolio_asset.status = 'active'
      LEFT JOIN LATERAL (
        SELECT candidate.id
        FROM "role" AS candidate
        WHERE candidate.member_id = legacy_access.member_id
          AND candidate.role_id = legacy_access.role_id
          AND candidate.asset_id = legacy_access.asset_id
        ORDER BY candidate.id
        LIMIT 1
      ) AS role_record ON TRUE
      WHERE legacy_access.member_account_id IS NOT NULL
        AND legacy_access.parent_account_id IS NOT NULL
        AND legacy_access.status = 'active'
        AND (legacy_access.is_temporary IS NULL OR legacy_access.is_temporary > CURRENT_TIMESTAMP)
      ORDER BY legacy_access.id
    `);

    let roleRecordsCreated = 0;
    for (const grant of grants) {
      if (grant.role_record_id) continue;

      const existingRole = await transaction.role.findFirst({
        where: {
          memberId: grant.legacy_member_id,
          roleId: grant.legacy_role_id,
          assetId: grant.legacy_asset_id,
        },
        select: { id: true },
      });
      if (existingRole) {
        grant.role_record_id = existingRole.id;
        continue;
      }

      const authorizationRole = await transaction.authzRole.findUnique({
        where: { id: grant.legacy_role_id },
        select: { name: true, permissions: true },
      });
      if (!authorizationRole) {
        throw new Error(`Authorization role ${grant.legacy_role_id} is missing for a legacy grant. No data was changed.`);
      }

      const createdRole = await transaction.role.create({
        data: {
          memberId: grant.legacy_member_id,
          assetId: grant.legacy_asset_id,
          roleId: grant.legacy_role_id,
          roleName: authorizationRole.name,
          permissions: authorizationRole.permissions ?? Prisma.JsonNull,
          status: 'active',
          details: { migratedFrom: 'access_legacy' },
        },
        select: { id: true },
      });
      grant.role_record_id = createdRole.id;
      roleRecordsCreated += 1;
    }

    const memberAccountIds = [...new Set(grants.map((grant) => grant.member_account_id))];
    const memberIds = new Map<string, string>();
    let portfolioMembersCreated = 0;
    for (const accountId of memberAccountIds) {
      const existing = await transaction.member.findFirst({
        where: { parentPortfolioId: portfolio.id, childAccountId: accountId },
        select: { id: true },
      });
      if (existing) {
        memberIds.set(accountId, existing.id);
        continue;
      }

      const created = await transaction.member.create({
        data: {
          parentPortfolioId: portfolio.id,
          childAccountId: accountId,
          status: 'active',
          details: { migratedFrom: 'access_legacy' },
          role: accountId === portfolio.accountId ? 'owner' : 'member',
          addedOn: new Date(),
        },
        select: { id: true },
      });
      memberIds.set(accountId, created.id);
      portfolioMembersCreated += 1;
    }

    const existingAccessRows = await transaction.access.findMany({
      where: {
        memberId: { in: [...memberIds.values()] },
        accessFor: 'account',
        accountId: { in: [...new Set(grants.map((grant) => grant.brand_account_id))] },
      },
      select: { memberId: true, accountId: true, roleId: true },
    });
    const existingGrantKeys = new Set(existingAccessRows.map((row) => `${row.memberId}:${row.accountId}:${row.roleId}`));
    const newGrantRows = grants.flatMap((grant) => {
      const memberId = memberIds.get(grant.member_account_id);
      if (!memberId) throw new Error(`Missing portfolio member for account ${grant.member_account_id}.`);
      if (!grant.role_record_id) throw new Error(`Missing role record for legacy grant ${grant.access_id}.`);
      const key = `${memberId}:${grant.brand_account_id}:${grant.role_record_id}`;
      if (existingGrantKeys.has(key)) return [];
      existingGrantKeys.add(key);
      return [{
        memberId,
        accessFor: 'account' as const,
        accountId: grant.brand_account_id,
        roleId: grant.role_record_id,
        status: 'active' as const,
      }];
    });

    if (newGrantRows.length > 0) {
      await transaction.access.createMany({ data: newGrantRows });
    }

    const brandAccountsCount = new Set(grants.map((grant) => grant.brand_account_id)).size;
    return {
      portfolio: portfolio.name,
      portfolioId: portfolio.id,
      brandAccountsWithActiveGrants: brandAccountsCount,
      activeLegacyGrantRows: grants.length,
      portfolioMembersCreated,
      portfolioAccessRowsCreated: newGrantRows.length,
      preexistingAccessRows: existingAccessRows.length,
      roleRecordsCreated,
    };
  });
}

/** Runs the data migration and closes the database connection. */
async function main() {
  try {
    const result = await migrateBrandAccessToPortfolio();
    console.info(JSON.stringify(result));
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error('Brand account portfolio access migration failed.', error);
  process.exitCode = 1;
});
