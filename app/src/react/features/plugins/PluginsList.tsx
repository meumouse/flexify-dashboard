import { useMemo, useState, type ReactNode } from 'react';
import { useConfirm } from '@/react/app/ConfirmProvider';
import { useQueryFilters } from '@/react/hooks/useQueryFilters';
import { cn } from '@/react/lib/cn';
import { decodeHtml, stripTags } from '@/react/lib/html';
import { __, sprintf } from '@/react/lib/i18n';
import { Badge, Button, DropdownMenu, Icon, PageHeader, SearchInput, Skeleton, Switch, TableCard, Tabs, useFilePicker, type TabItem } from '@/react/ui';
import { PluginDetails } from '@/react/features/plugins/PluginDetails';
import { PluginIcon } from '@/react/features/plugins/PluginIcon';
import { PluginRepository } from '@/react/features/plugins/PluginRepository';
import { usePluginActions, usePlugins, useUploadPlugin, type Plugin, type PluginLink } from '@/react/features/plugins/queries';

/**
 * The plugins screen: what is installed, what needs updating, and the directory to add more.
 */

const DEFAULTS = { view: 'installed', search: '' };

const matches = (plugin: Plugin, search: string) => {
	const text = search.toLowerCase();

	return !text || plugin.Name.toLowerCase().includes(text) || stripTags(plugin.Description).toLowerCase().includes(text) || plugin.Author.toLowerCase().includes(text);
};

/** A row of links, as the legacy table prints them: words, not buttons. */
const LinkRow = ({ children, className }: { children: ReactNode; className?: string }) => (
	<div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-theme-xs text-gray-400', className)}>{children}</div>
);

