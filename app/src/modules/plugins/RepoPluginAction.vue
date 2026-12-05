<script setup lang="ts">
import { computed } from 'vue';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import { usePluginActions } from './api';
import { isInstalled, type Plugin, type RepoPlugin } from './plugins';

/**
 * What a directory plugin offers: install it, activate the copy already on the site, or say it is
 * active. The card and its details panel both show it, so they never disagree.
 */
const props = defineProps<{ plugin: RepoPlugin; installed: Plugin[] }>();

const { installFromRepo, activate } = usePluginActions();
const local = computed(() => isInstalled(props.plugin.slug, props.installed));
const name = computed(() => htmlToText(props.plugin.name));
</script>

<template>
	<Badge v-if="local?.active" tone="success">{{ __('Active') }}</Badge>
	<Button
		v-else-if="local"
		variant="outline"
		size="sm"
		class="fd:max-sm:h-11"
		:loading="activate.isLoading.value"
		:aria-label="sprintf(__('Activate %s'), name)"
		@click="activate.mutate(local.slug)"
	>
		{{ __('Activate') }}
	</Button>
	<Button
		v-else
		size="sm"
		icon="arrow-in-down-square-half"
		class="fd:max-sm:h-11"
		:loading="installFromRepo.isLoading.value && installFromRepo.variables.value === plugin.slug"
		:aria-label="sprintf(__('Install %s'), name)"
		@click="installFromRepo.mutate(plugin.slug)"
	>
		{{ __('Install') }}
	</Button>
</template>
