<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import { useMediaQuery } from '@/composables/useMediaQuery';
import { readAdminMenu } from '@/shared/menu/read';
import type { MenuItem, MenuItemSettings, SubMenuItem } from '@/shared/menu/types';
import MenuIcon from '@/shell/MenuIcon.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Switch from '@/ui/Switch.vue';
import Icon from '@/ui/icons/Icon.vue';
import UserPicker from '@/modules/users/UserPicker.vue';
import { useRoles } from '@/modules/users/api';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
import IconPicker from './IconPicker.vue';
import { useMenu, useMenuMutations, type CustomMenu } from './api';
import { audienceFromSettings, settingsFromAudience, type Audience } from './audience';
import { findItem, idAt, moveItem, newCustomChild, newCustomItem, removeItem, restoreMissing, updateItem, type Where } from './menuEdits';

/**
 * Building one menu: the items on one side, what the chosen one says on the other, and who the
 * whole menu is for. On a phone the parts stack, and choosing an item brings its card into view.
 */
const route = useRoute();
const router = useRouter();
const confirm = useConfirm();
const narrow = useMediaQuery('(max-width: 1023px)');
const id = computed(() => Number(route.params.id) || null);
const menu = useMenu(id);
const roles = useRoles();
const { save, remove } = useMenuMutations();

// What the site's own menu looks like now, from the JSON the admin page prints.
const native = readAdminMenu();

const title = ref('');
const published = ref(false);
const items = ref<MenuItem[]>([]);
const audience = ref<Audience>(audienceFromSettings(null));
const selected = ref<string | null>(null);
const loaded = ref(false);
const baseline = ref('');
const chosenCard = ref<InstanceType<typeof Card> | null>(null);

const snapshot = () => JSON.stringify([title.value, published.value, items.value, audience.value]);

function load(data: CustomMenu): void {
	title.value = data.title.raw ?? htmlToText(data.title.rendered);
	published.value = data.status === 'publish';
	// What the site gained since the menu was made (a plugin installed later) is put back in place.
	items.value = restoreMissing(data.meta?.menu_items ?? [], native);
	audience.value = audienceFromSettings(data.meta?.menu_settings);
	baseline.value = snapshot();
	loaded.value = true;
}

watch(
	() => menu.data.value,
	(data) => {
		if (data && !loaded.value) {
			load(data);
		}
	},
	{ immediate: true },
);

const dirty = computed(() => loaded.value && snapshot() !== baseline.value);

useUnsavedChanges(dirty, { confirmRouteLeave: false });

const where = computed<Where | null>(() => (selected.value ? findItem(items.value, selected.value) : null));
const current = computed<(MenuItem & SubMenuItem) | null>(() => {
	const at = where.value;

	if (!at) {
		return null;
	}

	return (at.child === null ? items.value[at.parent] : items.value[at.parent]?.submenu?.[at.child]) as (MenuItem & SubMenuItem) | null;
});
const isSeparator = computed(() => current.value?.type === 'separator');

const labelOf = (item: { name?: string; settings?: MenuItemSettings }) => htmlToText(item.settings?.name || item.name || '');

function change(patch: Partial<MenuItem & SubMenuItem>): void {
	if (where.value) {
		items.value = updateItem(items.value, where.value, patch);
	}
}

function changeSettings(patch: MenuItemSettings): void {
	if (current.value) {
		change({ settings: { ...current.value.settings, ...patch } });
	}
}

async function select(itemId: string): Promise<void> {
	selected.value = itemId;

	if (narrow.value) {
		await nextTick();
		(chosenCard.value?.$el as HTMLElement | undefined)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
	}
}

function move(direction: -1 | 1): void {
	const at = where.value;

	if (!at) {
		return;
	}

	const next = moveItem(items.value, at, direction);

	items.value = next;
	selected.value = idAt(next, at.child === null ? { parent: at.parent + direction, child: null } : { parent: at.parent, child: at.child + direction }) ?? selected.value;
}

function addLink(): void {
	const item = newCustomItem();

	items.value = [item, ...items.value];
	select(item.id);
}

function addChild(): void {
	const at = where.value;

	if (at && at.child === null) {
		const child = newCustomChild();

		items.value = updateItem(items.value, at, { submenu: [...(items.value[at.parent].submenu ?? []), child] });
		select(child.id);
	}
}

function removeSelected(): void {
	if (where.value) {
		items.value = removeItem(items.value, where.value);
		selected.value = null;
	}
}

function toggleRole(slug: string, checked: boolean): void {
	const list = audience.value.roles;

	audience.value = { ...audience.value, roles: checked ? [...list, slug] : list.filter((item) => item !== slug) };
}

async function submit(): Promise<void> {
	if (!id.value) {
		return;
	}

	try {
		const saved = await save.mutateAsync({
			id: id.value,
			data: {
				title: title.value,
				status: published.value ? 'publish' : 'draft',
				meta: { menu_items: items.value, menu_settings: settingsFromAudience(audience.value) },
			},
		});

		// The server tidies what it stores; what it answers is the new starting point.
		load(saved);
	} catch {
		// The mutation already said what went wrong.
	}
}

