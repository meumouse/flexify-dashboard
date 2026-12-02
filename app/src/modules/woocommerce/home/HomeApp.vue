<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { __ } from '@/core/i18n';
import PageShell from '@/shell/PageShell.vue';
import StoreNav from '../components/StoreNav.vue';
import Button from '@/ui/Button.vue';
import PageHeader from '@/ui/PageHeader.vue';
import { useWooStore } from '../store';

/** WooCommerce's home, Marketing and Extensions, one route each. */

const woo = useWooStore();
const route = useRoute();

const titles: Record<string, string> = { '/': __('Store home'), '/marketing': __('Marketing'), '/extensions': __('Extensions') };
const title = computed(() => titles[route.path] ?? __('Store home'));
</script>

<template>
	<PageShell width="full">
		<div class="flex flex-col gap-6 @container">
			<StoreNav />
			<PageHeader :title="title" :description="__('WooCommerce')">
				<template #actions>
					<Button variant="outline" icon="arrow-up-right" :href="woo.data.urls.classic_home">{{ __('Classic screen') }}</Button>
				</template>
			</PageHeader>
			<RouterView />
		</div>
	</PageShell>
</template>
