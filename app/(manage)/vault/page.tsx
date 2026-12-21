import type { Metadata } from 'next';
import { TitleSet } from '@neup/components/elements/titleset';
import { formMetadata } from '@neup/core/metadata';

export const metadata: Metadata = formMetadata({ title: 'Vault' });

// Render the account Vault landing page.
export default function VaultPage() {
    return (
        <div className="grid gap-8">
            <TitleSet
                level={1}
                title="Vault"
                subtitle="Your secure space for account assets and information."
                titleClassName="text-2xl leading-8"
                subtitleClassName="text-sm leading-6"
            />
        </div>
    );
}
