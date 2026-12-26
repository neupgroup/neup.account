import prisma from '@neup/core/database/prisma';
import { ensureAccessGrant } from '../services/access-model';

/** Grants an application role to an account under the application's owner account. */
async function grantApplicationAccess() {
  const appId = 'real-estate-app-id';
  const ownerAccountId = 'owner-account-xxx';
  const memberAccountId = 'target-user-yyy';
  const roleId = 'application-role-record-id';

  const role = await prisma.role.findUnique({
    where: { id: roleId },
    select: { appId: true },
  });
  if (!role || role.appId !== appId) throw new Error('The application role does not exist.');

  const grant = await prisma.$transaction((tx) => ensureAccessGrant(tx, {
    parentAccountId: ownerAccountId,
    memberAccountId,
    childApplicationId: appId,
    roleId,
  }));

  console.log('Access granted:', grant);
  return grant;
}

void grantApplicationAccess().catch((error: unknown) => {
  console.error('Example access grant failed.', error);
  process.exitCode = 1;
});
