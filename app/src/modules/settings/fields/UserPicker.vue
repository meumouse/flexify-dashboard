<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed, ref } from 'vue';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { __, sprintf } from '@/core/i18n';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Icon from '@/ui/icons/Icon.vue';
import { debounce } from '@/modules/users/useRouteFilters';

/**
 * Choose some of the people with an account: the chosen ones as removable chips, and a search that
 * adds more. Stores user ids, which is what the settings and the menu audience keep.
 *
 * Users are searched on the server: a site can have thousands, so there is no list to scroll.
 */
const props = withDefaults(
	defineProps<{
		/** Accessible name of the group and its search box. */
		label: string;
		/** Said when nobody is chosen. */
		placeholder?: string;
	}>(),
	{ placeholder: '' },
);

const model = defineModel<number[]>({ default: () => [] });

interface PickedUser {
	id: number;
	name: string;
	slug?: string;
}

const { wp } = useApi();
const text = ref('');
const search = ref('');
const setSearch = debounce((value: string) => (search.value = value.trim()), 300);

// The chips need names, and the ids are all the setting keeps.
const known = useQuery({
	key: () => ['user-multi-picker', 'chosen', [...model.value].sort((a, b) => a - b).join(',')],
	enabled: () => model.value.length > 0,
	staleTime: 300_000,
	query: ({ signal }) => wp.request<PickedUser[]>('GET', `users${query({ include: model.value, per_page: 100, _fields: 'id,name,slug' })}`, undefined, { signal }),
});

const found = useQuery({
	key: () => ['user-multi-picker', 'search', search.value],
	enabled: () => search.value.length > 0,
	query: ({ signal }) => wp.request<PickedUser[]>('GET', `users${query({ search: search.value, per_page: 8, _fields: 'id,name,slug' })}`, undefined, { signal }),
});

const chosen = computed(() =>
	model.value.map((id) => known.data.value?.find((user) => user.id === id) ?? { id, name: sprintf(__('User #%d'), id) }),
);

const results = computed(() => (search.value ? (found.data.value ?? []).filter((user) => !model.value.includes(user.id)) : []));

function onInput(value: string | number): void {
	text.value = String(value);
	setSearch(text.value);
}

function add(user: PickedUser): void {
	model.value = [...model.value, user.id];
}

function remove(id: number): void {
	model.value = model.value.filter((item) => item !== id);
}
</script>

<template>
	<div class="flex flex-col gap-2" data-fd-component="user-picker">
		<ul v-if="chosen.length" class="flex flex-wrap gap-2" :aria-label="props.label">
			<li v-for="user in chosen" :key="user.id" class="inline-flex max-w-full items-center gap-1 rounded-lg border border-ui-border bg-ui-surface-muted py-0.5 ps-2.5 pe-0.5 text-theme-sm text-ui-text">
				<span class="truncate">{{ user.name }}</span>
				<IconButton icon="x" :label="sprintf(__('Remove %s'), user.name)" size="sm" :tooltip="false" @click="remove(user.id)" />
			</li>
		</ul>
		<p v-else-if="placeholder" class="text-theme-xs text-ui-muted">{{ placeholder }}</p>

		<Input :model-value="text" type="search" icon="search" :placeholder="__('Search people')" :aria-label="sprintf(__('Add to %s'), props.label)" autocomplete="off" @update:model-value="onInput" />

		<ul v-if="results.length" class="flex flex-col rounded-xl border border-ui-border p-1" :aria-label="__('People found')">
			<li v-for="user in results" :key="user.id">
				<button
					type="button"
					class="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-start text-theme-sm text-ui-text transition-colors hover:bg-ui-surface-muted focus-visible:outline-2 focus-visible:outline-ui-primary"
					@click="add(user)"
				>
					<Icon icon="plus" :size="16" class="text-ui-muted" />
					<span class="min-w-0 flex-1 truncate">{{ user.name }}</span>
					<span v-if="user.slug" class="truncate text-theme-xs text-ui-muted">{{ user.slug }}</span>
				</button>
			</li>
		</ul>
		<p v-else-if="search && !found.isLoading.value && found.data.value" class="text-theme-xs text-ui-muted">{{ __('Nobody found.') }}</p>
	</div>
</template>