const PluginLinkButton = ({ link }: { link: PluginLink }) => (
	<Button variant="link" size="xs" href={link.url} {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
		{decodeHtml(link.label)}
	</Button>
);

type RowProps = {
	plugin: Plugin;
	onDetails: (plugin: Plugin, section?: string) => void;
};

const PluginRow = ({ plugin, onDetails }: RowProps) => {
	const confirm = useConfirm();
	const { activate, deactivate, update, remove, toggleAutoUpdate } = usePluginActions();
	const busy = [activate, deactivate, update, remove].some((action) => action.isPending && action.variables === plugin.slug);
	const author = decodeHtml(stripTags(plugin.Author));
	const actionLinks = plugin.action_links ?? [];

	const askThenDelete = async () => {
		const confirmed = await confirm({
			title: __('Delete this plugin?'),
			message: sprintf(__('%s and its files are removed from the site. Anything it stored in the database may stay behind.'), plugin.Name),
			confirmLabel: __('Delete'),
			variant: 'danger',
		});

		if (confirmed) {
			remove.mutate(plugin.slug);
		}
	};

	return (
		<li className="flex flex-wrap items-start gap-4 p-4">
			<PluginIcon src={plugin.icon} className="hidden sm:flex" />

			<div className="w-full min-w-0 sm:w-auto sm:flex-1">
				<div className="mb-1 flex flex-wrap items-center gap-2">
					<h3 className="truncate text-theme-sm font-semibold text-gray-900 dark:text-gray-100">{decodeHtml(plugin.Name)}</h3>
					<span className="text-theme-xs text-gray-400">{plugin.Version}</span>
					{plugin.active ? (
						<Badge variant="light" color="success">
							{__('Active')}
						</Badge>
					) : null}
					{plugin.has_update ? (
						<Badge variant="light" color="warning">
							{plugin.new_version ? sprintf(__('Version %s available'), plugin.new_version) : __('Update available')}
						</Badge>
					) : null}
				</div>

				{actionLinks.length ? (
					<LinkRow className="mb-1">
						{actionLinks.map((link) => (
							<PluginLinkButton key={`${link.url}-${link.label}`} link={link} />
						))}
					</LinkRow>
				) : null}

				<p className="line-clamp-2 text-theme-xs text-gray-500 dark:text-gray-400">{decodeHtml(stripTags(plugin.Description))}</p>

				<LinkRow className="mt-1">
					<span>
						{plugin.AuthorURI ? (
							<a href={plugin.AuthorURI} target="_blank" rel="noopener noreferrer" className="hover:underline">
								{sprintf(__('By %s'), author)}
							</a>
						) : (
							sprintf(__('By %s'), author)
						)}
					</span>

					{plugin.details_slug ? (
						<Button variant="link" size="xs" onClick={() => onDetails(plugin)}>
							{__('View details')}
						</Button>
					) : plugin.PluginURI ? (
						<Button variant="link" size="xs" href={plugin.PluginURI} target="_blank" rel="noopener noreferrer">
							{__('Visit plugin site')}
						</Button>
					) : null}

					{plugin.has_update && plugin.details_slug && plugin.new_version ? (
						<Button variant="link" size="xs" onClick={() => onDetails(plugin, 'changelog')}>
							{sprintf(__('View version %s details'), plugin.new_version)}
						</Button>
					) : null}

					{(plugin.row_meta ?? []).map((link) => (
						<PluginLinkButton key={`${link.url}-${link.label}`} link={link} />
					))}
				</LinkRow>
			</div>

			<div className="flex shrink-0 flex-wrap items-center gap-2">
				<Switch
					checked={plugin.auto_update_enabled}
					onCheckedChange={() => toggleAutoUpdate.mutate(plugin.slug)}
					label={__('Auto-update')}
					size="sm"
					className="hidden lg:flex"
				/>

				{plugin.has_update ? (
					<Button size="sm" icon="update" loading={update.isPending && update.variables === plugin.slug} onClick={() => update.mutate(plugin.slug)}>
						{__('Update')}
					</Button>
				) : null}

				{plugin.active ? (
					<Button variant="outline" size="sm" loading={busy} onClick={() => deactivate.mutate(plugin.slug)}>
						{__('Deactivate')}
					</Button>
				) : (
					<Button variant="outline" size="sm" loading={busy} onClick={() => activate.mutate(plugin.slug)}>
						{__('Activate')}
					</Button>
				)}

				<DropdownMenu
					items={[
						...(plugin.details_slug ? [{ label: __('View details'), icon: 'info', onSelect: () => onDetails(plugin) }] : []),
						...(plugin.PluginURI ? [{ label: __('Visit plugin site'), icon: 'open_in_new', href: plugin.PluginURI, target: '_blank' }] : []),
						{ label: plugin.auto_update_enabled ? __('Disable auto-updates') : __('Enable auto-updates'), icon: plugin.auto_update_enabled ? 'toggle_on' : 'toggle_off', onSelect: () => toggleAutoUpdate.mutate(plugin.slug) },
						{ separator: true },
						{ label: __('Delete'), icon: 'delete', danger: true, disabled: plugin.active, onSelect: askThenDelete },
					]}
					trigger={<Button variant="ghost" size="sm" iconOnly icon="more_vert" aria-label={sprintf(__('Actions for %s'), plugin.Name)} />}
				/>
			</div>
		</li>
	);
};

export const PluginsList = () => {
	const { filters, setFilters } = useQueryFilters(DEFAULTS);
	const plugins = usePlugins();
	// Kept by file, so the sheet follows the list when an update changes the plugin under it.
	const [details, setDetails] = useState<{ file: string; section?: string } | null>(null);
	const upload = useUploadPlugin();
	const zip = useFilePicker({ accept: '.zip,application/zip', onPick: (files) => upload.mutate(files[0]) });

	const [search, view] = [String(filters.search), String(filters.view)];
	const all = plugins.data ?? [];

	const shown = useMemo(() => {
		const byView = view === 'active' ? all.filter((plugin) => plugin.active) : view === 'inactive' ? all.filter((plugin) => !plugin.active) : view === 'updates' ? all.filter((plugin) => plugin.has_update) : all;

		return byView.filter((plugin) => matches(plugin, search));
	}, [all, search, view]);

	const counts = {
		installed: all.length,
		active: all.filter((plugin) => plugin.active).length,
		inactive: all.filter((plugin) => !plugin.active).length,
		updates: all.filter((plugin) => plugin.has_update).length,
	};

	const tabs: TabItem[] = [
		{ value: 'installed', label: __('Installed'), count: counts.installed },
		{ value: 'active', label: __('Active'), count: counts.active },
		{ value: 'inactive', label: __('Inactive'), count: counts.inactive },
		{ value: 'updates', label: __('Updates'), count: counts.updates },
		{ value: 'add', label: __('Add new') },
	];

	return (
		<>
			<PageHeader
				title={__('Plugins')}
				description={sprintf(__('%s installed'), String(counts.installed))}
				actions={
					<Button variant="outline" icon="upload" loading={upload.isPending} onClick={zip.open}>
						{__('Upload a ZIP')}
					</Button>
				}
			/>

			{zip.picker}

			{view === 'add' ? (
				<>
					<Tabs items={tabs} value={view} onChange={(next) => setFilters({ view: next })} className="mb-5" ariaLabel={__('Plugins')} />
					<PluginRepository installed={all} />
				</>
			) : (
				<TableCard
					tabs={<Tabs items={tabs} value={view} onChange={(next) => setFilters({ view: next })} ariaLabel={__('Plugins')} />}
					search={
						<SearchInput value={search} onChange={(next) => setFilters({ search: next })} placeholder={__('Search installed plugins')} aria-label={__('Search installed plugins')} />
					}
					busy={plugins.isFetching}
				>

					{plugins.isLoading ? (
						<div className="space-y-2 p-4">
							{Array.from({ length: 6 }, (_, index) => (
								<Skeleton key={index} className="h-20 w-full" />
							))}
						</div>
					) : !shown.length ? (
						<div className="py-16 text-center">
							<Icon name="extension" className="mx-auto mb-3 text-title-md text-gray-300 dark:text-gray-600" />
							<p className="text-theme-sm text-gray-500 dark:text-gray-400">{__('No plugin here matches that.')}</p>
						</div>
					) : (
						<ul className={cn('divide-y divide-gray-100 dark:divide-gray-800')}>
							{shown.map((plugin) => (
								<PluginRow key={plugin.slug} plugin={plugin} onDetails={(picked, section) => setDetails({ file: picked.slug, section })} />
							))}
						</ul>
					)}
				</TableCard>
			)}

			<PluginDetails plugin={all.find((plugin) => plugin.slug === details?.file) ?? null} section={details?.section} onClose={() => setDetails(null)} />
		</>
	);
};
