<script setup lang="ts">
import { useExtensionFields } from '@/composables/useExtensionFields';
import { useToasts } from '@/composables/useToasts';
import { __ } from '@/core/i18n';
import type { FieldsTarget } from '@/shared/wp/objectFields';
import Button from './Button.vue';
import Card from './Card.vue';
import ExtensionFields from './ExtensionFields.vue';

/**
 * The fields other plugins add to an object that already exists, as a section of its screen that
 * saves on its own. Renders nothing when no plugin adds a field to the object.
 *
 * For a form that creates the object, or that must save everything at once, use `ExtensionFields`
 * with `useExtensionFields` instead.
 */
const props = withDefaults(
	defineProps<{
		/** The object, or `null` while there is none. */
		target: FieldsTarget | null;
		title?: string;
		/** Where a field the form does not draw is edited. */
		classicUrl?: string;
		/** Without the card around it: for a dialog, which is already a surface. */
		plain?: boolean;
	}>(),
	{ title: '', classicUrl: '', plain: false },
);

const emit = defineEmits<{ saved: [] }>();

const toasts = useToasts();
const fields = useExtensionFields(() => props.target);

async function save(): Promise<void> {
	if (await fields.save()) {
		toasts.success(__('Changes saved'));
		emit('saved');
	}
}
</script>

<template>
	<component :is="plain ? 'section' : Card" v-if="fields.groups.value.length" :title="plain ? undefined : title || __('Added by plugins')" :class="plain ? 'fd:flex fd:flex-col fd:gap-4' : ''" data-fd-component="extension-fields-card" :data-extension-scope="target?.scope">
		<h3 v-if="plain && title" class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ title }}</h3>
		<ExtensionFields v-model="fields.draft.value" :groups="fields.groups.value" :classic-url="classicUrl" columns />
		<div class="fd:mt-4 fd:flex fd:justify-end">
			<Button variant="outline" size="sm" :loading="fields.busy.value" :disabled="!fields.dirty.value" @click="save">{{ __('Save these fields') }}</Button>
		</div>
	</component>
</template>
