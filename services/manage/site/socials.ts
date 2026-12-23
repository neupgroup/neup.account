'use server';

import { permission } from '@neup/logica/permission';
import {z} from 'zod';
import {revalidatePath} from 'next/cache';
import {logError} from '@neup/logica/logger/files';
import { getCurrentAccountPermission } from '@/services/user';
import { getWorkingProfile } from '@/services/account/access-profile-context';
import { hasAnyPermission } from '@/inapp/permissions/profile-permissions';
import crypto from 'crypto';
import { SYSTEM_CONFIG_KEYS, readSystemConfigData, writeSystemConfigData } from '@/services/manage/site/system-config';

const servicePermissions = [
    permission('site.socials.read', 'for_individual', 'service'),
    permission('site.socials.update', 'for_individual', 'service'),
];

/** Checks social-link access against the authenticated working profile. */
async function hasWorkingProfilePermission(workingProfile: string | undefined, requiredPermission: string): Promise<boolean> {
    const accountId = await getWorkingProfile(workingProfile);
    if (!accountId) return false;
    return hasAnyPermission(await getCurrentAccountPermission(accountId), [requiredPermission]);
}

/**
 * ::neup.documentation::manage-site-socials-module
 * ::title Site Social Links Service
 *
 * Reads and manages the configured social media links shown by the site.
 *
 * ::public
 *
 * Use this service to list, add, toggle, and remove social links stored in system config.
 *
 * ::public end
 *
 * ::private
 *
 * Root-managed access must carry `site.socials.read` or `site.socials.update`; update implies write access for add, toggle, and delete flows.
 *
 * ::private end
 *
 * ::end
 */

export type SocialLink = {
    id: string;
    type: 'instagram' | 'linkedin' | 'twitter' | 'facebook' | 'whatsapp' | 'other';
    url: string;
    isVisible: boolean;
};

const formSchema = z.object({
    type: z.enum(['instagram', 'linkedin', 'twitter', 'facebook', 'whatsapp', 'other']),
    url: z.string().url("Please enter a valid URL."),
});

export async function getSocialLinks(workingProfile?: string): Promise<SocialLink[]> {
    /**
     * ::neup.documentation::manage-site-socials-get-links
     * ::function getSocialLinks()
     *
     * Returns the configured social media links.
     *
     * ::public
     *
     * Each link includes its platform type, URL, visibility flag, and generated ID.
     *
     * ::public end
     *
     * ::private
     *
     * Readers can qualify through the dedicated social-link read permission, and root-managed updaters can read so the same role can edit the list.
     *
     * ::private end
     *
     * ::end
     */
    const canView =
        (await hasWorkingProfilePermission(workingProfile, 'site.socials.read')) ||
        (await hasWorkingProfilePermission(workingProfile, 'site.socials.update'));
    if (!canView) return [];

    try {
        const data = await readSystemConfigData<{ links?: SocialLink[] }>(
            SYSTEM_CONFIG_KEYS.socials,
            {},
        );

        return data.links || [];
    } catch (error) {
        await logError('database', error, 'getSocialLinks');
        return [];
    }
}


export async function addSocialLink(formData: FormData, workingProfile?: string): Promise<{
    success: boolean;
    error?: string;
    newLink?: SocialLink
}> {
    /**
     * ::neup.documentation::manage-site-socials-add-link
     * ::function addSocialLink(formData)
     *
     * Adds a new social media link to the stored site configuration.
     *
     * ::public
     *
     * The form accepts a platform type and a valid URL and creates the new link as visible by default.
     *
     * ::public end
     *
     * ::private
     *
     * The link ID is generated server-side and the relevant config routes are revalidated after a successful write.
     *
     * ::private end
     *
     * ::end
     */
    const canAdd = await hasWorkingProfilePermission(workingProfile, 'site.socials.update');
    if (!canAdd) return {success: false, error: 'Permission denied.'};
    
    const rawData = Object.fromEntries(formData.entries());
    const validation = formSchema.safeParse(rawData);
    
    if (!validation.success) {
        return {
            success: false,
            error: validation.error.flatten().fieldErrors.url?.[0] || validation.error.flatten().fieldErrors.type?.[0]
        };
    }
    
    const {type, url} = validation.data;
    
    try {
        const newLink: SocialLink = {
            id: crypto.randomUUID(),
            type,
            url,
            isVisible: true
        };

        const currentData = await readSystemConfigData<{ links?: SocialLink[] }>(
            SYSTEM_CONFIG_KEYS.socials,
            {},
        );
        const currentLinks = currentData.links || [];
        const success = await writeSystemConfigData(SYSTEM_CONFIG_KEYS.socials, {
            ...currentData,
            links: [...currentLinks, newLink],
        });
        if (!success) {
            return {success: false, error: 'Failed to add new link.'};
        }

        revalidatePath('/manage/site/socials');
        revalidatePath('/config/socials');
        revalidatePath('/site/config/socials');
        return {success: true, newLink};
    } catch (error: any) {
        await logError('database', error, 'addSocialLink');
        return {success: false, error: 'Failed to add new link.'};
    }
}


