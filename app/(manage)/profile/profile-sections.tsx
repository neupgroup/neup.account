'use client';

import { useEffect } from 'react';
import { CardGroup } from '@/components/ui/card-group';
import DisplayInfoPage from './display/display-profile-card';
import DemographicsPage from './demographics/demographics-profile-card';
import LegalProfileCard from './legal/legal-profile-card';
import NeupidProfileCard from './neupid/neupid-profile-card';
import ContactPage from './contact/contact-profile-card';
import KycPage from './documents/kyc-profile-card';

/** Expands and scrolls to a profile card when it becomes available in the DOM. */
function openProfileSectionFromHash() {
    const sectionId = window.location.hash.slice(1);
    if (!sectionId) return () => {};

    let cancelled = false;
    let observer: MutationObserver | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const tryOpenSection = () => {
        if (cancelled) return;
        const section = document.getElementById(decodeURIComponent(sectionId));
        if (!section) return;
        observer?.disconnect();
        if (timeout) clearTimeout(timeout);
        section.querySelector('button')?.click();
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    window.requestAnimationFrame(tryOpenSection);
    observer = new MutationObserver(tryOpenSection);
    observer.observe(document.body, { childList: true, subtree: true });
    timeout = setTimeout(() => observer?.disconnect(), 10_000);

    return () => {
        cancelled = true;
        observer?.disconnect();
        if (timeout) clearTimeout(timeout);
    };
}

/** Renders the profile sections as one exclusive expandable card group. */
export default function ProfileSections({ accountId, accountType }: { accountId: string; accountType: string }) {
    useEffect(() => {
        let cancelOpeningSection = openProfileSectionFromHash();
        const handleHashChange = () => {
            cancelOpeningSection();
            cancelOpeningSection = openProfileSectionFromHash();
        };
        window.addEventListener('hashchange', handleHashChange);
        return () => {
            cancelOpeningSection();
            window.removeEventListener('hashchange', handleHashChange);
        };
    }, []);

    return (
        <section aria-label="Profile details" className="scroll-mt-6">
            <CardGroup key={accountId} gap={4} exclusiveExpansion>
                <DisplayInfoPage inline section="image" />
                <DisplayInfoPage inline section="name" />
                <LegalProfileCard />
                <NeupidProfileCard />
                <ContactPage inline />
                <KycPage inline />
                {accountType !== 'brand' && <DemographicsPage inline />}
            </CardGroup>
        </section>
    );
}
