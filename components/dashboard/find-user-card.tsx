'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@neup/components/ui/button';
import { Input } from '@neup/components/ui/input';
import { Search } from '@/components/icons';
import { TitleSet } from '@neup/components/elements/titleset';
import NProgress from 'nprogress';
import { redirectInApp } from '@neup/core/helpers/link/navigation';

export function FindUserCard() {
    const [searchQuery, setSearchQuery] = useState('');
    const router = useRouter();

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        const searchTerm = searchQuery.trim();
        if (searchTerm) {
            NProgress.start();
            redirectInApp(router, `/manage?q=${encodeURIComponent(searchTerm)}`);
        }
    };

    return (
        <div className="grid gap-4">
            <TitleSet level={1}
                title="Find User"
                subtitle="Search for a user by name, ID, or type to view their details and manage their account." titleClassName="text-2xl leading-8" subtitleClassName="text-sm leading-6"
            />
            <form onSubmit={handleSearch} className="w-full max-w-none">
                <div className="relative w-full">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search for an account..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full max-w-none pl-10 pr-12"
                    />
                    <Button
                        htmlType="submit"
                        type="ghost" variant="tertiary"
                        size="icon"
                        className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                     preIcon={<Search className="h-4 w-4" />}>

                    </Button>
                </div>
            </form>
        </div>
    );
}
