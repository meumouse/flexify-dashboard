<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Badge, { type BadgeTone } from '@/ui/Badge.vue';
import Dropdown from '@/ui/Dropdown.vue';
import type { PostRow, PostStatus } from './types';

/**
 * The status of a post as a badge that is also the way to change it, when the post can be edited and
 * the page printed the statuses of its type.
 */
const props = defineProps<{ post: PostRow; statuses: PostStatus[] }>();

const emit = defineEmits<{ change: [status: string] }>();

const TONES: Record<string, BadgeTone> = { publish: 'success', future: 'info', pending: 'warning', trash: 'danger', draft: 'neutral', private: 'neutral' };

const current = computed(() => props.post.status ?? { value: props.post.single_status, label: props.post.single_status });
const label = computed(() => htmlToText(current.value.label));

const items = computed(() =>
	props.statuses.map((status) => ({ id: status.value, label: status.label, icon: status.value === current.value.value ? 'check' : undefined })),
);

function choose(value: string): void {
	if (value !== current.value.value) {
		emit('change', value);
	}
}
</script>

<template>
	<Dropdown v-if="post.is_editable && statuses.length" :items="items" :label="__('Update status')" align="left" sheet @select="choose">
		<template #trigger="{ toggle, attrs }">
			<button
				type="button"
				v-bind="attrs"
				:aria-label="sprintf(__('Status: %s'), label)"
				class="fd:inline-flex fd:min-h-8 fd:items-center fd:rounded-full fd:focus-visible:outline-2 fd:focus-visible:outline-offset-2 fd:focus-visible:outline-ui-primary fd:max-sm:min-h-11"
				@click="toggle"
			>
				<Badge :tone="TONES[current.value] ?? 'neutral'" icon="chevron-down">{{ label }}</Badge>
			</button>
		</template>
	</Dropdown>
	<Badge v-else :tone="TONES[current.value] ?? 'neutral'">{{ label }}</Badge>
</template>
