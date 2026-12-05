<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
import { bootJson } from '@/core/boot';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, _n, sprintf } from '@/core/i18n';
import { AcfSections } from '@/modules/acf/lazy';
import { useAcfSection } from '@/modules/acf/useAcfSection';
import { canMove, indentRow, menuChanged, moveRow, outdentRow, removeRow, toRows, type MenuRow } from '@/shared/wp/navMenu';
import PageShell from '@/shell/PageShell.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import SearchBox from '@/ui/SearchBox.vue';
import Segmented from '@/ui/Segmented.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import NavMenuItemFields from './NavMenuItemFields.vue';
import ExtensionFieldsCard from '@/ui/ExtensionFieldsCard.vue';
import { useCandidates, useMenuItems, useMenuLocations, useMenuMutations, useMenus, type Candidate, type NavMenu } from './api';

/**
 * Appearance → Menus: the navigation menus of a classic theme. Pick a menu, add pages, posts,
 * categories or links to it, arrange them into levels, and say where the theme shows it.
 *
 * Rows move with buttons — up, down, in a level, out a level — which work the same with a pointer,
 * a keyboard and a finger; nothing is stored until "Save menu".
 */

const boot = bootJson<{ menu: number; locations: boolean }>('fd-nav-menus-page-data', { menu: 0, locations: false });
const toasts = useToasts();
const confirm = useConfirm();

const menus = useMenus();
const locations = useMenuLocations();
const { create, remove, save } = useMenuMutations();

const menuId = ref(boot.menu);
const list = computed(() => menus.data.value ?? []);

// The menu the address asked for, or the first one, once the menus are known.
watch(
	list,
	(items) => {
		if (!items.some((item) => item.id === menuId.value)) {
			menuId.value = items[0]?.id ?? 0;
		}
	},
	{ immediate: true },
);

const items = useMenuItems(menuId);
const original = ref<MenuRow[]>([]);
const rows = ref<MenuRow[]>([]);
/** The menu's own settings, as edited. */
const draft = ref<NavMenu | null>(null);

function load(): void {
	const menu = list.value.find((item) => item.id === menuId.value);

	draft.value = menu ? { ...menu, locations: [...menu.locations] } : null;
	original.value = toRows(items.data.value ?? []);
	rows.value = original.value.map((row) => ({ ...row }));
	expanded.value = '';
}

watch([() => items.data.value, menuId, list], load);

const stored = computed(() => list.value.find((item) => item.id === menuId.value));
const settingsChanged = computed(() => Boolean(draft.value && stored.value && JSON.stringify({ ...draft.value, locations: [...draft.value.locations].sort() }) !== JSON.stringify({ ...stored.value, locations: [...stored.value.locations].sort() })));
/** The menu or its rows changed: what "Save menu" stores a request at a time. */
const menuDirty = computed(() => settingsChanged.value || menuChanged(original.value, rows.value));

// The fields Advanced Custom Fields adds to the menu itself; the ones of an item are in its row.
const acf = useAcfSection(() => (menuId.value ? { object: 'nav_menu', id: menuId.value } : null));

const dirty = computed(() => menuDirty.value || acf.dirty.value);

useUnsavedChanges(dirty, { confirmRouteLeave: false });

const menuOptions = computed(() => list.value.map((menu) => ({ value: String(menu.id), label: menu.name })));

async function choose(value: string): Promise<void> {
	if (dirty.value && !(await confirm({ title: __('Leave this menu?'), message: __('The changes made to it and not saved yet will be lost.'), confirmLabel: __('Leave') }))) {
		return;
	}

	menuId.value = Number(value);
}

/* Rows */

const expanded = ref('');
let counter = 0;

const act = (index: number, change: (rows: MenuRow[], index: number) => MenuRow[]) => (rows.value = change(rows.value, index));
const indexOf = (key: string) => rows.value.findIndex((row) => row.key === key);

function addRow(row: Omit<MenuRow, 'key' | 'id' | 'depth' | 'target' | 'classes' | 'attr_title'>): void {
	counter += 1;
	rows.value = [...rows.value, { ...row, key: `new-${counter}`, id: 0, depth: 0, target: '', classes: '', attr_title: '' }];
}

