import { changePassword } from '@/services/security/password';
import { getUserSessions, logoutAllOtherSessions } from '@/services/security/sessions';
import { getTotpStatus } from '@/services/security/totp';
import { getRecoveryEmail } from '@/services/security/email';
import { getRecoveryPhone } from '@/services/security/phone';
import { createMcpToolResult, type McpToolModule } from '../basics/types';

/** Changes the signed-in personal account password after verifying the current credential. */
async function executeChangePassword(args: Record<string, unknown>) {
  if (typeof args.currentPassword !== 'string' || typeof args.newPassword !== 'string') {
    return createMcpToolResult({ success: false, error: 'currentPassword and newPassword are required.' }, true);
  }
  const result = await changePassword({ currentPassword: args.currentPassword, newPassword: args.newPassword });
  return createMcpToolResult(result, !result.success);
}

/** Lists login sessions for the signed-in personal account. */
async function executeListSecuritySessions() {
  return createMcpToolResult({ success: true, sessions: await getUserSessions() });
}

/** Expires every active session except the device session making this request. */
async function executeLogoutOtherSessions() {
  const result = await logoutAllOtherSessions();
  return createMcpToolResult(result, !result.success);
}

/** Returns security settings for the authenticated personal account. */
async function executeGetSecurityStatus() {
  const [totp, recoveryEmail, recoveryPhone, sessions] = await Promise.all([
    getTotpStatus(),
    getRecoveryEmail(),
    getRecoveryPhone(),
    getUserSessions(),
  ]);
  return createMcpToolResult({
    success: true,
    ...(totp ? { twoFactorEnabled: totp.isEnabled } : {}),
    recoveryEmail,
    recoveryPhone,
    ...(sessions ? { activeSessionCount: sessions.length } : {}),
  });
}

export const securityTools: McpToolModule[] = [
  {
    definition: {
      name: 'change_password',
      description: 'Change the signed-in personal account password. Requires the current password.',
      annotations: { destructiveHint: true },
      inputSchema: {
        type: 'object',
        properties: {
          currentPassword: { type: 'string', minLength: 1 },
          newPassword: { type: 'string', minLength: 8 },
        },
        required: ['currentPassword', 'newPassword'],
        additionalProperties: false,
      },
    },
    execute: executeChangePassword,
  },
  {
    definition: {
      name: 'list_security_sessions',
      description: 'List active login sessions for the signed-in personal account.',
      annotations: { readOnlyHint: true },
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    },
    execute: executeListSecuritySessions,
  },
  {
    definition: {
      name: 'get_security_status',
      description: 'Get security status details for the signed-in personal account, including two-factor, recovery methods, and active session count.',
      annotations: { readOnlyHint: true },
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    },
    execute: executeGetSecurityStatus,
  },
  {
    definition: {
      name: 'logout_other_sessions',
      description: 'Sign out this account from every active session except the device making this request.',
      annotations: { destructiveHint: true },
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    },
    execute: executeLogoutOtherSessions,
  },
];
