/** Example for granting a portfolio member access to an application asset. */
import prisma from '@neup/core/database/prisma';

async function grantAppAccess() {
  const appId = 'real-estate-app-id';
  const ownerAccountId = 'owner-account-xxx';
  const targetAccountId = 'target-user-yyy';
  const roleId = 'application-role-record-id';
  const role = await prisma.role.findUnique({ where: { id: roleId }, select: { name: true, permissions: true } });
  if (!role) throw new Error('The application role does not exist.');

  const portfolio = await prisma.portfolio.findUnique({
    where: { accountId: ownerAccountId },
    select: { id: true },
  });
  if (!portfolio) throw new Error('The owner portfolio does not exist.');

  let member = await prisma.member.findFirst({
    where: { parentPortfolioId: portfolio.id, childAccountId: targetAccountId },
    select: { id: true },
  });
  if (!member) {
    member = await prisma.member.create({
      data: {
        parentPortfolioId: portfolio.id,
        childAccountId: targetAccountId,
        status: 'active',
        role: 'member',
        details: {},
        addedOn: new Date(),
      },
      select: { id: true },
    });
  }

  let asset = await prisma.asset.findFirst({
    where: { parentPortfolioId: portfolio.id, type: 'application', childApplicationId: appId },
    select: { id: true },
  });
  if (!asset) {
    asset = await prisma.asset.create({
      data: { parentPortfolioId: portfolio.id, type: 'application', childApplicationId: appId },
      select: { id: true },
    });
  }

  const grant = await prisma.access.create({
    data: {
      memberId: member.id,
      memberAccountId: targetAccountId,
      assetId: asset.id,
      assetApplicationId: appId,
      parentPortfolioId: portfolio.id,
      parentAccountId: ownerAccountId,
      roleId,
      roleName: role.name,
      permissions: role.permissions,
    },
  });

  console.log('Access granted:', grant);
  return grant;
}

void grantAppAccess().catch((error: unknown) => {
  console.error('Example access grant failed.', error);
  process.exitCode = 1;
});
