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
	<div class="fd:flex fd:flex-col fd:gap-3 fd:rounded-xl fd:border fd:border-ui-border fd:p-4" data-fd-component="upload-row" data-fd-upload-row :data-fd-phase="phase">
		<div class="fd:flex fd:items-start fd:gap-3">
			<span class="fd:flex fd:size-10 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-lg fd:bg-ui-surface-muted fd:text-ui-muted" aria-hidden="true">
				<Icon :icon="icon" :size="20" />
			</span>
			<div class="fd:min-w-0 fd:flex-1">
				<p class="fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ name }}</p>
				<p v-if="detail" class="fd:text-theme-xs fd:text-ui-muted">{{ detail }}</p>
			</div>
			<!-- Buttons of the row: remove, try again. -->
			<slot name="actions" />
		</div>

		<Progress v-if="phase === 'uploading'" :value="sent * 100" :label="__('Upload progress')" />
		<div v-else-if="phase === 'processing'" role="progressbar" :aria-label="status" class="fd-upload-indeterminate fd:h-2 fd:w-full fd:overflow-hidden fd:rounded-full fd:bg-(--fd-ui-progress-track)">
			<span class="fd:block fd:h-full fd:w-1/3 fd:rounded-full fd:bg-ui-primary" />
		</div>
		<Progress v-else-if="phase === 'done'" :value="100" tone="success" :label="__('Upload progress')" />

		<p
			:class="['fd:flex fd:items-center fd:gap-1.5 fd:text-theme-xs', phase === 'done' ? 'fd:text-ui-success' : phase === 'failed' ? 'fd:text-ui-danger' : 'fd:text-ui-muted']"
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
