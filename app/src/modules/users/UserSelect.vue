<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed, ref } from 'vue';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import Select from '@/ui/Select.vue';
import SearchBox from '@/ui/SearchBox.vue';

/**
 * One person of the site, picked by name.
 *
 * The first hundred users are listed and searched in place. A site with more than that gets a
 * search box that asks the server, since nobody scrolls a list of thousands.
 */

const model = defineModel<number | null>({ default: null });

withDefaults(defineProps<{ placeholder?: string; ariaLabel?: string }>(), { placeholder: undefined, ariaLabel: undefined });

const { wp } = useApi();
const search = ref('');

const users = useQuery({
	key: () => ['user-picker', search.value],
	staleTime: 60_000,
	query: () => wp.requestPage<{ id: number; name: string; slug: string }>(`users${query({ per_page: 100, orderby: 'name', search: search.value, _fields: 'id,name,slug' })}`),
});

const options = computed(() => (users.data.value?.items ?? []).map((user) => ({ value: String(user.id), label: htmlToText(user.name), meta: user.slug })));
const many = computed(() => (users.data.value?.total ?? 0) > 100 || search.value !== '');

const value = computed({
	get: () => (model.value ? String(model.value) : ''),
	set: (id: string) => (model.value = id ? Number(id) : null),
});
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-2">
		<SearchBox v-if="many" v-model="search" :label="__('Find a user')" />
		<Select v-model="value" :options="options" :placeholder="placeholder" :aria-label="ariaLabel" searchable />
	</div>
</template>
