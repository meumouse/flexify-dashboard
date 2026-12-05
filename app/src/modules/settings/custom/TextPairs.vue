<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Icon from '@/ui/icons/Icon.vue';
import { asPairs, type Settings } from '../schema';
import type { CustomRenderProps } from './types';

/** Pairs of "find this, say that": the white-label text replacements. */
const props = defineProps<CustomRenderProps>();
const emit = defineEmits<{ change: [patch: Settings] }>();

const pairs = computed(() => asPairs(props.settings[props.setting.id]));

const set = (next: [string, string][]) => emit('change', { [props.setting.id]: next });

function edit(index: number, side: 0 | 1, value: string | number): void {
	set(pairs.value.map((pair, position) => (position === index ? (side === 0 ? [String(value), pair[1]] : [pair[0], String(value)]) : pair)));
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:items-start fd:gap-3">
		<div v-for="(pair, index) in pairs" :key="index" class="fd:grid fd:w-full fd:grid-cols-[1fr_auto] fd:items-center fd:gap-2 fd:sm:flex fd:sm:w-auto">
			<div class="fd:flex fd:min-w-0 fd:flex-col fd:gap-2 fd:sm:flex-row fd:sm:items-center">
				<Input :model-value="pair[0]" :placeholder="__('Find')" :aria-label="sprintf(__('Find, replacement %d'), index + 1)" @update:model-value="(value) => edit(index, 0, value)" />
				<Icon icon="arrow-right" :size="18" class="fd:hidden fd:shrink-0 fd:text-ui-muted fd:sm:block" />
				<Input :model-value="pair[1]" :placeholder="__('Replace with')" :aria-label="sprintf(__('Replace with, replacement %d'), index + 1)" @update:model-value="(value) => edit(index, 1, value)" />
			</div>
			<IconButton icon="x" :label="sprintf(__('Remove replacement %d'), index + 1)" size="sm" @click="set(pairs.filter((_pair, position) => position !== index))" />
		</div>

		<Button variant="outline" size="sm" icon="plus" @click="set([...pairs, ['', '']])">{{ __('Add a replacement') }}</Button>
	</div>
</template>
