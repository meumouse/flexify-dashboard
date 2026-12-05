<script setup lang="ts">
import { computed } from 'vue';
import { useMediaPicker } from '@/composables/useMediaPicker';
import { __ } from '@/core/i18n';
import type { SettingsField } from '@/shared/settings/schema';
import Button from '@/ui/Button.vue';

/** An image from the media library (a site icon, a logo). The value is `{ id, url }`; 0 is "none". */

const props = defineProps<{ field: SettingsField; modelValue: unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const pickMedia = useMediaPicker();

const image = computed(() => {
	const value = (props.modelValue && typeof props.modelValue === 'object' ? props.modelValue : {}) as { id?: unknown; url?: unknown };

	return { id: Number(value.id) || 0, url: typeof value.url === 'string' ? value.url : '' };
});

async function choose(): Promise<void> {
	const [picked] = await pickMedia({ title: props.field.label, type: 'image' });

	if (picked) {
		emit('update:modelValue', { id: picked.id, url: picked.src || picked.url });
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
		<img v-if="image.url" :src="image.url" alt="" class="fd:size-16 fd:rounded-lg fd:border fd:border-ui-border fd:object-cover" />
		<Button variant="outline" :disabled="field.disabled" @click="choose">{{ image.id ? __('Change image') : __('Choose image') }}</Button>
		<Button v-if="image.id" variant="ghost" :disabled="field.disabled" @click="emit('update:modelValue', { id: 0, url: '' })">{{ __('Remove') }}</Button>
	</div>
</template>
