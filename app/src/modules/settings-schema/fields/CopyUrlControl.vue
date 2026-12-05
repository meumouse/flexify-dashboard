<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import CopyValue from '@/ui/CopyValue.vue';
import type { SettingsField } from '@/shared/settings/schema';

/**
 * An address the setting makes, to copy and hand to another service, with a link that makes a new
 * one (WooCommerce Subscriptions' web cron URL). The field carries both in `data-url` and
 * `data-regenerate-url`; it stores nothing itself.
 */
const props = defineProps<{ field: SettingsField; modelValue: unknown }>();

const url = computed(() => String(props.field.customAttributes?.['data-url'] ?? ''));
const regenerateUrl = computed(() => String(props.field.customAttributes?.['data-regenerate-url'] ?? ''));
</script>

<template>
	<div class="fd:flex fd:flex-col fd:items-start fd:gap-3">
		<CopyValue v-if="url" :value="url" :label="field.label" />
		<p v-else class="fd:text-theme-sm fd:text-ui-muted">{{ __('Save the settings to create the address.') }}</p>
		<Button v-if="regenerateUrl" variant="outline" size="sm" icon="refresh-cw" :href="regenerateUrl">{{ __('Create a new address') }}</Button>
	</div>
</template>
