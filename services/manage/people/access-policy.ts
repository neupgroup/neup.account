"use server";

import {
  getActiveAccountId,
  getPersonalAccountId,
} from "@/services/account/verify";
import { getAccountType } from "@/services/user";

/** Confirms the signed-in user is acting on their own individual account. */
export async function isSelfIndividualAccount(): Promise<boolean> {
  const [activeAccountId, personalAccountId] = await Promise.all([
    getActiveAccountId(),
    getPersonalAccountId(),
  ]);
  if (!activeAccountId || activeAccountId !== personalAccountId) return false;
  return (await getAccountType(activeAccountId)) === "individual";
}

/** Confirms the signed-in user is acting on their own individual or dependent account. */
export async function isSelfIndividualOrDependentAccount(): Promise<boolean> {
  const [activeAccountId, personalAccountId] = await Promise.all([
    getActiveAccountId(),
    getPersonalAccountId(),
  ]);
  if (!activeAccountId || activeAccountId !== personalAccountId) return false;
  const accountType = await getAccountType(activeAccountId);
  return accountType === "individual" || accountType === "dependent";
}

/** Family features are available only while acting as an individual or dependent account. */
export async function isActiveFamilyAccount(): Promise<boolean> {
  const activeAccountId = await getActiveAccountId();
  if (!activeAccountId) return false;
  const accountType = await getAccountType(activeAccountId);
  return accountType === "individual" || accountType === "dependent";
}
