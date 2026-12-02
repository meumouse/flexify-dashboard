<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import NavMenu, { type NavMenuItem } from '@/ui/NavMenu.vue';
import Select from '@/ui/Select.vue';
import { readAdminMenu } from '@/shared/menu/read';
import { storeNav } from '@/shared/woo/storeNav';

/**
 * The pages of the store menu group this page is in — WooCommerce's and the extensions' — as pills
 * above the screen, and as a select on a narrow screen. Nothing shows outside a store group.
 */

const nav = storeNav(readAdminMenu(), window.location.href);
const items = computed<NavMenuItem[]>(() => nav.items.map((item) => ({ id: item.id, label: item.label, href: item.url })));
const options = computed(() => nav.items.map((item) => ({ value: item.url, label: item.label })));
const current = nav.items.find((item) => item.id === nav.active)?.url ?? '';

function go(url: string): void {
	window.location.assign(url);
}
</script>

<template>
	<!-- The landmark is the menu's own <nav>; the select of a narrow screen is named on its own. -->
	<div v-if="nav.items.length > 1" class="@container print:hidden" data-fd-store-nav>
		<div class="@3xl:hidden">
			<Select :model-value="current" :options="options" :aria-label="__('Store pages')" @update:model-value="go" />
		</div>
		<div class="hidden overflow-x-auto @3xl:block">
			<NavMenu :items="items" :active-id="nav.active" orientation="horizontal" variant="pills" :label="__('Store pages')" />
		</div>
	</div>
</template>
