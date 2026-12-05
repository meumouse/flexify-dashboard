<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { useApi } from '@/core/api';
import { __, sprintf } from '@/core/i18n';
import Accordion from '@/ui/Accordion.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import SearchBox from '@/ui/SearchBox.vue';
import { siteHealthScreen, type InfoSection } from './screen';

/**
 * Site Health → Info: everything WordPress knows about the site and the server, by section, with a
 * search across all of it and the report to paste into a support request.
 *
 * The sizes of the folders take long to add up, so they are asked for after the page is drawn and
 * fill their section when they arrive.
 */

const screen = siteHealthScreen();
const toasts = useToasts();
const { wp } = useApi();

const sections = ref<InfoSection[]>(screen.sections ?? []);
const search = ref('');

/** Sections opened by hand. A search opens every section it finds something in. */
const opened = ref<string[]>([]);

function setOpen(id: string, open: boolean): void {
	opened.value = open ? [...opened.value, id] : opened.value.filter((entry) => entry !== id);
}

/** What the sizes route answers, by field: `{ size: '12 MB', debug: '…' }`. */
type Sizes = Record<string, { size?: string } | undefined>;

onMounted(async () => {
	if (!screen.sizes_url) {
		return;
	}

	try {
		const sizes = await wp.requestUrl<Sizes>('GET', screen.sizes_url);

		sections.value = sections.value.map((section) =>
			section.id === 'wp-paths-sizes' ? { ...section, fields: section.fields.map((field) => ({ ...field, value: sizes[field.id]?.size ?? field.value })) } : section,
		);
	} catch {
		// The sizes stay as WordPress printed them ("Loading…"); nothing else depends on them.
	}
});

const shown = computed(() => {
	const needle = search.value.trim().toLowerCase();

	if (!needle) {
		return sections.value;
	}

	return sections.value
		.map((section) => ({ ...section, fields: section.fields.filter((field) => `${field.label} ${field.value}`.toLowerCase().includes(needle)) }))
		.filter((section) => section.fields.length > 0);
});

async function copyReport(): Promise<void> {
	try {
		await navigator.clipboard.writeText(screen.report ?? '');
		toasts.success(__('Report copied'));
	} catch {
		toasts.error(__('The browser did not allow copying. Select the report on the classic screen instead.'));
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6" data-testid="health-info">
		<Card>
			<div class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-3">
				<p class="fd:min-w-0 fd:flex-1 fd:basis-64 fd:text-theme-sm fd:text-ui-muted">
					{{ __('The report has the configuration of the site without what is private (keys, passwords, paths of the database). It is what a support team asks for.') }}
				</p>
				<Button icon="copy" class="fd:w-full fd:sm:w-auto fd:max-sm:min-h-11" :disabled="!screen.report" @click="copyReport">{{ __('Copy the site report') }}</Button>
			</div>
		</Card>

		<SearchBox v-model="search" :label="__('Search the information')" :delay="0" class="fd:w-full fd:sm:w-96" />

		<Card v-if="!shown.length">
			<EmptyState icon="search" :title="__('Nothing found')" :description="__('Try another search.')" />
		</Card>

		<Card v-else flush>
			<div class="fd:px-4 fd:md:px-5">
				<Accordion v-for="section in shown" :key="section.id" :title="sprintf(__('%1$s (%2$d)'), section.label, section.fields.length)" :description="section.description" :open="search !== '' || opened.includes(section.id)" :data-section="section.id" @update:open="(value: boolean) => setOpen(section.id, value)">
					<dl class="fd:grid fd:gap-x-6 fd:gap-y-2 fd:sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
						<template v-for="field in section.fields" :key="field.id">
							<dt class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ field.label }}</dt>
							<dd class="fd:whitespace-pre-wrap fd:break-words fd:text-theme-sm fd:text-ui-muted fd:max-sm:mb-2">{{ field.value || '—' }}</dd>
						</template>
					</dl>
				</Accordion>
			</div>
		</Card>
	</div>
</template>