const KIND_LABELS: Record<string, string> = { custom: __('Custom link'), page: __('Page'), post: __('Post'), category: __('Category') };
const kindOf = (row: MenuRow) => KIND_LABELS[row.type === 'custom' ? 'custom' : row.object] ?? row.object;

/* Adding */

const kind = ref('page');
const kinds = [
	{ value: 'page', label: __('Pages') },
	{ value: 'post', label: __('Posts') },
	{ value: 'category', label: __('Categories') },
	{ value: 'custom', label: __('Custom link') },
];
const search = ref('');
const candidates = useCandidates(
	() => (kind.value === 'custom' ? 'page' : kind.value),
	() => search.value,
);
const link = ref({ title: '', url: '' });

function addCandidate(candidate: Candidate): void {
	addRow({ title: htmlToText(candidate.title), url: candidate.url, type: candidate.type === 'term' ? 'taxonomy' : 'post_type', object: candidate.subtype, object_id: candidate.id });
}

function addLink(): void {
	addRow({ title: link.value.title.trim(), url: link.value.url.trim(), type: 'custom', object: 'custom', object_id: 0 });
	link.value = { title: '', url: '' };
}

/* Menus */

const createOpen = ref(false);
const newName = ref('');

async function createMenu(): Promise<void> {
	try {
		const menu = await create.mutateAsync(newName.value.trim());

		toasts.success(__('Menu created'));
		newName.value = '';
		createOpen.value = false;
		menuId.value = menu.id;
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

async function askThenDelete(): Promise<void> {
	if (!stored.value || !(await confirm({ title: sprintf(__('Delete the menu “%s”?'), stored.value.name), message: __('Its items go with it. The pages and posts they link to are not touched.'), confirmLabel: __('Delete'), danger: true }))) {
		return;
	}

	try {
		await remove.mutateAsync(stored.value.id);
		toasts.success(__('Menu deleted'));
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

async function saveMenu(): Promise<void> {
	// Nothing is stored while one of the menu's custom fields is refused.
	if (!draft.value || !(await acf.validate())) {
		return;
	}

	try {
		// Only the custom fields changed: the rows are not all sent again for that.
		const failed = menuDirty.value ? await save.mutateAsync({ menu: draft.value, original: original.value, rows: rows.value }) : 0;

		if (acf.dirty.value && !(await acf.save(draft.value.id))) {
			return;
		}

		if (failed) {
			toasts.error(sprintf(_n('%d item could not be saved.', '%d items could not be saved.', failed), failed));
		} else {
			toasts.success(__('Menu saved'));
		}
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

function toggleLocation(slug: string, on: boolean): void {
	if (draft.value) {
		draft.value.locations = on ? [...draft.value.locations, slug] : draft.value.locations.filter((entry) => entry !== slug);
	}
}

const locationList = computed(() => Object.entries(locations.data.value ?? {}).map(([slug, location]) => ({ slug, ...location })));
/** The menu being edited, for the part of the template that is only drawn while there is one. */
const settings = computed(() => draft.value as NavMenu);
const creating = computed(() => create.isLoading.value);
const menuName = (id: number) => list.value.find((menu) => menu.id === id)?.name ?? '';
</script>

<template>
	<PageShell>
		<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
			<PageHeader :title="__('Menus')" :description="__('The navigation menus of the site, and where the theme shows them.')">
				<template #actions>
					<Button variant="outline" icon="plus" class="fd:max-sm:min-h-11" @click="createOpen = true">{{ __('Create menu') }}</Button>
				</template>
			</PageHeader>

			<Notice v-if="menus.error.value" tone="error">{{ errorMessage(menus.error.value) }}</Notice>
			<Skeleton v-else-if="menus.isPending.value" height="12rem" rounded="card" />

			<Card v-else-if="!list.length">
				<EmptyState icon="menu" :title="__('No menus yet')" :description="__('A menu is a list of links the theme shows as navigation.')">
					<Button icon="plus" @click="createOpen = true">{{ __('Create menu') }}</Button>
				</EmptyState>
			</Card>

			<template v-else-if="draft">
				<Card>
					<div class="fd:grid fd:gap-4 fd:sm:grid-cols-2">
						<FormField :label="__('Menu to edit')">
							<Select :model-value="String(menuId)" :options="menuOptions" @update:model-value="choose" />
						</FormField>
						<FormField :label="__('Menu name')">
							<Input v-model="settings.name" />
						</FormField>
					</div>
				</Card>

				<div class="fd:grid fd:gap-6 fd:lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
					<Card :title="__('Add items')" data-testid="menu-add">
						<div class="fd:flex fd:flex-col fd:gap-4">
							<Segmented v-model="kind" :options="kinds" :label="__('What to add')" />

							<form v-if="kind === 'custom'" class="fd:flex fd:flex-col fd:gap-3" @submit.prevent="link.title.trim() && link.url.trim() && addLink()">
								<FormField :label="__('Link text')"><Input v-model="link.title" /></FormField>
								<FormField :label="__('URL')"><Input v-model="link.url" type="url" placeholder="https://" /></FormField>
								<Button type="submit" variant="outline" icon="plus" class="fd:max-sm:min-h-11" :disabled="!link.title.trim() || !link.url.trim()">{{ __('Add to menu') }}</Button>
							</form>

							<template v-else>
								<SearchBox v-model="search" :label="__('Search')" />
								<Skeleton v-if="candidates.isPending.value" :lines="4" />
								<p v-else-if="!candidates.data.value?.length" class="fd:text-theme-sm fd:text-ui-muted">{{ __('Nothing found.') }}</p>
								<ul v-else class="fd:flex fd:flex-col fd:divide-y fd:divide-ui-border">
									<li v-for="candidate in candidates.data.value" :key="`${candidate.subtype}-${candidate.id}`" class="fd:flex fd:items-center fd:justify-between fd:gap-3 fd:py-2">
										<span class="fd:min-w-0 fd:truncate fd:text-theme-sm fd:text-ui-text">{{ htmlToText(candidate.title) || __('(no title)') }}</span>
										<IconButton icon="plus" :label="sprintf(__('Add “%s” to the menu'), htmlToText(candidate.title))" variant="outline" size="sm" class="fd:max-sm:size-11" @click="addCandidate(candidate)" />
									</li>
								</ul>
							</template>
						</div>
					</Card>

					<div class="fd:flex fd:min-w-0 fd:flex-col fd:gap-6">
						<Card :title="__('Menu structure')" :description="__('Top to bottom is the order; a row set in sits under the row above it.')">
							<Skeleton v-if="items.isPending.value" :lines="4" />
							<p v-else-if="!rows.length" class="fd:text-theme-sm fd:text-ui-muted">{{ __('This menu is empty. Add items from the list beside.') }}</p>
							<ol v-else class="fd:flex fd:flex-col fd:gap-2" data-testid="menu-rows">
								<li v-for="(row, index) in rows" :key="row.key" :data-row="row.title" :data-depth="row.depth" :style="{ marginInlineStart: `${row.depth * 1.5}rem` }" class="fd:rounded-xl fd:border fd:border-ui-border">
									<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:p-2 fd:ps-3">
										<span class="fd:min-w-0 fd:flex-1 fd:basis-40">
											<span class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ row.title || __('(no label)') }}</span>
											<Badge tone="neutral">{{ kindOf(row) }}</Badge>
										</span>
										<span class="fd:flex fd:items-center fd:gap-1">
											<IconButton icon="chevron-up" :label="sprintf(__('Move “%s” up'), row.title)" size="sm" class="fd:max-sm:size-11" :disabled="!canMove(rows, index).up" @click="act(index, (list, at) => moveRow(list, at, -1))" />
											<IconButton icon="chevron-down" :label="sprintf(__('Move “%s” down'), row.title)" size="sm" class="fd:max-sm:size-11" :disabled="!canMove(rows, index).down" @click="act(index, (list, at) => moveRow(list, at, 1))" />
											<IconButton icon="chevron-left" :label="sprintf(__('Move “%s” out one level'), row.title)" size="sm" class="fd:max-sm:size-11" :disabled="!canMove(rows, index).out" @click="act(index, outdentRow)" />
											<IconButton icon="chevron-right" :label="sprintf(__('Move “%s” under the item above'), row.title)" size="sm" class="fd:max-sm:size-11" :disabled="!canMove(rows, index).in" @click="act(index, indentRow)" />
											<IconButton
												icon="edit"
												:label="sprintf(__('Edit “%s”'), row.title)"
												size="sm"
												class="fd:max-sm:size-11"
												:aria-expanded="expanded === row.key"
												@click="expanded = expanded === row.key ? '' : row.key"
											/>
										</span>
									</div>

									<div v-if="expanded === row.key" class="fd:grid fd:gap-3 fd:border-t fd:border-ui-border fd:p-3 fd:sm:grid-cols-2">
										<FormField :label="__('Navigation label')"><Input v-model="row.title" /></FormField>
										<FormField v-if="row.type === 'custom'" :label="__('URL')"><Input v-model="row.url" type="url" /></FormField>
										<FormField :label="__('Title attribute')"><Input v-model="row.attr_title" /></FormField>
										<FormField :label="__('CSS classes')"><Input v-model="row.classes" :spellcheck="false" /></FormField>
										<Checkbox :model-value="row.target === '_blank'" :label="__('Open link in a new tab')" class="fd:sm:col-span-2" @update:model-value="(on: boolean) => (row.target = on ? '_blank' : '')" />
										<NavMenuItemFields v-if="row.id" :item="row.id" class="fd:sm:col-span-2" />
										<ExtensionFieldsCard v-if="row.id" :target="{ scope: 'nav-menu-item', id: row.id }" plain class="fd:border-t fd:border-ui-border fd:pt-3 fd:sm:col-span-2" />
										<div class="fd:sm:col-span-2">
											<Button variant="outline" size="sm" icon="trash" class="fd:text-ui-danger fd:max-sm:min-h-11" @click="act(indexOf(row.key), removeRow)">{{ __('Remove from the menu') }}</Button>
										</div>
									</div>
								</li>
							</ol>
						</Card>

						<Card :title="__('Menu settings')" data-testid="menu-settings">
							<div class="fd:flex fd:flex-col fd:gap-4">
								<Checkbox v-model="settings.auto_add" :label="__('Automatically add new top-level pages to this menu')" />

								<FormField v-if="locationList.length" :label="__('Display location')" group>
									<div class="fd:flex fd:flex-col fd:gap-3">
										<Checkbox
											v-for="location in locationList"
											:key="location.slug"
											:model-value="settings.locations.includes(location.slug)"
											:label="location.description || location.name"
											:description="location.menu && location.menu !== settings.id ? sprintf(__('Currently set to: %s'), menuName(location.menu)) : ''"
											@update:model-value="(on: boolean) => toggleLocation(location.slug, on)"
										/>
									</div>
								</FormField>
								<p v-else class="fd:text-theme-sm fd:text-ui-muted">{{ __('The active theme has no menu locations: a menu is shown through a widget or a block.') }}</p>

								<AcfSections v-model="acf.draft.value" :groups="acf.groups.value" :errors="acf.errors.value" :undrawn="acf.undrawn.value" />
							</div>

							<template #footer>
								<Button variant="outline" class="fd:text-ui-danger fd:max-sm:min-h-11" icon="trash" :loading="remove.isLoading.value" @click="askThenDelete">{{ __('Delete menu') }}</Button>
								<Button icon="save" class="fd:max-sm:min-h-11" :loading="save.isLoading.value || acf.busy.value" :disabled="!dirty || !settings.name.trim()" @click="saveMenu">{{ __('Save menu') }}</Button>
							</template>
						</Card>
					</div>
				</div>
			</template>
		</div>

		<Modal v-model:open="createOpen" :title="__('Create menu')" size="sm">
			<form id="fd-create-nav-menu" @submit.prevent="newName.trim() && createMenu()">
				<FormField :label="__('Menu name')" :hint="__('Only you see it; give it a name that says where it goes.')">
					<Input v-model="newName" autofocus />
				</FormField>
			</form>

			<template #footer>
				<Button variant="outline" @click="createOpen = false">{{ __('Cancel') }}</Button>
				<Button type="submit" form="fd-create-nav-menu" :loading="creating" :disabled="!newName.trim()">{{ __('Create menu') }}</Button>
			</template>
		</Modal>
	</PageShell>
</template>
