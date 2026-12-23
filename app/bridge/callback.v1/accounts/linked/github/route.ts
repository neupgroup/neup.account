import { NextRequest } from 'next/server';
import { handleGithubCallback } from '@/services/bridge/github-callback';

export const dynamic = 'force-dynamic';

/** Processes GitHub callback requests through the callback service. */
export async function GET(request: NextRequest) {
  return handleGithubCallback(request);
}

/** Processes GitHub callback requests through the callback service. */
export async function POST(request: NextRequest) {
  return handleGithubCallback(request);
}
