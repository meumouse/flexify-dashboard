<script setup lang="ts">
import { useToasts } from '@/composables/useToasts';
import { __ } from '@/core/i18n';
import { AcfSections } from '@/modules/acf/lazy';
import { useAcfSection } from '@/modules/acf/useAcfSection';
import Button from '@/ui/Button.vue';

/**
 * The fields Advanced Custom Fields adds to an item of a menu, inside the item's open row.
 *
 * They are saved by their own button, apart from "Save menu": the menu is stored a row at a time
 * and a row that is closed has no form to read. An item just added has none until the menu is
 * saved — the fields belong to an item that exists.
 */

const props = defineProps<{
	/** Id of the menu item. */
	item: number;
}>();

const toasts = useToasts();
const acf = useAcfSection(() => ({ object: 'nav_menu_item', id: props.item }));

async function submit(): Promise<void> {
	if (await acf.save(props.item)) {
		toasts.success(__('Fields saved'));
	}
}
</script>

<template>
	<div v-if="acf.groups.value.length || acf.undrawn.value.length" class="fd:flex fd:flex-col fd:gap-4 fd:border-t fd:border-ui-border fd:pt-3" data-testid="menu-item-acf">
		<AcfSections v-model="acf.draft.value" :groups="acf.groups.value" :errors="acf.errors.value" :undrawn="acf.undrawn.value" :titles="false" />
		<div v-if="acf.groups.value.length" class="fd:flex fd:justify-end">
			<Button variant="outline" size="sm" icon="save" class="fd:max-sm:min-h-11" :loading="acf.busy.value" :disabled="!acf.dirty.value" @click="submit">{{ __('Save fields') }}</Button>
		</div>
	</div>
</template>
