import guestAccountConfig from '@base/custom/account.guest.json';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

/** Parse the configured guest retention as a positive number of days. */
export function getGuestDeleteAfterMilliseconds(): number {
    const days = guestAccountConfig.delete_after;
    if (!Number.isSafeInteger(days) || days <= 0) {
        throw new Error('Invalid @base/custom/account.guest.json delete_after value. Use a positive integer number of days.');
    }

    return days * MILLISECONDS_PER_DAY;
}

/** Return the oldest creation time eligible for expired guest cleanup. */
export function getGuestDeletionCutoff(now = new Date()): Date {
    return new Date(now.getTime() - getGuestDeleteAfterMilliseconds());
}
