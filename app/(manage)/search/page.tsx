
import { Suspense } from 'react';
import { searchAll } from '@/services/search';
import { BackButton } from '@neup/components/elements/backButton';
import { Skeleton } from '@neup/components/ui/skeleton';
import { CardGroupSkeleton } from '@/components/ui/card-group';
import { SearchResultsFill } from '@/components/search/search-results-fill';
import { SearchPageBar } from '@/components/search/search-page-bar';

async function SearchResults({ query, workingProfile }: { query: string; workingProfile?: string }) {
    const results = await searchAll(query);

    return (
        <div className="search-page-enter grid gap-6">
            <div>
                 <h1 className="font-bold tracking-tight text-2xl leading-8">Search Results</h1>
                 <p className="text-muted-foreground text-sm leading-6">
                    Found {results.length} results for <span className="font-semibold text-foreground">&quot;{query}&quot;</span>
                </p>
            </div>
           
            <SearchResultsFill key={query} results={results} workingProfile={workingProfile} />
        </div>
    );
}

function SearchSkeleton() {
    return (
        <div className="grid gap-6">
            <div>
                <Skeleton className="search-skeleton-enter h-9 w-1/2" />
                <Skeleton className="search-skeleton-enter mt-2 h-6 w-1/3" style={{ animationDelay: '70ms' }} />
            </div>
            <CardGroupSkeleton count={4} staggered staggerDelay={140} />
        </div>
    );
}


export default async function SearchPage(props: { searchParams?: Promise<{ q?: string; workingProfile?: string }> }) {
    const searchParams = await props.searchParams;
    const query = searchParams?.q || '';
    const workingProfile = searchParams?.workingProfile;

    return (
        <div className="grid gap-6">
            <SearchPageBar initialQuery={query} workingProfile={workingProfile} />
            <BackButton backsTo={workingProfile ? `/home?workingProfile=${encodeURIComponent(workingProfile)}` : '/manage/home'} />
            <Suspense fallback={<SearchSkeleton />}>
                <SearchResults query={query} workingProfile={workingProfile} />
            </Suspense>
        </div>
    );
}
