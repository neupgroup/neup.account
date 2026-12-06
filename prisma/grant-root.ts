/*
::neup.documentation::grant-root-script

Grants the canonical root access role to one Neup Account account.

::public

Use this script to give a specific account the root role by account id or NeupID.

::public end

::private

The script ensures the root authz role exists before creating the access grant.

::private end

::end
*/

import 'dotenv/config';
import prisma from '@neup/core/database/prisma';
import { ensureAccessGrant } from '../services/access-model';
import { NEUP_ACCOUNT_ROOT_ROLE_PERMISSION_NAMES } from '../inapp/permissions/permission-catalog';

const ROOT_ROLE_ID = 'root-full-neup-account';
const APP_ID = 'neup.account';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set.');
}

// Usage:
//   tsx prisma/grant-root.ts <accountId>
//   tsx prisma/grant-root.ts --neupid <neupId>

async function main() {
  const args = process.argv.slice(2);

  let accountId: string | null = null;

  const neupidFlag = args.indexOf('--neupid');
  if (neupidFlag !== -1) {
    const neupId = args[neupidFlag + 1];
    if (!neupId) throw new Error('--neupid requires a value.');
    const record = await prisma.neupId.findUnique({ where: { id: neupId.toLowerCase() } });
    if (!record) throw new Error(`NeupID "${neupId}" not found.`);
    accountId = record.accountId;
  } else if (args[0]) {
    accountId = args[0];
  } else {
    throw new Error('Usage: tsx prisma/grant-root.ts <accountId>  OR  tsx prisma/grant-root.ts --neupid <neupId>');
  }

  const account = await prisma.account.findUnique({ where: { id: accountId }, select: { id: true, displayName: true } });
  if (!account) throw new Error(`Account "${accountId}" not found.`);

  // Upsert the root role and grant it through the canonical access table.
  await prisma.application.upsert({
    where: { id: APP_ID },
    update: {},
    create: { id: APP_ID, name: 'Neup Account' },
  });

  await prisma.authzRole.upsert({
    where: { id: ROOT_ROLE_ID },
    update: {
      name: 'individual.root',
      description: 'Root permission set for individual accounts.',
      appId: APP_ID,
      scopeFor: ['rootMgmt.self'],
      scopeLevel: 'assignable.byRoot',
      applicableFor: ['for_individual'],
      permissions: Array.from(new Set(NEUP_ACCOUNT_ROOT_ROLE_PERMISSION_NAMES)),
    },
    create: {
      id: ROOT_ROLE_ID,
      name: 'individual.root',
      description: 'Root permission set for individual accounts.',
      appId: APP_ID,
      scopeFor: ['rootMgmt.self'],
      scopeLevel: 'assignable.byRoot',
      applicableFor: ['for_individual'],
      permissions: Array.from(new Set(NEUP_ACCOUNT_ROOT_ROLE_PERMISSION_NAMES)),
    },
  });

  const grant = await ensureAccessGrant(prisma, {
    memberAccountId: accountId,
    parentAccountId: accountId,
    childAccountId: accountId,
    accessApplicationId: 'neup.account',
    roleId: ROOT_ROLE_ID,
  });
  const [verifiedRole, verifiedGrant] = await Promise.all([
    prisma.authzRole.findUnique({
      where: { id: ROOT_ROLE_ID },
      select: { id: true, name: true, appId: true, scopeLevel: true, permissions: true },
    }),
    prisma.access.findUnique({
      where: { id: grant.id },
      select: { id: true, memberAccountId: true, accessApplicationId: true, roleId: true, status: true },
    }),
  ]);
  if (!verifiedRole || !verifiedGrant || verifiedGrant.memberAccountId !== accountId || verifiedGrant.roleId !== ROOT_ROLE_ID) {
    throw new Error('Root grant verification failed.');
  }

  console.log(
    `Verified root grant for "${account.displayName}" (${accountId}): ` +
      `${verifiedRole.permissions?.length ?? 0} permissions, role=${verifiedRole.name}, ` +
      `app=${verifiedGrant.accessApplicationId}, access=${verifiedGrant.id}.`,
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error('grant-root failed:', e.message);
    await prisma.$disconnect();
    process.exit(1);
  });
