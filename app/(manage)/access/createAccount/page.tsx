import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { permission } from '@neup/logica/permission';
import CreateBrandPageClient from './brand-page-client';
import CreateDependentPageClient from './dependent-page-client';
import CreateSubbrandPageClient from './subbrand-page-client';
import { formMetadata } from '@neup/core/metadata';
import { resolveAccessProfileContext } from '@/services/account/access-profile-context';
import { getUserProfile } from '@/services/user';
import { getPersonalAccountId } from '@/services/account/verify';

const pagePermissions = [
    permission('linked_accounts.brand.manage', 'for_brand', 'page'),
];

type PageProps = {
    searchParams: Promise<{ type?: string; selectedProfile?: string; mode?: string; workingProfile?: string; portfolio?: string }>;
};

function buildAccessHref(
    pathname: string,
    context: { selectedProfile?: string; mode?: string; workingProfile?: string; portfolio?: string },
) {
    const [basePathname, query = ''] = pathname.split('?', 2);
    const params = new URLSearchParams(query);

    if (context.selectedProfile) params.set('selectedProfile', context.selectedProfile);
    if (context.mode) params.set('mode', context.mode);
    if (context.workingProfile) params.set('workingProfile', context.workingProfile);
    if (context.portfolio) params.set('portfolio', context.portfolio);

    const nextQuery = params.toString();
    return nextQuery ? `${basePathname}?${nextQuery}` : basePathname;
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const { type } = await searchParams;

    if (type === 'brand' || type === 'dependent' || type === 'subbrand' || type === 'branch') {
        return formMetadata({ title: 'Create Account' });
    }

    return formMetadata({ title: 'Access & Control' });
}

export default async function CreateAccountPage({ searchParams }: PageProps) {
    const { type, selectedProfile, mode, workingProfile, portfolio } = await searchParams;
    if (portfolio && type !== 'brand') notFound();
    let managerAccountId: string;
    if (type === 'brand' || type === 'dependent') {
        const personalAccountId = await getPersonalAccountId();
        if (
            !personalAccountId ||
            (selectedProfile && selectedProfile !== personalAccountId) ||
            (workingProfile && workingProfile !== personalAccountId)
        ) {
            notFound();
        }
        const personalProfile = await getUserProfile(personalAccountId);
        if (personalProfile?.accountType !== 'individual') notFound();
        managerAccountId = personalAccountId;
    } else if (type === 'subbrand' || type === 'branch') {
        const accessContext = await resolveAccessProfileContext({
            selectedProfile,
            workingProfile,
            requiredPermissions: ['linked_accounts.brand.manage'],
        });
        if (!accessContext) notFound();
        managerAccountId = accessContext.selectedProfile;
    } else {
        notFound();
    }

    const hrefContext = {
        selectedProfile: managerAccountId,
        mode,
        workingProfile,
        portfolio,
    };
    const backHref = buildAccessHref('/access', hrefContext);

    if (type === 'brand') {
        return (
            <CreateBrandPageClient
                managerAccountId={managerAccountId}
                backHref={backHref}
                portfolioId={portfolio}
            />
        );
    }

    if (type === 'dependent') {
        return (
            <CreateDependentPageClient
                managerAccountId={managerAccountId}
                backHref={backHref}
            />
        );
    }

    if (type === 'subbrand' || type === 'branch') {
        const managerProfile = await getUserProfile(managerAccountId);
        if (managerProfile?.accountType !== 'brand' && managerProfile?.accountType !== 'subbrand') {
            notFound();
        }

        return (
            <CreateSubbrandPageClient
                managerAccountId={managerAccountId}
                backHref={backHref}
            />
        );
    }

    notFound();
}
