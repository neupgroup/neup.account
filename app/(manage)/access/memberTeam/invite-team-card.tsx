'use client';

import { useCallback, useState, useTransition } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@neup/components/ui/button';
import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { AddUserForm, type NeupIdSuggestionState } from '../add-user-form';
import { Check, Loader2, UserPlus } from '@/components/icons';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { inviteDirectMember } from '@/services/manage/access/access-management';

/** Shows the team invite navigation card or the always-visible NeupID form. */
export function InviteTeamCard({ canInvite, href }: {
  canInvite: boolean;
  href?: string;
}) {
  const [suggestionState, setSuggestionState] = useState<NeupIdSuggestionState>({
    suggestions: [],
    selectedSuggestions: [],
    isPending: false,
    selectSuggestion: () => undefined,
  });
  const [isInviting, startInviting] = useTransition();
  const [inviteMessage, setInviteMessage] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const handleSuggestionStateChange = useCallback((state: NeupIdSuggestionState) => {
    setSuggestionState(state);
  }, []);

  const handleInvite = () => {
    if (suggestionState.selectedSuggestions.length === 0) return;
    setInviteMessage(null);
    startInviting(async () => {
      const selectedProfile = searchParams.get('selectedProfile') ?? searchParams.get('selectedAccount') ?? searchParams.get('workingProfile');
      const workingProfile = searchParams.get('workingProfile');
      const results = await Promise.all(suggestionState.selectedSuggestions.map((suggestion) => inviteDirectMember(suggestion.accountId, selectedProfile, workingProfile)));
      const failed = results.filter((result) => !result.success).length;
      setInviteMessage(failed ? `${results.length - failed} invited, ${failed} failed. ${results.find((result) => !result.success)?.error ?? ''}` : `Invitation${results.length === 1 ? '' : 's'} sent.`);
    });
  };

  if (!canInvite) return null;

  if (href) {
    return (
      <CardGroupItem
        id="invite-team-member"
        href={href}
        title="Invite someone to your team"
        description="Add a member with their NeupID."
        leading={<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><UserPlus className="h-5 w-5" /></span>}
      />
    );
  }

  return (
    <CardGroup>
      <CardGroupItem id="invite-team-member" className="items-start">
        <div className="w-full">
          <p className="mb-3 text-sm text-muted-foreground">Enter their NeupID to find the account and continue with the invitation.</p>
          <AddUserForm showSuggestionCards={false} onSuggestionStateChange={handleSuggestionStateChange} />
        </div>
      </CardGroupItem>
      {suggestionState.selectedSuggestions.map((selectedSuggestion) => (
        <CardGroupItem
          key={selectedSuggestion.neupId}
          title={selectedSuggestion.displayName}
          description={`@${selectedSuggestion.neupId}`}
          leading={<span className="relative block h-10 w-10 shrink-0"><LetterDisplayImage src={selectedSuggestion.image} displayName={selectedSuggestion.displayName} alt={selectedSuggestion.displayName} imageClassName="object-cover" className="h-10 w-10 rounded-full ring-1 ring-border/60" /><span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground"><Check className="h-3 w-3" /></span></span>}
          ariaLabel={`Selected NeupID ${selectedSuggestion.neupId}`}
        />
      ))}
      {(suggestionState.isPending || suggestionState.suggestions.length > 0) && (
        <>
          {suggestionState.isPending ? <CardGroupSkeleton count={2} /> : suggestionState.suggestions.map((suggestion) => (
            <CardGroupItem
              key={suggestion.neupId}
              title={suggestion.displayName}
              description={`@${suggestion.neupId}`}
              leading={<LetterDisplayImage src={suggestion.image} displayName={suggestion.displayName} alt={suggestion.displayName} imageClassName="object-cover" className="h-10 w-10 shrink-0 rounded-full ring-1 ring-border/60" />}
              onClick={() => suggestionState.selectSuggestion(suggestion)}
              ariaLabel={`Use NeupID ${suggestion.neupId}`}
              className="cursor-pointer"
            />
          ))}
        </>
      )}
      {suggestionState.selectedSuggestions.length > 0 && (
        <div className="flex flex-col items-start gap-2 pt-2">
          <Button type="tinted" variant="primary" htmlType="button" className="rounded-full" disabled={isInviting} onClick={handleInvite} preIcon={isInviting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}>
            {suggestionState.selectedSuggestions.length > 1 ? `Invite ${suggestionState.selectedSuggestions.length} members` : `Invite ${suggestionState.selectedSuggestions[0].displayName.split(/\s+/)[0]}`}
          </Button>
          {inviteMessage && <p className="text-sm text-muted-foreground">{inviteMessage}</p>}
        </div>
      )}
    </CardGroup>
  );
}
