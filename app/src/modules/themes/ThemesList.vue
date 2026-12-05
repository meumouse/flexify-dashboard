<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { useSearchDraft } from '@/composables/useSearchDraft';
import { errorMessage } from '@/core/errors';
import { __, _n, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import DeletingOverlay from '@/ui/DeletingOverlay.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import IconButton from '@/ui/IconButton.vue';
import Icon from '@/ui/icons/Icon.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Tabs from '@/ui/Tabs.vue';
import { useThemeActions, useThemeRepository, useThemes, type RepositoryTheme, type Theme } from './api';
import ThemeDetails from './ThemeDetails.vue';
import ThemeUpload from './ThemeUpload.vue';

/**
 * Appearance → Themes: the installed themes as cards — the active one first — with what can be done
 * to each (activate, update, automatic updates, delete), and "Add theme", which offers the two ways
 * in as "Add plugin" does: a ZIP from the computer or a search of WordPress.org.
 *
 * Customizing a theme is done in WordPress's own editors, which this screen links to.
 */

const route = useRoute();
const router = useRouter();
const confirm = useConfirm();
const themes = useThemes();
const { activate, update, remove, install } = useThemeActions();

/** `#/add` is the same screen on its second tab, so WordPress's "Add theme" link has where to land. */
const tab = computed({
	get: () => (route.name === 'add' ? 'add' : 'installed'),
	set: (value: string) => void router.push({ name: value === 'add' ? 'add' : 'installed' }),
});

const list = computed(() => themes.data.value?.themes ?? []);
const can = computed(() => themes.data.value?.can ?? { install: false, delete: false, update: false });
const updates = computed(() => list.value.filter((theme) => theme.update).length);

const tabs = computed(() => [
	{ value: 'installed', label: __('Installed'), badge: list.value.length || undefined },
	...(can.value.install ? [{ value: 'add', label: __('Add theme') }] : []),
]);

const detailsOf = ref<string | null>(null);
const details = computed(() => list.value.find((theme) => theme.stylesheet === detailsOf.value) ?? null);
const uploadOpen = ref(false);

/** The two ways in, as "Add plugin" offers them. */
const addItems: DropdownItem[] = [
	{ id: 'upload', label: __('Upload theme'), icon: 'arrow-out-up-square-half' },
	{ id: 'directory', label: __('Search WordPress.org'), icon: 'globe' },
];

function onAdd(id: string): void {
	if (id === 'upload') {
		uploadOpen.value = true;
	} else {
		tab.value = 'add';
	}
}

/** The theme a request is running for, so only its card shows as busy. */
const busy = ref('');

async function run(stylesheet: string, action: () => Promise<unknown>): Promise<void> {
	busy.value = stylesheet;

	try {
		await action();
	} catch {
		// The action already said what went wrong.
	} finally {
		busy.value = '';
	}
}

async function askThenActivate(theme: Theme): Promise<void> {
	const confirmed = await confirm({
		title: sprintf(__('Activate “%s”?'), theme.name),
		message: __('The whole site changes its look at once. Menus and widgets may need to be placed again.'),
		confirmLabel: __('Activate'),
	});

	if (confirmed) {
		await run(theme.stylesheet, () => activate.mutateAsync(theme.stylesheet));
	}
}

/** The panel closes first: the confirmation is a dialog of its own, and the theme is about to change under it. */
function activateFromDetails(theme: Theme): void {
	detailsOf.value = null;
	void askThenActivate(theme);
}

/**
 * The themes being deleted, from the confirmation until the list drops them. Their cards say so and
 * take no other action, as a plugin's does: nothing can activate or update a theme whose files are
 * going. A failed delete gives the card back.
 */
const deleting = ref<string[]>([]);

async function askThenRemove(theme: Theme): Promise<void> {
	const confirmed = await confirm({
		title: __('Delete this theme?'),
		message: sprintf(__('%s and its files are removed from the site. It can be installed again later.'), theme.name),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (!confirmed) {
		return;
	}

	detailsOf.value = null;
	deleting.value = [...deleting.value, theme.stylesheet];

	try {
		await remove.mutateAsync(theme.stylesheet);
	} catch {
		// The action already said what went wrong.
	} finally {
		deleting.value = deleting.value.filter((stylesheet) => stylesheet !== theme.stylesheet);
	}
}

function menuOf(theme: Theme): DropdownItem[] {
	return [
		{ id: 'details', label: __('Details'), icon: 'info-circle' },
		...(theme.customize_url ? [{ id: 'customize', label: theme.block_theme ? __('Edit site') : __('Customize'), icon: 'palette', href: theme.customize_url }] : []),
		...(can.value.delete ? [{ id: 'separator', label: '', separator: true }, { id: 'delete', label: __('Delete'), icon: 'trash', danger: true, disabled: theme.in_use }] : []),
	];
}

function onMenu(theme: Theme, id: string): void {
	if (id === 'details') {
		detailsOf.value = theme.stylesheet;
	} else if (id === 'delete') {
		void askThenRemove(theme);
	}
}

/* WordPress.org */

const term = ref('');
const search = useSearchDraft(
	() => term.value,
	(value) => (term.value = value),
);
const repository = useThemeRepository(term, () => tab.value === 'add');
const found = computed<RepositoryTheme[]>(() => repository.data.value ?? []);
/** Installed since the search was answered, too. */
const isInstalled = (theme: RepositoryTheme) => theme.installed || list.value.some((installed) => installed.stylesheet === theme.slug);
</script>

<template>
	<PageHeader :title="__('Themes')" :description="updates ? sprintf(_n('%d theme has an update waiting.', '%d themes have an update waiting.', updates), updates) : __('What the site looks like to visitors.')">
		<template v-if="can.install" #actions>
			<Dropdown :items="addItems" :label="__('Add theme')" sheet @select="onAdd">
				<template #trigger="{ toggle, attrs }">
					<Button icon="plus" icon-end="chevron-down" class="fd:max-sm:h-11" v-bind="attrs" @click="toggle">{{ __('Add theme') }}</Button>
				</template>
			</Dropdown>
		</template>
	</PageHeader>

	<Notice v-if="themes.error.value" tone="error" class="fd:mt-6">{{ errorMessage(themes.error.value) }}</Notice>

	<div class="fd:mt-6">
		<Tabs v-model="tab" :tabs="tabs" :label="__('Themes')">
			<div v-if="tab === 'installed'" class="fd:@container">
				<div v-if="themes.isPending.value" class="fd:grid fd:gap-6 fd:@2xl:grid-cols-2 fd:@5xl:grid-cols-3">
					<Skeleton v-for="index in 3" :key="index" height="20rem" rounded="card" />
				</div>
				<ul v-else class="fd:grid fd:gap-6 fd:@2xl:grid-cols-2 fd:@5xl:grid-cols-3" data-testid="themes">
					<li v-for="theme in list" :key="theme.stylesheet" :data-theme="theme.stylesheet" :class="['fd:relative fd:min-w-0', deleting.includes(theme.stylesheet) ? 'fd:overflow-hidden fd:rounded-2xl' : '']" :aria-busy="deleting.includes(theme.stylesheet) || undefined">
						<Card
							flush
							:class="[
								'fd:flex fd:h-full fd:flex-col fd:overflow-hidden fd:transition-opacity',
								theme.active ? 'fd:ring-2 fd:ring-ui-primary' : '',
								deleting.includes(theme.stylesheet) ? 'fd:border-ui-danger/40 fd:opacity-40 fd:grayscale' : '',
							]"
							:inert="deleting.includes(theme.stylesheet)"
						>
							<button type="button" class="fd:block fd:w-full fd:focus-visible:outline-2 fd:focus-visible:outline-offset-[-2px] fd:focus-visible:outline-ui-primary" :aria-label="sprintf(__('Details of %s'), theme.name)" @click="detailsOf = theme.stylesheet">
								<img v-if="theme.screenshot" :src="theme.screenshot" alt="" loading="lazy" class="fd:aspect-[4/3] fd:w-full fd:rounded-t-2xl fd:bg-ui-surface-muted fd:object-cover fd:object-top" />
								<!-- A picture, not words: words inside the button would have to be part of its name (WCAG 2.5.3). -->
								<span v-else class="fd:flex fd:aspect-[4/3] fd:w-full fd:items-center fd:justify-center fd:rounded-t-2xl fd:bg-ui-surface-muted fd:text-ui-muted"><Icon icon="image" :size="32" /></span>
							</button>
							<div class="fd:flex fd:flex-1 fd:flex-col fd:gap-3 fd:p-4">
								<div class="fd:flex fd:items-start fd:justify-between fd:gap-3">
									<div class="fd:min-w-0">
										<h3 class="fd:truncate fd:font-medium fd:text-ui-text">{{ theme.name }}</h3>
										<p class="fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('Version %1$s · %2$s'), theme.version, theme.author) }}</p>
									</div>
									<Dropdown :items="menuOf(theme)" :label="sprintf(__('Actions for %s'), theme.name)" sheet @select="(id: string) => onMenu(theme, id)">
										<template #trigger="{ toggle, attrs }">
											<IconButton icon="dots-vertical" :label="sprintf(__('Actions for %s'), theme.name)" size="sm" class="fd:max-sm:size-11" v-bind="attrs" @click="toggle" />
										</template>
									</Dropdown>
								</div>
								<div class="fd:flex fd:flex-wrap fd:gap-2">
									<Badge v-if="theme.active" tone="success">{{ __('Active') }}</Badge>
									<Badge v-else-if="theme.in_use" tone="info">{{ __('Parent of the active theme') }}</Badge>
									<Badge v-if="theme.parent" tone="neutral">{{ sprintf(__('Child of %s'), theme.parent) }}</Badge>
									<Badge v-if="theme.update" tone="warning">{{ sprintf(__('Update to %s'), theme.update.version) }}</Badge>
									<Badge v-if="theme.error" tone="danger">{{ __('Broken') }}</Badge>
								</div>
								<p v-if="theme.error" class="fd:text-theme-xs fd:text-ui-danger">{{ theme.error }}</p>
								<div class="fd:mt-auto fd:flex fd:flex-wrap fd:gap-2 fd:pt-1">
									<Button v-if="!theme.active && !theme.error" size="sm" class="fd:max-sm:min-h-11" :loading="busy === theme.stylesheet && activate.isLoading.value" @click="askThenActivate(theme)">{{ __('Activate') }}</Button>
									<Button v-if="theme.customize_url" size="sm" variant="outline" icon="palette" class="fd:max-sm:min-h-11" :href="theme.customize_url">{{ theme.block_theme ? __('Edit site') : __('Customize') }}</Button>
									<Button
										v-if="theme.update && can.update"
										size="sm"
										variant="outline"
										icon="refresh-cw"
										class="fd:max-sm:min-h-11"
										:loading="busy === theme.stylesheet && update.isLoading.value"
										@click="run(theme.stylesheet, () => update.mutateAsync(theme.stylesheet))"
									>
										{{ __('Update') }}
									</Button>
								</div>
							</div>
						</Card>
						<DeletingOverlay v-if="deleting.includes(theme.stylesheet)" :label="sprintf(__('Deleting %s…'), theme.name)" />
					</li>
				</ul>
			</div>

			<div v-else class="fd:flex fd:flex-col fd:gap-6 fd:@container">
				<Input v-model="search" type="search" icon="search" class="fd:w-full fd:sm:w-96" :placeholder="__('Search themes on WordPress.org')" :aria-label="__('Search themes on WordPress.org')" />

				<Notice v-if="repository.error.value" tone="error">{{ errorMessage(repository.error.value) }}</Notice>
				<div v-else-if="repository.isPending.value" class="fd:grid fd:gap-6 fd:@2xl:grid-cols-2 fd:@5xl:grid-cols-3">
					<Skeleton v-for="index in 6" :key="index" height="18rem" rounded="card" />
				</div>
				<Card v-else-if="!found.length">
					<EmptyState icon="search" :title="__('No themes found')" :description="__('Try another search.')" />
				</Card>
				<ul v-else class="fd:grid fd:gap-6 fd:@2xl:grid-cols-2 fd:@5xl:grid-cols-3" data-testid="repository-themes">
					<li v-for="theme in found" :key="theme.slug" class="fd:min-w-0">
						<Card flush class="fd:flex fd:h-full fd:flex-col fd:overflow-hidden">
							<img v-if="theme.screenshot" :src="theme.screenshot" alt="" loading="lazy" class="fd:aspect-[4/3] fd:w-full fd:rounded-t-2xl fd:bg-ui-surface-muted fd:object-cover fd:object-top" />
							<div class="fd:flex fd:flex-1 fd:flex-col fd:gap-3 fd:p-4">
								<div class="fd:min-w-0">
									<h3 class="fd:truncate fd:font-medium fd:text-ui-text">{{ theme.name }}</h3>
									<p class="fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ theme.author }}</p>
								</div>
								<p class="fd:line-clamp-3 fd:text-theme-sm fd:text-ui-muted">{{ theme.description }}</p>
								<div class="fd:mt-auto fd:flex fd:flex-wrap fd:gap-2 fd:pt-1">
									<Badge v-if="isInstalled(theme)" tone="success">{{ __('Installed') }}</Badge>
									<Button v-else size="sm" icon="plus" class="fd:max-sm:min-h-11" :loading="busy === theme.slug" @click="run(theme.slug, () => install.mutateAsync(theme.slug))">{{ __('Install') }}</Button>
									<Button v-if="theme.preview_url" size="sm" variant="outline" icon="arrow-up-right" class="fd:max-sm:min-h-11" :href="theme.preview_url" target="_blank">{{ __('Preview') }}</Button>
								</div>
							</div>
						</Card>
					</li>
				</ul>
			</div>
		</Tabs>
	</div>

	<ThemeDetails :theme="details" :can="can" @close="detailsOf = null" @activate="activateFromDetails" @remove="askThenRemove" />

	<ThemeUpload v-model:open="uploadOpen" />
</template>
