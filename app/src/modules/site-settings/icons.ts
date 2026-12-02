import { toIconRef } from '@/ui/icons/registry';

/** The icon of each WordPress settings screen. */
const ICONS: Record<string, string> = {
	general: 'cog',
	writing: 'edit',
	reading: 'file',
	discussion: 'message',
	media: 'image',
	permalink: 'link',
	privacy: 'shield',
};

/** The icon of a settings screen; one the panel has no icon for gets the generic one. */
export function siteSettingsIcon(screen: string) {
	return toIconRef(ICONS[screen] ?? 'cog');
}
