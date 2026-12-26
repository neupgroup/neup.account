import { getUserProfile } from '@/services/user';
import { getPersonalAccountId } from '@/services/account/verify';
import { VerifiedBadge } from '../verified-badge';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { DashboardSearchInput } from './dashboard-search-input';

/** Chooses a greeting for the current server request time. */
function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** Returns the best display name available for a profile. */
function getProfileName(profile: Awaited<ReturnType<typeof getUserProfile>>) {
  if (!profile) return 'User';
  return profile.nameDisplay || [profile.nameFirst, profile.nameLast].filter(Boolean).join(' ') || 'User';
}

/** Returns only the signed-in user's first name for the working-profile greeting. */
function getFirstName(profile: Awaited<ReturnType<typeof getUserProfile>>) {
  if (!profile) return 'User';
  return profile.nameFirst || profile.nameDisplay?.trim().split(/\s+/)[0] || 'User';
}

/** Renders homepage profile details and the profile image on the server. */
export async function DashboardHeader({ accountId, workingProfile }: { accountId: string; workingProfile?: string }) {
  const signedInAccountId = await getPersonalAccountId();
  const [profile, signedInProfile] = await Promise.all([
    getUserProfile(accountId),
    signedInAccountId && signedInAccountId !== accountId ? getUserProfile(signedInAccountId) : Promise.resolve(null),
  ]);
  if (!profile) return null;

  const greetingName = getProfileName(profile);
  const signedInName = getFirstName(signedInProfile);
  const isWorkingAsAnotherAccount = Boolean(workingProfile && signedInAccountId && workingProfile !== signedInAccountId);
  const photoUrl = profile.accountPhoto?.includes('/_plain_') ? null : profile.accountPhoto;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <LetterDisplayImage
          src={photoUrl}
          displayName={greetingName}
          alt={greetingName}
          className="h-16 w-16 rounded-lg"
          fontSize="1.5rem"
        />
        <div>
          {isWorkingAsAnotherAccount ? (
            <>
              <p className="text-muted-foreground">Hello {signedInName}, You&apos;re at</p>
              <div className="flex items-center gap-2">
                <h1 className="font-bold tracking-tight text-3xl leading-9">{greetingName}</h1>
                <VerifiedBadge accountId={accountId} className="h-6 w-6" />
              </div>
            </>
          ) : (
            <>
              <p className="text-muted-foreground">{getGreeting()}</p>
              <div className="flex items-center gap-2">
                <h1 className="font-bold tracking-tight text-2xl leading-8">{greetingName}!</h1>
                <VerifiedBadge accountId={accountId} className="h-6 w-6" />
              </div>
            </>
          )}
        </div>
      </div>
      <DashboardSearchInput />
    </div>
  );
}
