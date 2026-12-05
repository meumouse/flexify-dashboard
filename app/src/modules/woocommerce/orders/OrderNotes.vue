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
		return { icon: 'envelope', classes: 'fd:bg-(--fd-ui-badge-info-bg) fd:text-(--fd-ui-badge-info-text)', label: __('Note to customer') };
	}

	if (note.added_by_user) {
		return { icon: 'user', classes: 'fd:bg-ui-primary/10 fd:text-ui-primary', label: __('Private note') };
	}

	return { icon: 'bolt', classes: 'fd:bg-ui-surface-muted fd:text-ui-muted', label: __('System') };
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
		<form class="fd:mb-6 fd:flex fd:flex-col fd:gap-3" @submit.prevent="submit">
			<FormField :label="__('Note')">
				<Textarea v-model="content" :rows="3" :placeholder="__('Add a note about this order…')" />
			</FormField>
			<div class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-3">
				<FormField :label="__('Send to customer')" inline><Switch v-model="toCustomer" /></FormField>
				<Button type="submit" :loading="addNote.isLoading.value" :disabled="!content.trim()">{{ toCustomer ? __('Send note') : __('Add note') }}</Button>
			</div>
		</form>

		<Skeleton v-if="notesQuery.isPending.value" :lines="3" height="2.5rem" />
		<p v-else-if="!notes.length" class="fd:text-center fd:text-theme-sm fd:text-ui-muted">{{ __('No notes yet.') }}</p>
		<ol v-else class="fd:flex fd:flex-col fd:gap-5" :aria-label="__('Order notes')">
			<li v-for="note in notes" :key="note.id" class="fd:flex fd:gap-3">
				<span :class="['fd:flex fd:size-8 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-full', tone(note).classes]">
					<Icon :icon="tone(note).icon" :size="16" :label="tone(note).label" />
				</span>
				<div class="fd:min-w-0 fd:flex-1">
					<!-- Note HTML comes from WooCommerce and extensions; `safeHtml` keeps only formatting and safe links. -->
					<div class="fd-note-content fd:break-words fd:text-theme-sm fd:text-ui-text fd:[&_a]:text-ui-primary fd:[&_a]:underline fd:[&_p]:m-0" v-html="safeHtml(note.note)" />
					<p class="fd:mt-1 fd:text-theme-xs fd:text-ui-muted">
						<time :datetime="note.date_created" :title="formatDate(note.date_created, true)">{{ relativeDate(note.date_created) }}</time>
						<template v-if="note.author && note.author !== 'system'"> · {{ note.author }}</template>
					</p>
				</div>
				<IconButton icon="trash" :label="__('Delete note')" @click="remove(note)" />
			</li>
		</ol>
	</Card>
</template>
