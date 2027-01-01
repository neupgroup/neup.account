'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CardGroup, CardGroupItem } from '@/components/ui/card-group';

type AccessFieldSelectionProps = {
  fields: string[];
  continueUrl: string;
};

/** Lets the user choose which requested account fields to share with an application. */
export function AccessFieldSelection({ fields, continueUrl }: AccessFieldSelectionProps) {
  const router = useRouter();
  const [selectedFields, setSelectedFields] = useState<string[]>(fields);

  /** Updates a field's consent state. */
  function toggleField(field: string) {
    setSelectedFields((current) => current.includes(field)
      ? current.filter((item) => item !== field)
      : [...current, field]);
  }

  /** Carries the selected fields into the next consent step. */
  function continueToTerms() {
    const next = new URL(continueUrl, window.location.origin);
    next.searchParams.set('authorizedFields', selectedFields.join(','));
    router.push(`${next.pathname}${next.search}${next.hash}`);
  }

  return <CardGroup>
    {fields.map((field) => <CardGroupItem
      key={field}
      title={field}
      description={`Allow access to ${field}.`}
      leading={<input
        aria-label={`Allow access to ${field}`}
        type="checkbox"
        checked={selectedFields.includes(field)}
        onChange={() => toggleField(field)}
        className="h-4 w-4 accent-primary"
      />}
    />)}
    <CardGroupItem
      onClick={continueToTerms}
      title="Continue"
      description="Review the application terms."
    />
  </CardGroup>;
}
