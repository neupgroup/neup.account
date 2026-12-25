import prisma from '@neup/core/database/prisma';

export type PortfolioApplicationsGroup = {
  portfolioId: string;
  portfolioName: string;
  applications: Array<{ id: string; name: string; description: string | null; icon: string | null }>;
};

/** Returns applications granted to active portfolio memberships for an account. */
export async function getPortfolioApplications(accountId: string): Promise<PortfolioApplicationsGroup[]> {
  const members = await prisma.member.findMany({
    where: {
      childAccountId: accountId,
      parentPortfolioId: { not: null },
      status: 'active',
    },
    select: {
      id: true,
      parentPortfolio: { select: { id: true, name: true, createdOn: true } },
    },
    orderBy: { addedOn: 'asc' },
  });

  const memberIds = members.map((member) => member.id);
  if (memberIds.length === 0) return [];

  const accessRows = await prisma.access.findMany({
    where: {
      memberId: { in: memberIds },
      status: 'active',
      asset: {
        type: 'application',
        childApplicationId: { not: null },
      },
    },
    select: {
      memberId: true,
      asset: { select: { childApplicationId: true } },
    },
  });

  const applicationIds = [...new Set(accessRows.flatMap((row) =>
    row.asset.childApplicationId ? [row.asset.childApplicationId] : []
  ))];
  if (applicationIds.length === 0) return [];

  const applications = await prisma.application.findMany({
    where: { id: { in: applicationIds } },
    select: { id: true, name: true, description: true, icon: true },
    orderBy: { name: 'asc' },
  });
  const applicationsById = new Map(applications.map((application) => [application.id, application]));

  const memberIdsByPortfolio = new Map<string, { name: string; memberIds: string[] }>();
  for (const member of members) {
    const parentPortfolio = member.parentPortfolio;
    if (!parentPortfolio) continue;
    const portfolio = memberIdsByPortfolio.get(parentPortfolio.id) ?? {
      name: parentPortfolio.name,
      memberIds: [],
    };
    portfolio.memberIds.push(member.id);
    memberIdsByPortfolio.set(parentPortfolio.id, portfolio);
  }

  return [...memberIdsByPortfolio.entries()].map(([portfolioId, portfolio]) => ({
    portfolioId,
    portfolioName: portfolio.name,
    applications: [...new Set(
      accessRows
        .filter((row) => portfolio.memberIds.includes(row.memberId))
        .flatMap((row) => row.asset.childApplicationId ? [row.asset.childApplicationId] : []),
    )]
      .map((applicationId) => applicationsById.get(applicationId))
      .filter((application): application is NonNullable<typeof application> => Boolean(application))
      .sort((left, right) => left.name.localeCompare(right.name)),
  }));
}
