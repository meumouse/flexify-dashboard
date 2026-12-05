<script setup lang="ts">
import { computed, ref } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { debounce } from '@/core/tasks';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Spinner from '@/ui/Spinner.vue';
import Icon from '@/ui/icons/Icon.vue';
import { useAcfChoices } from './api';
import { useAcfContext } from './context';
import type { AcfChoice, AcfField, AcfValue } from './types';

/**
 * Choose what a field points at — posts, pages, terms, users: the chosen ones as removable chips,
 * and a search that adds more. A field that holds one keeps only the last one chosen.
 *
 * The choices are asked from the server a page at a time, narrowed the way the field's own list
 * is on the classic screen: a site can have thousands of posts, so there is no list to scroll.
 */

const model = defineModel<AcfValue>({ default: '' });

const props = defineProps<{ field: AcfField }>();

const form = useAcfContext();

const root = ref<HTMLElement | null>(null);
const open = ref(false);
const text = ref('');
const search = ref('');
const setSearch = debounce((value: string) => (search.value = value.trim()), 300);

const many = computed(() => props.field.many === true);
const values = computed(() => (Array.isArray(model.value) ? model.value : typeof model.value === 'string' && model.value !== '' ? [model.value] : []));
const chosen = computed(() => values.value.map((value) => form.refOf(props.field.key, value) ?? { value, label: `#${value}` }));

/** How many a relationship takes; 0 for any number. */
const limit = computed(() => (many.value ? Number(props.field.max) || 0 : 0));
const full = computed(() => limit.value > 0 && values.value.length >= limit.value);

const found = useAcfChoices(
	() => form.target(),
	() => props.field.key,
	search,
	() => open.value && !full.value,
);

const results = computed(() => (found.data.value?.items ?? []).filter((item) => !values.value.includes(item.value)));

function onInput(value: string | number): void {
	text.value = String(value);
	setSearch(text.value);
}

function add(item: AcfChoice): void {
	form.remember(props.field.key, { value: item.value, label: item.label, meta: item.group });

	if (many.value) {
		model.value = [...values.value, item.value];

		return;
	}

	model.value = item.value;
	open.value = false;
}

function remove(value: string): void {
	model.value = many.value ? values.value.filter((item) => item !== value) : '';
}

/** The list closes when the focus leaves the control, not when it moves inside it. */
function onFocusOut(event: FocusEvent): void {
	if (!root.value?.contains(event.relatedTarget as Node | null)) {
		open.value = false;
	}
}
</script>

<template>
	<div ref="root" class="fd:flex fd:flex-col fd:gap-2" data-fd-component="acf-choice-picker" @focusin="open = true" @focusout="onFocusOut">
		<ul v-if="chosen.length" class="fd:flex fd:flex-wrap fd:gap-2" :aria-label="field.label">
			<li v-for="item in chosen" :key="item.value" class="fd:inline-flex fd:max-w-full fd:items-center fd:gap-1 fd:rounded-lg fd:border fd:border-ui-border fd:bg-ui-surface-muted fd:py-0.5 fd:ps-2.5 fd:pe-0.5 fd:text-theme-sm fd:text-ui-text">
				<span class="fd:truncate">{{ item.label }}</span>
				<IconButton icon="x" :label="sprintf(__('Remove %s'), item.label)" size="sm" :tooltip="false" :disabled="field.disabled" @click="remove(item.value)" />
			</li>
		</ul>

		<p v-if="full" class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(/* translators: %d: number of items */ __('This field takes up to %d.'), limit) }}</p>
		<Input v-else :model-value="text" type="search" icon="search" :placeholder="__('Search…')" :aria-label="sprintf(/* translators: %s: name of a field */ __('Add to %s'), field.label)" :disabled="field.disabled" autocomplete="off" @update:model-value="onInput" />

		<template v-if="open && !full">
			<ul v-if="results.length" class="fd:relative fd:flex fd:max-h-64 fd:flex-col fd:overflow-y-auto fd:rounded-xl fd:border fd:border-ui-border fd:p-1" :aria-label="__('Choices')">
				<li v-for="item in results" :key="item.value">
					<button
						type="button"
						class="fd:flex fd:min-h-10 fd:w-full fd:items-center fd:gap-2 fd:rounded-lg fd:px-2 fd:text-start fd:text-theme-sm fd:text-ui-text fd:transition-colors fd:hover:bg-ui-surface-muted fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary"
						@click="add(item)"
					>
						<Icon icon="plus" :size="16" class="fd:shrink-0 fd:text-ui-muted" />
						<span class="fd:min-w-0 fd:flex-1 fd:truncate">{{ item.label }}</span>
						<span v-if="item.group" class="fd:shrink-0 fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ item.group }}</span>
					</button>
				</li>
			</ul>
			<Spinner v-else-if="found.isLoading.value" :size="18" />
			<p v-else-if="found.data.value" class="fd:text-theme-xs fd:text-ui-muted">{{ __('Nothing found.') }}</p>
			<p v-if="results.length && found.data.value?.more" class="fd:text-theme-xs fd:text-ui-muted">{{ __('There are more: type to narrow them down.') }}</p>
		</template>
	</div>
</template>
