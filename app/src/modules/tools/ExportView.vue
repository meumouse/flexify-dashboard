<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { __ } from '@/core/i18n';
import { exportUrl, isRangeInverted } from '@/shared/wp/exportUrl';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import FormField from '@/ui/FormField.vue';
import RadioGroup from '@/ui/RadioGroup.vue';
import Select from '@/ui/Select.vue';
import { toolsScreen } from './screen';

/**
 * Tools → Export: choose what goes into the file and download it. The file is WordPress's own (WXR),
 * built by `export.php` from the filters in the address; this screen only assembles that address.
 */

const screen = toolsScreen();
const types = screen.types ?? [];

const form = reactive({ content: 'all', category: '', author: '', start: '', end: '', status: '' });

// Filters of one kind mean nothing to another: a change of kind starts them over.
watch(
	() => form.content,
	() => Object.assign(form, { category: '', author: '', start: '', end: '', status: '' }),
);

const type = computed(() => types.find((entry) => entry.value === form.content));
const has = (filter: string) => type.value?.filters.includes(filter) ?? false;
const all = { value: '', label: __('All') };
const any = { value: '', label: __('Any') };

const months = computed(() => [any, ...(type.value?.months ?? [])]);
const inverted = computed(() => isRangeInverted(form.start, form.end));
const url = computed(() => exportUrl(screen.download_url ?? '', form));
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6" data-testid="export">
		<Card :title="__('What to export')" :description="__('The file has posts, pages, comments, custom fields, categories and tags, in the format another WordPress site imports.')">
			<FormField :label="__('Content')" group>
				<RadioGroup v-model="form.content" :options="types.map((entry) => ({ value: entry.value, label: entry.label }))" />
			</FormField>
		</Card>

		<Card v-if="type?.filters.length" :title="__('Narrow it down')" data-testid="export-filters">
			<div class="fd:grid fd:gap-4 fd:sm:grid-cols-2">
				<FormField v-if="has('category')" :label="__('Category')">
					<Select v-model="form.category" :options="[all, ...(screen.categories ?? [])]" />
				</FormField>
				<FormField v-if="has('author')" :label="__('Author')">
					<Select v-model="form.author" :options="[all, ...(type?.authors ?? [])]" />
				</FormField>
				<FormField v-if="has('dates')" :label="__('From')">
					<Select v-model="form.start" :options="months" />
				</FormField>
				<FormField v-if="has('dates')" :label="__('Until')" :error="inverted ? __('The end comes before the start.') : ''">
					<Select v-model="form.end" :options="months" />
				</FormField>
				<FormField v-if="has('status')" :label="__('Status')">
					<Select v-model="form.status" :options="[all, ...(screen.statuses ?? [])]" />
				</FormField>
			</div>
		</Card>

		<Card>
			<div class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-3">
				<p class="fd:min-w-0 fd:flex-1 fd:basis-64 fd:text-theme-sm fd:text-ui-muted">{{ __('WordPress builds the file when you ask for it; a large site takes a moment.') }}</p>
				<!-- A link, not a request: the browser saves what `export.php` answers. -->
				<Button icon="arrow-down" class="fd:w-full fd:sm:w-auto fd:max-sm:min-h-11" :href="inverted ? undefined : url" :disabled="inverted" data-testid="export-download">{{ __('Download export file') }}</Button>
			</div>
		</Card>
	</div>
</template>
