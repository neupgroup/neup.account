import { forbidden } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@neup/components/ui/card';
import { BackButton } from '@neup/components/elements/backButton';
import { ApplicationCreateForm } from '@/app/(manage)/application/_components/application-create-form';
import { canCurrentAccountCreateApplication } from '@/services/applications/manage';

export default async function AddApplicationPage({ searchParams }: { searchParams: Promise<{ workingProfile?: string }> }) {
  const { workingProfile } = await searchParams;
  const canCreateApplication = await canCurrentAccountCreateApplication();
  if (!canCreateApplication) {
    forbidden();
  }

  return (
    <div className="grid gap-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-bold tracking-tight text-2xl leading-8">Add Application</h1>
          <p className="text-muted-foreground text-sm leading-6">Create a new application.</p>
        </div>
        <BackButton backsTo={workingProfile ? `/application?workingProfile=${encodeURIComponent(workingProfile)}` : '/application'} />
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle className="text-lg leading-7">Name your application</CardTitle>
          <CardDescription className="text-sm leading-6">Choose the fixed app ID prefix, then confirm the generated or custom second part before creating.</CardDescription>
        </CardHeader>
        <CardContent>
          <ApplicationCreateForm />
        </CardContent>
      </Card>
    </div>
  );
}
