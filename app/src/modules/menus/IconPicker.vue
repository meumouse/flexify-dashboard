<script setup lang="ts">
import { computed, ref } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import AssetIcon from '@/ui/icons/AssetIcon.vue';
import { ASSET_ICON_NAMES } from './iconNames';

/**
 * The icon of a menu item, from the plugin's own set (`assets/icons`): that set is what the sidebar
 * draws a customised item with (`MenuIcon` → `AssetIcon`), and what menus saved before 2.1.0 hold. An
 * empty value keeps the icon WordPress gives the item.
 */
const props = defineProps<{
	/** Name of the item, for the accessible names. */
	itemLabel: string;
}>();

const model = defineModel<string>({ default: '' });
const open = ref(false);
const search = ref('');

const names = computed(() => {
	const text = search.value.trim().toLowerCase().replace(/\s+/g, '_');

	return text ? ASSET_ICON_NAMES.filter((name) => name.toLowerCase().includes(text)) : ASSET_ICON_NAMES;
});

function choose(name: string): void {
	model.value = name;
	open.value = false;
}
</script>

<template>
	<div class="flex flex-wrap items-center gap-2" data-fd-component="icon-picker">
		<span class="flex size-10 shrink-0 items-center justify-center rounded-lg border border-ui-border text-ui-text">
			<AssetIcon v-if="model" :name="model" size="1.375rem" />
			<span v-else class="text-theme-2xs text-ui-muted">{{ __('Default') }}</span>
		</span>
		<span class="min-w-0 truncate font-mono text-theme-xs text-ui-muted">{{ model || __('The one WordPress gives it') }}</span>
		<Button variant="outline" size="sm" @click="open = true">{{ __('Choose an icon') }}</Button>
		<Button v-if="model" variant="ghost" size="sm" @click="model = ''">{{ __('Use the default') }}</Button>

		<Modal v-model:open="open" :title="__('Choose an icon')" :description="sprintf(__('For %s'), props.itemLabel)" size="lg">
			<div class="flex flex-col gap-4">
				<Input v-model="search" type="search" icon="search" :aria-label="__('Search icons')" :placeholder="__('Search icons')" autofocus />
				<ul class="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-1" :aria-label="__('Icons')">
					<li v-for="name in names" :key="name">
						<button
							type="button"
							:aria-label="name"
							:aria-pressed="model === name"
							:title="name"
							:class="[
								'flex size-12 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-ui-primary',
								model === name ? 'bg-ui-primary text-ui-primary-contrast' : 'text-ui-text hover:bg-ui-surface-muted',
							]"
							@click="choose(name)"
						>
							<AssetIcon :name="name" size="1.5rem" />
						</button>
					</li>
				</ul>
				<p v-if="!names.length" class="text-theme-sm text-ui-muted">{{ __('No icon has that name.') }}</p>
			</div>
		</Modal>
	</div>
</template>
