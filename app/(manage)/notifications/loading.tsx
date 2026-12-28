import { CardGroupSkeleton } from '@/components/ui/card-group';

/** Shows the notifications page heading while notification cards load. */
export default function NotificationsLoading() {
  return (
    <main className="space-y-6" aria-busy="true" aria-label="Loading notifications">
      <div>
        <h1 className="font-bold tracking-tight text-2xl leading-8">Notifications</h1>
        <p className="text-muted-foreground text-sm leading-6">
          Manage your account notifications and alerts.
        </p>
      </div>
      <CardGroupSkeleton count={4} />
    </main>
  );
}
