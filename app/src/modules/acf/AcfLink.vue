<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import Checkbox from '@/ui/Checkbox.vue';
import Input from '@/ui/Input.vue';
import type { AcfValue, AcfValues } from './types';

/**
 * A link field: an address, the text of the link and whether it opens in a new tab. ACF's own
 * control opens the editor's link dialog; these are the three things that dialog asks.
 */

const model = defineModel<AcfValue>({ default: null });

defineProps<{ label: string; disabled?: boolean }>();

const link = computed(() => {
	const value = model.value;
	const parts = typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};

	return { title: String(parts.title ?? ''), url: String(parts.url ?? ''), target: String(parts.target ?? '') };
});

function change(part: Partial<{ title: string; url: string; target: string }>): void {
	model.value = { ...link.value, ...part } as AcfValues;
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-2" data-fd-component="acf-link">
		<Input :model-value="link.url" type="url" icon="link" :aria-label="`${label}: ${__('Address')}`" :placeholder="__('https://')" :disabled="disabled" autocomplete="off" @update:model-value="change({ url: String($event ?? '') })" />
		<Input :model-value="link.title" :aria-label="`${label}: ${__('Link text')}`" :placeholder="__('Link text')" :disabled="disabled" autocomplete="off" @update:model-value="change({ title: String($event ?? '') })" />
		<Checkbox :model-value="link.target === '_blank'" :label="__('Open in a new tab')" :disabled="disabled" @update:model-value="change({ target: $event ? '_blank' : '' })" />
	</div>
</template>
