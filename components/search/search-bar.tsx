'use client';

import { Input } from '@neup/components/ui/input';
import { Button } from '@neup/components/ui/button';
import { Search } from 'lucide-react';

type SearchBarProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
};

// Render the shared global search field and its explicit submit action.
export function SearchBar({ value, onChange, onSubmit }: SearchBarProps) {
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-none">
      <div className="relative w-full">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search settings, people, apps, invoices..."
          className="w-full max-w-none pl-10 pr-24"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <Button
          htmlType="submit"
          type="solid"
          variant="primary"
          size="sm"
          className="absolute right-1 top-1/2 h-8 -translate-y-1/2"
        >
          Search
        </Button>
      </div>
    </form>
  );
}
