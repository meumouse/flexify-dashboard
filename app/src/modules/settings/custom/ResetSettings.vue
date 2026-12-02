<script setup lang="ts">
import { __ } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import Button from '@/ui/Button.vue';
import { useResetSettings } from '../api';

/** Put every setting back to how the plugin ships, after asking: there is no undo. */
const confirm = useConfirm();
const reset = useResetSettings();

async function askThenReset(): Promise<void> {
	const confirmed = await confirm({
		title: __('Reset every setting?'),
		message: __('Everything on this screen goes back to how the plugin ships. There is no undo.'),
		confirmLabel: __('Reset everything'),
		danger: true,
	});

	if (confirmed) {
		reset.mutate();
	}
}
</script>

<template>
	<Button variant="danger" size="sm" icon="refresh-cw" :loading="reset.isLoading.value" @click="askThenReset">{{ __('Reset every setting') }}</Button>
</template>
