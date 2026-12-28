
"use client";

import { useEffect, useState, useTransition } from 'react';
import { getUserProfile } from '@/services/user';
import type { StoredAccount } from '@/services/account/session';
import { Skeleton } from '@neup/components/ui/skeleton';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronRight } from '@/components/icons';
import { AccountActions } from '@/app/auth/start/start-page-component';
import { cn } from '@neup/core/utils';
import { deleteSessionData } from '@/inapp/auth/storage';
import { getFallbackDisplayImage } from '@/inapp/display-image';
import { LetterDisplayImage } from '@/components/elements/letterDisplayImage';
import { switchToAccount, switchToBrand, switchToDependent } from '@/services/auth/switch';
import { CardGroupItem } from '@/components/ui/card-group';
import { useToast } from '@neup/core/hooks/useToast';

type CombinedAccount = StoredAccount & {
    displayName?: string;
    displayPhoto?: string;
    isUnknown?: boolean;
    isBrand?: boolean;
    isDependent?: boolean;
    accountType?: string;
};

type AccountListItemProps = {
    account: CombinedAccount;
    isActive?: boolean;
    interactive?: boolean;
    showActions?: boolean;
    showChevron?: boolean;
    switchAccount?: boolean;
};

export function AccountListItem({
    account,
    isActive,
    interactive = true,
    showActions = true,
    showChevron = true,
    switchAccount = false,
}: AccountListItemProps) {
    const initialFallbackPhoto = getFallbackDisplayImage({
        accountType: account.accountType ?? (account.isBrand ? 'brand' : 'individual'),
    });
    const [details, setDetails] = useState<Partial<CombinedAccount>>({
        displayName: account.displayName,
        nid: account.nid,
        displayPhoto: account.displayPhoto || initialFallbackPhoto,
    });
    const [loading, setLoading] = useState(true);
    const [isSwitching, startSwitchTransition] = useTransition();
    const router = useRouter();
    const searchParams = useSearchParams();
    const workingProfileId = searchParams.get('workingProfile');
    const { toast } = useToast();

    /** Runs and reports the access-page account switch action before navigating. */
    async function handleAccessAccountSwitch(targetAccountId: string) {
        const accountName = finalAccount.displayName || 'this account';
        if (!targetAccountId) {
            const response = { success: false, error: 'The account ID is missing.' };
            console.error('[access-account-switch] full response', response);
            toast({ variant: 'destructive', title: `Unable to switch to ${accountName}`, description: response.error });
            return;
        }

        try {
            const response = finalAccount.isBrand
                ? await switchToBrand(targetAccountId)
                : finalAccount.isDependent
                  ? await switchToDependent(targetAccountId)
                  : await switchToAccount(targetAccountId);

            console.info('[access-account-switch] full response', {
                targetAccountId,
                accountType: finalAccount.accountType,
                response,
            });

            if (!response?.success) {
                toast({
                    variant: 'destructive',
                    title: `Unable to switch to ${accountName}`,
                    description: response?.error || 'The switch action did not return success.',
                });
                return;
            }

            router.push(`/home?workingProfile=${encodeURIComponent(targetAccountId)}`);
        } catch (error) {
            const response = {
                success: false,
                error: error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : error,
            };
            console.error('[access-account-switch] full response', { targetAccountId, accountType: finalAccount.accountType, response });
            toast({ variant: 'destructive', title: `Unable to switch to ${accountName}`, description: 'The switch action threw an error. Check the console for its full response.' });
        }
    }

    useEffect(() => {
        let isMounted = true;
        async function fetchAccountDetails() {
            const accountId = account.accountId || account.aid;
            if (!accountId || account.isUnknown) {
                if (isMounted) {
                    setDetails({ isUnknown: true, displayName: 'Unknown Account', nid: 'unknown', displayPhoto: initialFallbackPhoto });
                    setLoading(false);
                }
                return;
            }



            if (account.displayName && account.nid) {
                if (isMounted) setLoading(false);
                return;
            }

            try {
                const profile = await getUserProfile(accountId);
                if (isMounted) {
                    setDetails({
                        displayName: profile?.nameDisplay || `Account ${accountId.substring(0, 6)}`,
                        nid: account.nid || profile?.neupIdPrimary || 'N/A',
                        displayPhoto: profile?.accountPhoto || getFallbackDisplayImage({ accountType: profile?.accountType, gender: profile?.gender }),
                    });
                }
            } catch (e) {
                if (isMounted) {
                    setDetails({ isUnknown: true, displayName: 'Error Loading', nid: 'error', displayPhoto: initialFallbackPhoto });
                }
            } finally {
                if (isMounted) setLoading(false);
            }
        }

        fetchAccountDetails();
        return () => { isMounted = false; };
    }, [account.accountId, account.aid, account.isUnknown, account.nid, account.isBrand, account.displayName, account.displayPhoto]);

    const finalAccount = { ...account, ...details };
    const currentAccountId = finalAccount.aid || finalAccount.accountId || '';
    const isOwnerAccount = Boolean(finalAccount.def === 1);
    const effectiveWorkingProfileId = workingProfileId || (isOwnerAccount ? currentAccountId : null);

    const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!interactive) return;

        // Prevent navigation if the click is on a button inside AccountActions
        if ((e.target as HTMLElement).closest('[data-action-button]')) {
            return;
        }

        startSwitchTransition(async () => {
            const targetAccountId = currentAccountId;
            if (!targetAccountId) return;

            if (switchAccount) {
                const result = finalAccount.isBrand
                    ? await switchToBrand(targetAccountId)
                    : finalAccount.isDependent
                      ? await switchToDependent(targetAccountId)
                      : await switchToAccount(targetAccountId);
                if (result.success) {
                    const params = new URLSearchParams(searchParams.toString());
                    params.set('workingProfile', targetAccountId);
                    const query = params.toString();
                    router.push(query ? `/home?${query}` : '/home');
                }
                return;
            }

            const currentWorkingProfileId = effectiveWorkingProfileId;
            if (currentWorkingProfileId === targetAccountId) {
                return;
            }

            if (isOwnerAccount) {
                deleteSessionData();
                router.push('/home');
                return;
            }

            const params = new URLSearchParams(searchParams.toString());
            params.set('workingProfile', targetAccountId);

            const query = params.toString();
            router.push(query ? `/home?${query}` : '/home');
        });
    };

    if (loading) {
        if (switchAccount) {
            return (
                <CardGroupItem className="min-h-[76px] !cursor-default" ariaLabel="Loading account">
                    <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
                    <span className="min-w-0 flex-1 space-y-2">
                        <Skeleton className="h-5 w-36" />
                        <Skeleton className="h-4 w-24" />
                    </span>
                    <Skeleton className="h-5 w-5 shrink-0" />
                </CardGroupItem>
            );
        }
        return (
            <div className={cn(
                "flex w-full items-center justify-between",
                switchAccount ? "min-h-20 px-4 py-3" : "p-4 border rounded-lg",
            )}>
                <div className="flex min-w-0 items-center gap-3">
                    <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
                    <div className="space-y-2">
                        <Skeleton className="h-5 w-36" />
                        <Skeleton className="h-4 w-24" />
                    </div>
                </div>
                <Skeleton className="h-9 w-9 rounded-full" />
            </div>
        );
    }

    const isSelected =
        Boolean(currentAccountId && effectiveWorkingProfileId === currentAccountId) ||
        Boolean(isActive);

    if (switchAccount) {
        const targetHref = `/home?workingProfile=${encodeURIComponent(currentAccountId)}`;
        return (
            <CardGroupItem
                href={targetHref}
                onClick={() => {
                    if (!interactive || isSwitching) return;
                    startSwitchTransition(() => handleAccessAccountSwitch(currentAccountId));
                }}
                ariaLabel={`Switch to ${finalAccount.displayName}`}
                className="min-h-[76px]"
            >
                <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                    <LetterDisplayImage src={finalAccount.displayPhoto?.includes('/_plain_') ? null : finalAccount.displayPhoto} displayName={finalAccount.displayName} alt={finalAccount.displayName || 'Account'} className="h-11 w-11 shrink-0 rounded-full sm:h-12 sm:w-12" fontSize="1rem" />
                    <div className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-base leading-6 sm:text-lg sm:leading-7">{finalAccount.displayName}</span>
                        <span className="block truncate text-sm text-muted-foreground">@{finalAccount.nid}</span>
                    </div>
                </div>
                {isSwitching && <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground" aria-hidden="true"><span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" /></span>}
            </CardGroupItem>
        );
    }

    return (
        <div
            onClick={interactive ? handleClick : undefined}
            className={cn(
                "group w-full flex items-center justify-between gap-4 text-left transition-colors",
                switchAccount
                    ? "min-h-20 px-4 py-3 hover:bg-accent/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    : "p-4 border rounded-lg",
                interactive && !isSwitching && "cursor-pointer",
                (!interactive || isSwitching) && "cursor-default",
                isSelected && !switchAccount
                    ? "bg-accent/10 border-accent hover:bg-accent/20"
                    : interactive && "hover:bg-muted/50"
            )}
            role={interactive ? "button" : undefined}
            tabIndex={interactive && !isSwitching ? 0 : undefined}
            aria-disabled={!interactive || isSwitching}
            aria-busy={isSwitching}
            aria-label={switchAccount ? `Switch to ${finalAccount.displayName}` : undefined}
            onKeyDown={(e) => {
                if (!interactive || isSwitching) return;
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleClick(e as any);
                }
            }}
        >
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                <LetterDisplayImage
                    src={finalAccount.displayPhoto?.includes('/_plain_') ? null : finalAccount.displayPhoto}
                    displayName={finalAccount.displayName}
                    alt={finalAccount.displayName || 'Account'}
                    className="h-11 w-11 shrink-0 rounded-full sm:h-12 sm:w-12"
                    fontSize="1rem"
                />
                <div className="min-w-0">
                    <h3 className={cn("truncate font-semibold text-base leading-6 sm:text-lg sm:leading-7", isSelected && "text-accent")}>
                        {finalAccount.displayName}
                        {isOwnerAccount && (
                            <span className="ml-1 text-xs font-medium text-muted-foreground">
                                (you)
                            </span>
                        )}
                    </h3>
                    <div className="flex min-w-0 items-center gap-2">
                        <p className="truncate text-sm text-muted-foreground">
                            @{finalAccount.nid}
                        </p>
                        {showActions && !switchAccount && <AccountActions account={finalAccount} />}
                    </div>
                </div>
            </div>
            {showChevron && (
                <span className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors",
                    switchAccount && "group-hover:bg-accent/10",
                    isSelected ? "text-accent" : "text-muted-foreground",
                )}>
                    {isSwitching ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <ChevronRight className="h-5 w-5" />}
                </span>
            )}
        </div>
    );
}
