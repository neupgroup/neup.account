"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useDebounce } from "use-debounce";
import { Button } from "@neup/components/ui/button";
import { Input } from "@neup/components/ui/input";
import { CardGroup, CardGroupItem, CardGroupSkeleton } from '@/components/ui/card-group';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { Loader2, UserPlus } from "@/components/icons";
import { resolveNeupId, suggestDirectMemberNeupIds, type DirectMemberNeupIdSuggestion } from '@/services/manage/access/access-management';
import { redirectInApp } from "@neup/core/helpers/link/navigation";

export type NeupIdSuggestionState = {
  suggestions: DirectMemberNeupIdSuggestion[];
  selectedSuggestions: DirectMemberNeupIdSuggestion[];
  isPending: boolean;
  selectSuggestion: (suggestion: DirectMemberNeupIdSuggestion) => void;
};

/**
 * ::neup.documentation::add-user-form
 * ::title Add User Form
 *
 * Resolves a NeupID and redirects into the direct-account access assignment flow.
 *
 * ::public
 *
 * The redirect keeps `selectedProfile` or legacy `selectedAccount` plus `workingProfile` when present, so the assign page resolves the same selected account context as the team page.
 *
 * ::public end
 *
 * ::end
 */
export function AddUserForm({
  showSuggestionCards = true,
  onSuggestionStateChange,
}: {
  showSuggestionCards?: boolean;
  onSuggestionStateChange?: (state: NeupIdSuggestionState) => void;
}) {
  const [neupIdInput, setNeupIdInput] = useState("");
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<DirectMemberNeupIdSuggestion[]>([]);
  const [selectedSuggestions, setSelectedSuggestions] = useState<DirectMemberNeupIdSuggestion[]>([]);
  const [suggestionsPending, setSuggestionsPending] = useState(false);
  const [dismissedSuggestionQuery, setDismissedSuggestionQuery] = useState("");
  const [isPending, startTransition] = useTransition();
  const [debouncedNeupId] = useDebounce(neupIdInput, 500);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const query = debouncedNeupId.trim();
    if (query.length < 3 || query === dismissedSuggestionQuery) {
      setSuggestions([]);
      setSuggestionsPending(false);
      return;
    }

    let isCurrent = true;
    setSuggestionsPending(true);
    void suggestDirectMemberNeupIds(query).then((result) => {
      if (isCurrent) setSuggestions(result);
    }).catch(() => {
      if (isCurrent) setSuggestions([]);
    }).finally(() => {
      if (isCurrent) setSuggestionsPending(false);
    });

    return () => {
      isCurrent = false;
    };
  }, [debouncedNeupId, dismissedSuggestionQuery]);

  const handleLookup = () => {
    if (!neupIdInput.trim()) return;
    setLookupError(null);
    startTransition(async () => {
      const result = await resolveNeupId(neupIdInput);
      if (result.success) {
        const params = new URLSearchParams({
          account: result.account.accountId,
        });
        const selectedProfile = searchParams.get("selectedProfile") ?? searchParams.get("selectedAccount");
        const workingProfile = searchParams.get("workingProfile");
        if (selectedProfile) params.set("selectedProfile", selectedProfile);
        if (workingProfile) params.set("workingProfile", workingProfile);
        redirectInApp(router, `/access/assignment?${params.toString()}`);
      } else {
        setLookupError(result.error);
        inputRef.current?.focus();
      }
    });
  };

  const handleSuggestionSelect = useCallback((suggestion: DirectMemberNeupIdSuggestion) => {
    setSelectedSuggestions((current) => current.some((item) => item.neupId === suggestion.neupId) ? current : [...current, suggestion]);
    setNeupIdInput("");
    setDismissedSuggestionQuery("");
    setSuggestions([]);
    setLookupError(null);
  }, []);

  const isCurrentSuggestionQuery = neupIdInput.trim() === debouncedNeupId.trim();

  useEffect(() => {
    onSuggestionStateChange?.({
      suggestions: isCurrentSuggestionQuery ? suggestions : [],
      selectedSuggestions,
      isPending: isCurrentSuggestionQuery && suggestionsPending,
      selectSuggestion: handleSuggestionSelect,
    });
  }, [handleSuggestionSelect, isCurrentSuggestionQuery, onSuggestionStateChange, selectedSuggestions, suggestions, suggestionsPending]);

  return (
    <div className="grid gap-1.5">
      <div className="relative">
        <Input
          ref={inputRef}
          value={neupIdInput}
          onChange={(e) => {
            const nextValue = e.target.value.toLowerCase();
            setNeupIdInput(nextValue);
            setDismissedSuggestionQuery("");
            setSuggestions([]);
            if (lookupError) setLookupError(null);
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleLookup())}
          placeholder="Enter NeupID"
          className={`pr-10 ${lookupError ? "border-destructive focus-visible:ring-destructive" : ""}`}
          disabled={isPending}
          aria-invalid={!!lookupError}
        />
        <Button
          htmlType="button"
          size="icon"
          type="ghost" variant="tertiary"
          onClick={handleLookup}
          disabled={isPending || !neupIdInput.trim()}
          className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 text-muted-foreground hover:bg-accent"
         preIcon={isPending ? (<Loader2 className="h-4 w-4 animate-spin" />) : (<UserPlus className="h-4 w-4" />)}>

          <span className="sr-only">Look up</span>
        </Button>
      </div>
      {showSuggestionCards && selectedSuggestions.map((selectedSuggestion) => (
        <CardGroupItem key={selectedSuggestion.neupId} title={selectedSuggestion.displayName} description={`@${selectedSuggestion.neupId}`} leading={<LetterDisplayImage src={selectedSuggestion.image} displayName={selectedSuggestion.displayName} alt={selectedSuggestion.displayName} imageClassName="object-cover" className="h-10 w-10 shrink-0 rounded-full ring-1 ring-border/60" />} ariaLabel={`Selected NeupID ${selectedSuggestion.neupId}`} />
      ))}
      {showSuggestionCards && isCurrentSuggestionQuery && suggestionsPending && (
        <CardGroupSkeleton count={2} className="mt-1" />
      )}
      {showSuggestionCards && isCurrentSuggestionQuery && suggestions.length > 0 && !suggestionsPending && (
        <CardGroup className="mt-1">
          {suggestions.map((suggestion) => (
            <CardGroupItem
              key={suggestion.neupId}
              title={suggestion.displayName}
              description={`@${suggestion.neupId}`}
              leading={<LetterDisplayImage src={suggestion.image} displayName={suggestion.displayName} alt={suggestion.displayName} imageClassName="object-cover" className="h-10 w-10 shrink-0 rounded-full ring-1 ring-border/60" />}
              onClick={() => handleSuggestionSelect(suggestion)}
              ariaLabel={`Use NeupID ${suggestion.neupId}`}
              className="cursor-pointer"
            />
          ))}
        </CardGroup>
      )}
      {lookupError && (
        <p className="text-xs text-destructive px-0.5">{lookupError}</p>
      )}
    </div>
  );
}
