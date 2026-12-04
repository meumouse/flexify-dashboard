<script setup lang="ts">
import Icon from '@/ui/icons/Icon.vue';
import type { IconRef } from '@/ui/icons/types';
import Progress from './Progress.vue';
import { __ } from '@/core/i18n';

/**
 * Where a file being sent stands:
 * - `ready`: picked, nothing sent yet;
 * - `uploading`: on its way, `sent` says how far;
 * - `processing`: every byte is there and the server is working on it (unpacking, resizing);
 * - `done` / `failed`: the outcome.
 */
export type UploadPhase = 'ready' | 'uploading' | 'processing' | 'done' | 'failed';

/**
 * One file of an upload dialog, following its request: the bar fills while the file goes up, a stripe
 * runs across the track while the server works on it, and the outcome stays written under it. The
 * row draws and nothing else: the screen owns the request and says where it stands.
 */
withDefaults(
	defineProps<{
		/** File name. */
		name: string;
		/** Line under the name, e.g. the size. */
		detail?: string;
		icon?: IconRef | string;
		phase: UploadPhase;
		/** Share sent so far, from 0 to 1; read while `uploading`. */
		sent?: number;
		/** What is happening, in words; the error when the phase is `failed`. */
		status: string;
	}>(),
	{ detail: '', icon: 'file', sent: 0 },
);
</script>

<template>
	<div class="flex flex-col gap-3 rounded-xl border border-ui-border p-4" data-fd-component="upload-row" data-fd-upload-row :data-fd-phase="phase">
		<div class="flex items-start gap-3">
			<span class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-ui-surface-muted text-ui-muted" aria-hidden="true">
				<Icon :icon="icon" :size="20" />
			</span>
			<div class="min-w-0 flex-1">
				<p class="truncate text-theme-sm font-medium text-ui-text">{{ name }}</p>
				<p v-if="detail" class="text-theme-xs text-ui-muted">{{ detail }}</p>
			</div>
			<!-- Buttons of the row: remove, try again. -->
			<slot name="actions" />
		</div>

		<Progress v-if="phase === 'uploading'" :value="sent * 100" :label="__('Upload progress')" />
		<div v-else-if="phase === 'processing'" role="progressbar" :aria-label="status" class="fd-upload-indeterminate h-2 w-full overflow-hidden rounded-full bg-(--fd-ui-progress-track)">
			<span class="block h-full w-1/3 rounded-full bg-ui-primary" />
		</div>
		<Progress v-else-if="phase === 'done'" :value="100" tone="success" :label="__('Upload progress')" />

		<p
			:class="['flex items-center gap-1.5 text-theme-xs', phase === 'done' ? 'text-ui-success' : phase === 'failed' ? 'text-ui-danger' : 'text-ui-muted']"
			role="status"
		>
			<Icon v-if="phase === 'done'" icon="check-circle" :size="14" />
			<Icon v-else-if="phase === 'failed'" icon="alert-circle" :size="14" />
			{{ status }}
		</p>
	</div>
</template>

<style scoped>
/* "Processing" has no share to show: a stripe runs across the track until the server answers. */
.fd-upload-indeterminate > span {
	animation: fd-upload-indeterminate 1.1s ease-in-out infinite;
}

@keyframes fd-upload-indeterminate {
	from {
		translate: -100% 0;
	}

	to {
		translate: 300% 0;
	}
}

/* Without motion the stripe holds still across the whole track and only its colour says it is busy. */
@media (prefers-reduced-motion: reduce) {
	.fd-upload-indeterminate > span {
		width: 100%;
		animation: none;
		opacity: 0.6;
	}
}
</style>
