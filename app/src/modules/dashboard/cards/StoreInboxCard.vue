<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { useNamespace } from '@/core/api';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import Button from '@/ui/Button.vue';
import CardState from './CardState.vue';

/**
 * WooCommerce's inbox: the notes it and its extensions leave for the store (updates to run, tips,
 * warnings), each with its actions and a way to dismiss it, as on WooCommerce's home screen.
 */

interface Note {
	id: number;
	title: string;
	content: string;
	type: string;
	actions: { id: number; name: string; label: string; url: string; primary: boolean }[];
}

const analytics = useNamespace('wc-analytics');
const cache = useQueryCache();
const toasts = useToasts();
const KEY = ['woo', 'inbox'];

const notes = useQuery<Note[]>({
	key: KEY,
	query: () => analytics.request('GET', 'admin/notes?status=unactioned&type=error,update,info,marketing,survey&per_page=5&orderby=date&order=desc&_fields=id,title,content,type,actions'),
});

async function dismiss(note: Note): Promise<void> {
	try {
		await analytics.request('PUT', `admin/notes/${note.id}`, { is_deleted: true });
		refreshQueries(cache, KEY);
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<CardState v-if="notes.isPending.value" state="loading" :rows="3" />
	<CardState v-else-if="notes.error.value" state="error" />
	<CardState v-else-if="!notes.data.value?.length" state="empty" icon="bell" :message="__('Nothing new from WooCommerce.')" />
	<ul v-else class="flex flex-col divide-y divide-ui-border" :aria-label="__('Store inbox')">
		<li v-for="note in notes.data.value" :key="note.id" class="flex flex-col gap-2 py-3">
			<p class="font-medium text-ui-text">{{ htmlToText(note.title) }}</p>
			<p class="line-clamp-3 text-theme-sm text-ui-muted">{{ htmlToText(note.content) }}</p>
			<div class="flex flex-wrap gap-2">
				<Button v-for="action in note.actions.filter((item) => item.url)" :key="action.id" size="sm" :variant="action.primary ? 'primary' : 'outline'" :href="action.url">
					{{ htmlToText(action.label) }}
				</Button>
				<Button size="sm" variant="ghost" :aria-label="sprintf(__('Dismiss %s'), htmlToText(note.title))" @click="dismiss(note)">{{ __('Dismiss') }}</Button>
			</div>
		</li>
	</ul>
</template>
