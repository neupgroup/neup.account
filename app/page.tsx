import { redirect } from 'next/navigation';
import { getSessionCookies } from '@/services/auth/session-cookies';
import { getActiveSession } from '@/services/account/verify';

/** Validates the current session and sends the root request to the home page. */
export default async function RootPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
  const { allAccounts } = await getSessionCookies();
  const expectedGuest = Boolean(allAccounts[0]?.guest);
  const session = await getActiveSession({ expectedGuest });
  if (!session) redirect('/auth/start');

  const { workingProfile } = await searchParams;
  redirect(workingProfile ? `/home?workingProfile=${encodeURIComponent(workingProfile)}` : '/home');
}
