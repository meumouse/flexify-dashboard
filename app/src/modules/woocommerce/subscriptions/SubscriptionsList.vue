<script setup lang="ts">
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import EmptyState from '@/ui/EmptyState.vue';
import PageHeader from '@/ui/PageHeader.vue';
import { useWooStore } from '../store';

/** The store's subscriptions. */
const woo = useWooStore();
</script>

<template>
	<div class="flex flex-col gap-6">
		<PageHeader :title="__('Subscriptions')" :description="__('Recurring purchases, their schedule and their renewals.')">
			<template #actions>
				<Button variant="outline" icon="arrow-up-right" :href="woo.data.urls.classic_subscriptions">{{ __('Classic screen') }}</Button>
				<Button v-if="woo.can('manage_woocommerce')" variant="outline" icon="cog" :href="woo.data.subscriptions?.urls.settings">{{ __('Settings') }}</Button>
			</template>
		</PageHeader>

		<EmptyState icon="refresh-cw" :title="__('Subscriptions are managed in the classic screen for now')">
			<Button :href="woo.data.urls.classic_subscriptions">{{ __('Open subscriptions') }}</Button>
		</EmptyState>
	</div>
</template>
