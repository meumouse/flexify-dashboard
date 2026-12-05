<script setup lang="ts">
import { computed } from 'vue';
import { useMediaPicker } from '@/composables/useMediaPicker';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Icon from '@/ui/icons/Icon.vue';
import { useAcfContext } from './context';
import type { AcfField, AcfValue } from './types';

/**
 * An image or a file field: what is chosen, and the media library to choose another. The value is
 * the id of the attachment, whatever the field returns to a theme.
 */

const model = defineModel<AcfValue>({ default: '' });

const props = defineProps<{ field: AcfField }>();

const form = useAcfContext();
const pickMedia = useMediaPicker();

const isImage = computed(() => props.field.type === 'image');
const id = computed(() => (typeof model.value === 'string' ? model.value : ''));
const chosen = computed(() => (id.value ? (form.refOf(props.field.key, id.value) ?? { value: id.value, label: sprintf(/* translators: %s: id of a file */ __('File #%s'), id.value) }) : null));

async function choose(): Promise<void> {
	const [file] = await pickMedia({ title: props.field.label, type: isImage.value ? 'image' : '' });

	if (!file) {
		return;
	}

	form.remember(props.field.key, {
		value: String(file.id),
		label: file.title,
		meta: file.url.split('/').pop() ?? '',
		url: file.url,
		image: isImage.value ? file.src : '',
	});

	model.value = String(file.id);
}
</script>

<template>
	<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3" data-fd-component="acf-media">
		<template v-if="chosen">
			<img v-if="chosen.image" :src="chosen.image" alt="" class="fd:size-16 fd:shrink-0 fd:rounded-lg fd:border fd:border-ui-border fd:object-cover" />
			<span v-else class="fd:flex fd:size-16 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-lg fd:border fd:border-ui-border fd:text-ui-muted">
				<Icon :icon="isImage ? 'image' : 'file'" :size="24" />
			</span>
			<span class="fd:flex fd:min-w-0 fd:flex-1 fd:flex-col">
				<span class="fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text" data-testid="acf-media-name">{{ chosen.label }}</span>
				<span v-if="chosen.meta" class="fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ chosen.meta }}</span>
			</span>
		</template>
		<span class="fd:flex fd:gap-2">
			<Button variant="outline" size="sm" :icon="isImage ? 'image' : 'paperclip'" :disabled="field.disabled" @click="choose">
				{{ chosen ? __('Replace') : isImage ? __('Choose an image') : __('Choose a file') }}
			</Button>
			<Button v-if="chosen" variant="ghost" size="sm" icon="x" :disabled="field.disabled" @click="model = ''">{{ __('Remove') }}</Button>
		</span>
	</div>
</template>