async function askThenDelete(): Promise<void> {
	const confirmed = await confirm({
		title: __('Delete this menu?'),
		message: __('The people it applied to go back to the menu WordPress builds.'),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (confirmed && id.value) {
		try {
			await remove.mutateAsync(id.value);
			baseline.value = snapshot();
			router.push('/');
		} catch {
			// The mutation already said what went wrong.
		}
	}
}

const rowClass = (itemId: string, hidden?: boolean) => [
	'flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-start text-theme-sm transition-colors focus-visible:outline-2 focus-visible:outline-ui-primary',
	selected.value === itemId ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300' : 'text-ui-text hover:bg-ui-surface-muted',
	hidden ? 'opacity-50' : '',
];
</script>

<template>
	<template v-if="!loaded">
		<Card v-if="menu.error.value">
			<p class="text-theme-sm text-ui-muted">{{ __('This menu could not be loaded.') }}</p>
		</Card>
		<template v-else>
			<span class="sr-only" role="status">{{ __('Loading the menu') }}</span>
			<Skeleton height="2.5rem" width="16rem" />
			<Skeleton height="24rem" rounded="card" class="mt-4" />
		</template>
	</template>

	<template v-else>
		<PageHeader :title="title || __('(No title)')" back @back="router.push('/')">
			<template #actions>
				<Button variant="outline" icon="trash" class="w-full text-ui-danger sm:w-auto" :loading="remove.isLoading.value" @click="askThenDelete">{{ __('Delete') }}</Button>
				<Button icon="save" class="w-full sm:w-auto" :loading="save.isLoading.value" :disabled="!dirty" @click="submit">{{ __('Save') }}</Button>
			</template>
		</PageHeader>

		<div class="mt-6 grid gap-6 lg:grid-cols-3">
			<Card flush :title="__('Items')" class="self-start lg:row-span-3">
				<template #actions>
					<IconButton icon="chevron-up" :label="__('Move up')" size="sm" :disabled="!where" @click="move(-1)" />
					<IconButton icon="chevron-down" :label="__('Move down')" size="sm" :disabled="!where" @click="move(1)" />
					<IconButton icon="plus" :label="__('Add a link')" size="sm" @click="addLink" />
				</template>

				<ul class="flex max-h-[40rem] flex-col gap-0.5 overflow-y-auto border-t border-ui-border p-2" :aria-label="__('Items of this menu')">
					<li v-for="item in items" :key="item.id">
						<!-- WordPress separates groups with an entry that is only a line; given a name, it is the heading of the group below. -->
						<button v-if="item.type === 'separator'" type="button" :class="rowClass(item.id, item.settings?.hidden)" :aria-current="selected === item.id || undefined" @click="select(item.id)">
							<span v-if="item.settings?.name" class="min-w-0 flex-1 truncate text-theme-xs font-medium uppercase tracking-wide text-ui-muted">{{ item.settings.name }}</span>
							<span v-else class="block h-px flex-1 bg-ui-border" aria-hidden="true" />
							<span class="sr-only">{{ __('Separator') }}</span>
						</button>
						<button v-else type="button" :class="rowClass(item.id, item.settings?.hidden)" :aria-current="selected === item.id || undefined" @click="select(item.id)">
							<Icon v-if="item.settings?.hidden" icon="eye-slash" :size="18" class="shrink-0 text-ui-muted" />
							<Icon v-else-if="item.custom && !item.settings?.icon" icon="link" :size="18" class="shrink-0 text-ui-muted" />
							<span v-else class="flex size-6 shrink-0 items-center justify-center text-ui-muted"><MenuIcon :item="item" /></span>
							<span class="min-w-0 flex-1 truncate">{{ labelOf(item) || __('(No label)') }}</span>
							<span v-if="item.submenu?.length" class="shrink-0 text-theme-xs text-ui-muted">{{ item.submenu.length }}</span>
						</button>

						<ul v-if="item.submenu?.length" class="mt-0.5 flex flex-col gap-0.5 ps-6">
							<li v-for="entry in item.submenu" :key="entry.id">
								<button type="button" :class="rowClass(entry.id, entry.settings?.hidden)" :aria-current="selected === entry.id || undefined" @click="select(entry.id)">
									<Icon v-if="entry.settings?.hidden" icon="eye-slash" :size="16" class="shrink-0 text-ui-muted" />
									<span class="min-w-0 flex-1 truncate">{{ labelOf(entry) || __('(No label)') }}</span>
								</button>
							</li>
						</ul>
					</li>
				</ul>
			</Card>

			<Card :title="__('Menu')" class="lg:col-span-2">
				<div class="flex flex-col gap-4">
					<FormField :label="__('Name')" :hint="__('Only you see this; it is how you tell your menus apart.')">
						<Input v-model="title" />
					</FormField>
					<FormField :label="__('Use this menu')" :hint="__('A draft is kept but shown to nobody.')" inline>
						<Switch v-model="published" />
					</FormField>
				</div>
			</Card>

			<Card v-if="current && isSeparator" ref="chosenCard" :title="__('Separator')" class="scroll-mt-24 lg:col-span-2">
				<div class="flex flex-col gap-4">
					<FormField :label="__('Group heading')" :hint="__('Empty draws a line. A name turns the line into the heading of the items below it.')">
						<Input :model-value="current.settings?.name ?? ''" @update:model-value="(value) => changeSettings({ name: String(value) })" />
					</FormField>
					<FormField :label="__('Hide this separator')" inline>
						<Switch :model-value="Boolean(current.settings?.hidden)" @update:model-value="(hidden: boolean) => changeSettings({ hidden })" />
					</FormField>
					<div class="border-t border-ui-border pt-4">
						<Button variant="ghost" size="sm" icon="trash" class="text-ui-danger" @click="removeSelected">{{ __('Remove from this menu') }}</Button>
					</div>
				</div>
			</Card>

			<Card v-else-if="current" ref="chosenCard" :title="__('Chosen item')" class="scroll-mt-24 lg:col-span-2">
				<div class="flex flex-col gap-4">
					<FormField :label="__('Label')" :hint="current.custom ? '' : sprintf(__('WordPress calls it %s.'), htmlToText(current.name ?? ''))">
						<Input :model-value="current.settings?.name ?? htmlToText(current.name ?? '')" @update:model-value="(value) => changeSettings({ name: String(value) })" />
					</FormField>

					<FormField v-if="current.custom" :label="__('Address')">
						<Input :model-value="current.url ?? ''" type="url" @update:model-value="(value) => change({ url: String(value) })" />
					</FormField>

					<FormField v-if="where?.child === null" :label="__('Icon')" group>
						<IconPicker :model-value="current.settings?.icon ?? ''" :item-label="labelOf(current) || __('(No label)')" @update:model-value="(icon: string) => changeSettings({ icon })" />
					</FormField>

					<FormField :label="__('Hide this item')" inline>
						<Switch :model-value="Boolean(current.settings?.hidden)" @update:model-value="(hidden: boolean) => changeSettings({ hidden })" />
					</FormField>
					<FormField :label="__('Open in a new tab')" inline>
						<Switch :model-value="Boolean(current.settings?.open_new)" @update:model-value="(open_new: boolean) => changeSettings({ open_new })" />
					</FormField>

					<div class="flex flex-wrap items-center gap-2 border-t border-ui-border pt-4">
						<Button v-if="where?.child === null" variant="outline" size="sm" icon="arrow-right" @click="addChild">{{ __('Add a link under it') }}</Button>
						<Button variant="ghost" size="sm" icon="undo" @click="change({ settings: {} })">{{ __('Undo my changes to it') }}</Button>
						<Button variant="ghost" size="sm" icon="trash" class="text-ui-danger" @click="removeSelected">{{ __('Remove from this menu') }}</Button>
					</div>
				</div>
			</Card>

			<Card v-else class="lg:col-span-2">
				<p class="py-6 text-center text-theme-sm text-ui-muted">{{ __('Choose an item to change it.') }}</p>
			</Card>

			<Card :title="__('Who gets this menu')" class="lg:col-span-2">
				<div class="flex flex-col gap-5">
					<FormField :label="__('Everyone on this site')" inline>
						<Switch :model-value="audience.everyone" @update:model-value="(everyone: boolean) => (audience = { ...audience, everyone })" />
					</FormField>

					<template v-if="!audience.everyone">
						<FormField :label="__('Roles')" group>
							<div class="flex flex-wrap gap-x-4 gap-y-2">
								<Checkbox
									v-for="role in roles.data.value ?? []"
									:key="role.slug"
									:model-value="audience.roles.includes(role.slug)"
									:label="role.name"
									@update:model-value="(checked: boolean) => toggleRole(role.slug, checked)"
								/>
							</div>
						</FormField>

						<div class="grid gap-4 sm:grid-cols-2">
							<FormField :label="__('Also these people')" group>
								<UserPicker v-model="audience.includeUsers" :label="__('Also these people')" :placeholder="__('Nobody in particular')" />
							</FormField>
							<FormField :label="__('Except these people')" group>
								<UserPicker v-model="audience.excludeUsers" :label="__('Except these people')" :placeholder="__('Nobody excluded')" />
							</FormField>
						</div>
					</template>

					<Notice tone="info" :title="__('A saved menu reaches people when the cache turns over.')">
						{{ __('Use “Apply to everyone now” on the menu list to make it immediate.') }}
					</Notice>
				</div>
			</Card>
		</div>
	</template>
</template>