export async function toggleSocialLinkVisibility(id: string, isVisible: boolean, workingProfile?: string): Promise<{
    success: boolean;
    error?: string
}> {
    /**
     * ::neup.documentation::manage-site-socials-toggle-visibility
     * ::function toggleSocialLinkVisibility(id, isVisible)
     *
     * Toggles whether a stored social link is visible.
     *
     * ::public
     *
     * Call this when a manage UI needs to show or hide an existing social link without deleting it.
     *
     * ::public end
     *
     * ::private
     *
     * The implementation flips the current stored visibility value for the matching link ID and then revalidates dependent routes.
     *
     * ::private end
     *
     * ::end
     */
    const canEdit = await hasWorkingProfilePermission(workingProfile, 'site.socials.update');
    if (!canEdit) return {success: false, error: 'Permission denied.'};

    try {
        const currentData = await readSystemConfigData<{ links?: SocialLink[] }>(
            SYSTEM_CONFIG_KEYS.socials,
            {},
        );
        const links = currentData.links || [];
        const updatedLinks = links.map(link =>
            link.id === id ? {...link, isVisible: !link.isVisible} : link
        );
        const success = await writeSystemConfigData(SYSTEM_CONFIG_KEYS.socials, {
            ...currentData,
            links: updatedLinks,
        });
        if (!success) {
            return {success: false, error: 'Failed to update visibility.'};
        }

        revalidatePath('/manage/site/socials');
        revalidatePath('/config/socials');
        revalidatePath('/site/config/socials');
        return {success: true};
    } catch (error) {
        await logError('database', error, `toggleSocialLinkVisibility: ${id}`);
        return {success: false, error: 'Failed to update visibility.'};
    }
}


export async function deleteSocialLink(id: string, workingProfile?: string): Promise<{ success: boolean; error?: string }> {
    /**
     * ::neup.documentation::manage-site-socials-delete-link
     * ::function deleteSocialLink(id)
     *
     * Deletes a stored social link by ID.
     *
     * ::public
     *
     * Use this helper when a social link should be removed entirely from the site config.
     *
     * ::public end
     *
     * ::private
     *
     * Successful deletes rewrite the stored config array and revalidate the social config routes.
     *
     * ::private end
     *
     * ::end
     */
    const canDelete = await hasWorkingProfilePermission(workingProfile, 'site.socials.update');
    if (!canDelete) return {success: false, error: 'Permission denied.'};

    try {
        const currentData = await readSystemConfigData<{ links?: SocialLink[] }>(
            SYSTEM_CONFIG_KEYS.socials,
            {},
        );
        const links = currentData.links || [];
        const updatedLinks = links.filter(link => link.id !== id);
        const success = await writeSystemConfigData(SYSTEM_CONFIG_KEYS.socials, {
            ...currentData,
            links: updatedLinks,
        });
        if (!success) {
            return {success: false, error: 'Failed to delete link.'};
        }

        revalidatePath('/manage/site/socials');
        revalidatePath('/config/socials');
        revalidatePath('/site/config/socials');
        return {success: true};
    } catch (error) {
        await logError('database', error, `deleteSocialLink: ${id}`);
        return {success: false, error: 'Failed to delete link.'};
    }
}
