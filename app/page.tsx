import { redirect } from "next/navigation";
import { requireValidSession } from "@/services/account/guard";

/** Keeps a delegated working profile when redirecting the root route to home. */
export default async function RootPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
  await requireValidSession({ redirectTo: "/auth/start" });
  const { workingProfile } = await searchParams;
  redirect(workingProfile ? `/home?workingProfile=${encodeURIComponent(workingProfile)}` : "/home");
}
