import { useState } from 'react';
import { decodeHtml } from '@/react/lib/html';
import { __, sprintf } from '@/react/lib/i18n';
import { Button, Sheet, Skeleton, Tabs, type TabItem } from '@/react/ui';
import { PluginIcon } from '@/react/features/plugins/PluginIcon';
import { Stars, formatInstalls } from '@/react/features/plugins/PluginRepository';
import { usePluginActions, usePluginInformation, type Plugin, type PluginInformation } from '@/react/features/plugins/queries';

/**
 * "View details": the plugin's card in the directory (or in its own updater), as the legacy
 * screen shows it in a thickbox — read from the API and drawn here instead.
 */

const sectionLabel = (name: string) => {
	const labels: Record<string, string> = {
		description: __('Description'),
		installation: __('Installation'),
		faq: __('FAQ'),
		screenshots: __('Screenshots'),
		changelog: __('Changelog'),
		other_notes: __('Other notes'),
	};

	return labels[name] ?? name.replace(/_/g, ' ');
};

/** The directory writes "2026-11-20 3:04pm GMT"; only the day is worth reading. */
const formatDay = (value: string) => {
	const day = new Date(`${value.slice(0, 10)}T00:00:00`);

	return Number.isNaN(day.getTime()) ? value : day.toLocaleDateString(undefined, { dateStyle: 'medium' });
};

// The sections are HTML written by the plugin's author, so they carry no classes of ours.
const SECTION_CLASSES = [
	'text-theme-sm text-gray-700 dark:text-gray-300',
	'[&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:ps-5 [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:ps-5 [&_li]:mb-1',
	'[&_h2]:mb-2 [&_h2]:mt-5 [&_h3]:mb-2 [&_h3]:mt-4 [&_h4]:mb-1 [&_h4]:mt-4 [&_h4]:font-semibold [&_h3]:font-semibold [&_h2]:font-semibold',
	'[&_a]:text-brand-500 [&_a:hover]:underline [&_code]:rounded-sm [&_code]:bg-gray-100 [&_code]:px-1 dark:[&_code]:bg-gray-800',
	'[&_pre]:mb-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-gray-100 [&_pre]:p-3 dark:[&_pre]:bg-gray-800',
	'[&_blockquote]:mb-3 [&_blockquote]:border-s-2 [&_blockquote]:border-gray-200 [&_blockquote]:ps-3 dark:[&_blockquote]:border-gray-700',
	'[&_img]:my-2 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-lg',
].join(' ');

const Facts = ({ info }: { info: PluginInformation }) => {
	const facts = [
		[__('Version'), info.version],
		[__('Last updated'), info.last_updated ? formatDay(info.last_updated) : ''],
		[__('Requires WordPress'), info.requires],
		[__('Tested up to'), info.tested],
		[__('Requires PHP'), info.requires_php],
		[__('Active installations'), info.active_installs ? formatInstalls(info.active_installs) : ''],
	].filter(([, value]) => value);

	return (
		<dl className="grid grid-cols-2 gap-3 rounded-xl border border-gray-100 p-4 dark:border-gray-800 sm:grid-cols-3">
			{facts.map(([label, value]) => (
				<div key={label} className="min-w-0">
					<dt className="text-theme-xs text-gray-500 dark:text-gray-400">{label}</dt>
					<dd className="truncate text-theme-sm font-medium text-gray-800 dark:text-white/90">{value}</dd>
				</div>
			))}

			{info.num_ratings ? (
				<div className="min-w-0">
					<dt className="text-theme-xs text-gray-500 dark:text-gray-400">{sprintf(__('%s ratings'), String(info.num_ratings))}</dt>
					<dd>
						<Stars rating={info.rating ?? 0} />
					</dd>
				</div>
			) : null}
		</dl>
	);
};

type Props = {
	plugin: Plugin | null;
	/** Section to open on; the update link opens on the changelog, as core does */
	section?: string;
	onClose: () => void;
};

export const PluginDetails = ({ plugin, section = 'description', onClose }: Props) => {
	const slug = plugin?.details_slug ?? null;
	const information = usePluginInformation(slug);
	const { update } = usePluginActions();
	const [picked, setPicked] = useState<string | null>(null);

	const info = information.data;
	const names = Object.keys(info?.sections ?? {});
	const shown = picked && names.includes(picked) ? picked : names.includes(section) ? section : names[0];
	const tabs: TabItem[] = names.map((name) => ({ value: name, label: sectionLabel(name) }));
	const banner = info?.banners?.low || info?.banners?.high;
	const name = decodeHtml(info?.name || plugin?.Name || '');

	const close = (open: boolean) => {
		if (!open) {
			setPicked(null);
			onClose();
		}
	};

	return (
		<Sheet
			open={Boolean(plugin)}
			onOpenChange={close}
			size="xl"
			title={name}
			description={info?.author ? sprintf(__('By %s'), decodeHtml(info.author)) : undefined}
			footer={
				<>
					{info?.homepage ? (
						<Button variant="outline" href={info.homepage} target="_blank" rel="noopener noreferrer" iconRight="open_in_new">
							{__('Plugin homepage')}
						</Button>
					) : null}

					{plugin?.has_update ? (
						<Button icon="update" loading={update.isPending && update.variables === plugin.slug} onClick={() => update.mutate(plugin.slug)}>
							{sprintf(__('Update to %s'), plugin.new_version ?? '')}
						</Button>
					) : null}
				</>
			}
		>
			{information.isLoading ? (
				<div className="space-y-3">
					<Skeleton className="h-32 w-full" />
					<Skeleton className="h-20 w-full" />
					<Skeleton className="h-64 w-full" />
				</div>
			) : information.isError || !info ? (
				<p className="text-theme-sm text-gray-500 dark:text-gray-400">{__('The details of this plugin could not be loaded.')}</p>
			) : (
				<div className="space-y-5">
					{banner ? (
						<img src={banner} alt="" aria-hidden className="aspect-[772/250] w-full rounded-xl object-cover" />
					) : (
						<PluginIcon src={plugin?.icon} className="h-16 w-16" />
					)}

					<Facts info={info} />

					{shown ? (
						<>
							{tabs.length > 1 ? <Tabs items={tabs} value={shown} onChange={setPicked} ariaLabel={__('Plugin details')} /> : null}
							{/* Cut down to safe tags by the server (`PluginManager::get_plugin_information`). */}
							<div className={SECTION_CLASSES} dangerouslySetInnerHTML={{ __html: info.sections[shown] }} />
						</>
					) : null}
				</div>
			)}
		</Sheet>
	);
};
