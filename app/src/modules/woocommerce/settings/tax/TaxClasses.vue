<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Link from '@/ui/Link.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { useWooApi } from '../../api';
import { useStoreSettings } from '../store';

/**
 * Tax classes: the standard rates plus the classes products can be put in (reduced, zero). Each
 * class has its own rates section; adding one adds the section after the page reloads.
 */

interface TaxClass {
	slug: string;
	name: string;
}

const { wc } = useWooApi();
const cache = useQueryCache();
const confirm = useConfirm();
const toasts = useToasts();
const settings = useStoreSettings();
const KEY = ['woo', 'tax-classes'];

const classes = useQuery<TaxClass[]>({ key: KEY, query: () => wc.request('GET', 'taxes/classes') });
const name = ref('');
const busy = ref(false);

/** The rates section of a class, as the page lists it. */
const ratesUrl = (slug: string) => settings.boot.sections.find((section) => section.id === slug)?.url ?? '';

async function add(): Promise<void> {
	if (!name.value.trim()) {
		return;
	}

	busy.value = true;

	try {
		await wc.request('POST', 'taxes/classes', { name: name.value.trim() });
		name.value = '';
		refreshQueries(cache, KEY);
		toasts.success(__('Tax class added'));
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		busy.value = false;
	}
}

async function remove(item: TaxClass): Promise<void> {
	const confirmed = await confirm({
		title: sprintf(__('Delete the tax class “%s”?'), item.name),
		message: __('Its rates are deleted, and products in it go back to the standard rate.'),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (!confirmed) {
		return;
	}

	try {
		await wc.request('DELETE', `taxes/classes/${item.slug}?force=true`);
		refreshQueries(cache, KEY);
		toasts.success(__('Tax class deleted'));
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<Card :title="__('Tax classes')" :description="__('Products are taxed by the rates of their class. The standard class always exists.')">
		<Skeleton v-if="classes.isPending.value" height="6rem" />
		<ul v-else class="fd:divide-y fd:divide-ui-border" :aria-label="__('Tax classes')">
			<li v-for="item in classes.data.value" :key="item.slug" class="fd:flex fd:items-center fd:gap-3 fd:py-2.5">
				<span class="fd:min-w-0 fd:flex-1 fd:truncate fd:font-medium fd:text-ui-text">{{ item.name }}</span>
				<Link v-if="ratesUrl(item.slug)" :href="ratesUrl(item.slug)">{{ __('Rates') }}</Link>
				<IconButton v-if="item.slug !== 'standard'" icon="trash" variant="ghost" :label="sprintf(__('Delete %s'), item.name)" @click="remove(item)" />
			</li>
		</ul>
		<form class="fd:mt-4 fd:flex fd:flex-col fd:gap-2 fd:sm:flex-row fd:sm:items-end" novalidate @submit.prevent="add">
			<FormField :label="__('New tax class')" class="fd:w-full fd:sm:flex-1"><Input v-model="name" /></FormField>
			<Button type="submit" icon="plus" variant="outline" :loading="busy" :disabled="!name.trim()">{{ __('Add tax class') }}</Button>
		</form>
	</Card>
</template>
