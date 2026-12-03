<script setup lang="ts">
import { computed, ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import FormField from '@/ui/FormField.vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from '@/ui/IconButton.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import type { OrderNote } from '@/shared/woo/types';
import { useWooApi } from '../api';
import { orderKeys, useOrderNotes, useWooMutation } from '../queries';
import { formatDate, relativeDate, safeHtml } from './orderFormat';

/**
 * The notes of an order: private notes, notes sent to the customer and system entries, newest first.
 * A subscription is an order with its own notes route, named by `resource`.
 */
const props = withDefaults(defineProps<{ orderId: number; resource?: 'orders' | 'subscriptions' }>(), { resource: 'orders' });

const { wc } = useWooApi();
const confirm = useConfirm();
const toasts = useToasts();
const notesQuery = useOrderNotes(() => props.orderId, props.resource);
const content = ref('');
const toCustomer = ref(false);

const addNote = useWooMutation<OrderNote, { note: string; customer_note: boolean }>(
	(data) => wc.request<OrderNote>('POST', `${props.resource}/${props.orderId}/notes`, { ...data, added_by_user: true }),
	() => [orderKeys.notes(props.orderId)],
);
const deleteNote = useWooMutation<unknown, number>((id) => wc.request('DELETE', `${props.resource}/${props.orderId}/notes/${id}?force=true`), () => [orderKeys.notes(props.orderId)]);

const notes = computed(() => notesQuery.data.value ?? []);

function tone(note: OrderNote): { icon: string; classes: string; label: string } {
	if (note.customer_note) {
		return { icon: 'envelope', classes: 'bg-(--fd-ui-badge-info-bg) text-(--fd-ui-badge-info-text)', label: __('Note to customer') };
	}

	if (note.added_by_user) {
		return { icon: 'user', classes: 'bg-ui-primary/10 text-ui-primary', label: __('Private note') };
	}

	return { icon: 'bolt', classes: 'bg-ui-surface-muted text-ui-muted', label: __('System') };
}

async function submit(): Promise<void> {
	if (!content.value.trim()) {
		return;
	}

	await addNote.mutateAsync({ note: content.value, customer_note: toCustomer.value });
	toasts.success(toCustomer.value ? __('Note sent to customer') : __('Note added'));
	content.value = '';
	toCustomer.value = false;
}

async function remove(note: OrderNote): Promise<void> {
	if (await confirm({ title: __('Delete note?'), message: __('This note will be permanently removed from the order.'), confirmLabel: __('Delete'), danger: true })) {
		await deleteNote.mutateAsync(note.id);
		toasts.success(__('Note deleted'));
	}
}
</script>

<template>
	<Card :title="__('Order notes')">
		<form class="mb-6 flex flex-col gap-3" @submit.prevent="submit">
			<FormField :label="__('Note')">
				<Textarea v-model="content" :rows="3" :placeholder="__('Add a note about this order…')" />
			</FormField>
			<div class="flex flex-wrap items-center justify-between gap-3">
				<FormField :label="__('Send to customer')" inline><Switch v-model="toCustomer" /></FormField>
				<Button type="submit" :loading="addNote.isLoading.value" :disabled="!content.trim()">{{ toCustomer ? __('Send note') : __('Add note') }}</Button>
			</div>
		</form>

		<Skeleton v-if="notesQuery.isPending.value" :lines="3" height="2.5rem" />
		<p v-else-if="!notes.length" class="text-center text-theme-sm text-ui-muted">{{ __('No notes yet.') }}</p>
		<ol v-else class="flex flex-col gap-5" :aria-label="__('Order notes')">
			<li v-for="note in notes" :key="note.id" class="flex gap-3">
				<span :class="['flex size-8 shrink-0 items-center justify-center rounded-full', tone(note).classes]">
					<Icon :icon="tone(note).icon" :size="16" :label="tone(note).label" />
				</span>
				<div class="min-w-0 flex-1">
					<!-- Note HTML comes from WooCommerce and extensions; `safeHtml` keeps only formatting and safe links. -->
					<div class="fd-note-content break-words text-theme-sm text-ui-text [&_a]:text-ui-primary [&_a]:underline [&_p]:m-0" v-html="safeHtml(note.note)" />
					<p class="mt-1 text-theme-xs text-ui-muted">
						<time :datetime="note.date_created" :title="formatDate(note.date_created, true)">{{ relativeDate(note.date_created) }}</time>
						<template v-if="note.author && note.author !== 'system'"> · {{ note.author }}</template>
					</p>
				</div>
				<IconButton icon="trash" :label="__('Delete note')" @click="remove(note)" />
			</li>
		</ol>
	</Card>
</template>
