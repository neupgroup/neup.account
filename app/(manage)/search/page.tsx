
import { Suspense } from 'react';
import { searchAll } from '@/services/search';
import { Card, CardContent } from '@neup/components/ui/card';
import { BackButton } from '@neup/components/elements/backButton';
import { Skeleton } from '@neup/components/ui/skeleton';
import { CardGroupSkeleton } from '@/components/ui/card-group';
import { SearchResultCards } from '@/components/search/search-result-cards';

async function SearchResults({ query }: { query: string }) {
    const results = await searchAll(query);

    return (
        <div className="grid gap-6">
            <div>
                 <h1 className="font-bold tracking-tight text-2xl leading-8">Search Results</h1>
                 <p className="text-muted-foreground text-sm leading-6">
                    Found {results.length} results for <span className="font-semibold text-foreground">&quot;{query}&quot;</span>
                </p>
            </div>
           
            {results.length > 0 ? (
                <SearchResultCards results={results} />
            ) : (
                <Card>
                    <CardContent className="p-8 text-center text-muted-foreground">
                        <p>No results found for your query.</p>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}

function SearchSkeleton() {
    return (
        <div className="grid gap-6">
            <div>
                <Skeleton className="h-9 w-1/2" />
                <Skeleton className="h-6 w-1/3 mt-2" />
            </div>
            <CardGroupSkeleton count={3} />
        </div>
    );
}


export default async function SearchPage(props: { searchParams?: Promise<{ q?: string }> }) {
    const searchParams = await props.searchParams;
    const query = searchParams?.q || '';

    return (
        <div className="grid gap-6">
            <BackButton backsTo="/manage/home" />
            <Suspense fallback={<SearchSkeleton />}>
                <SearchResults query={query} />
            </Suspense>
        </div>
    );
}
