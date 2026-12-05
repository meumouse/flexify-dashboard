<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed, ref } from 'vue';
import { PANEL_NAMESPACE, useNamespace } from '@/core/api';
import type { Page } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Notice from '@/ui/Notice.vue';
import Pagination from '@/ui/Pagination.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import SearchField from '../components/SearchField.vue';
import { withQuery } from '../api';
import { homeBoot } from './boot';

/**
 * WooCommerce.com's extensions: searched and browsed by category, with what is already installed on
 * the site marked. Buying and subscriptions stay on WooCommerce.com.
 */

interface Extension {
	id: string;
	slug: string;
	title: string;
	excerpt: string;
	link: string;
	icon: string;
	price: string;
	rating: number | null;
	reviews_count: number;
	vendor: string;
}

const panel = useNamespace(PANEL_NAMESPACE);
const boot = homeBoot();
const installed = new Set(boot.installed);

const term = ref('');
const category = ref('_all');
const page = ref(1);

const categories = useQuery<{ slug: string; label: string }[]>({ key: ['woo', 'marketplace', 'categories'], query: () => panel.request('GET', 'woocommerce/marketplace/categories'), staleTime: Infinity });
const results = useQuery<Page<Extension>>({
	key: () => ['woo', 'marketplace', term.value, category.value, page.value],
	query: () => panel.requestPage<Extension>(withQuery('woocommerce/marketplace/search', { term: term.value || undefined, category: term.value ? undefined : category.value, page: page.value })),
	placeholderData: (previous) => previous,
});

// "Featured" is a curated list the search route does not serve: it answers it empty.
const categoryOptions = computed(() => (categories.data.value ?? []).filter((item) => item.slug !== '_featured').map((item) => ({ value: item.slug, label: item.label })));
</script>

<template>
	<Card flush>
		<div class="fd:flex fd:flex-col fd:gap-3 fd:p-4 fd:sm:flex-row fd:sm:items-end">
			<div class="fd:w-full fd:sm:flex-1">
				<SearchField :model-value="term" :label="__('Search extensions')" @update:model-value="(term = $event), (page = 1)" />
			</div>
			<Select
				v-if="!term"
				:model-value="category"
				:options="categoryOptions"
				:aria-label="__('Category')"
				class="fd:w-full fd:sm:w-72"
				@update:model-value="(category = $event), (page = 1)"
			/>
		</div>
		<div class="fd:border-t fd:border-ui-border fd:p-4">
			<Notice v-if="results.error.value" tone="error">{{ errorMessage(results.error.value) }}</Notice>
			<div v-else-if="results.isPending.value" class="fd:grid fd:gap-3 fd:@3xl:grid-cols-2 fd:@6xl:grid-cols-3"><Skeleton v-for="index in 6" :key="index" height="8rem" rounded="card" /></div>
			<EmptyState v-else-if="!results.data.value?.items.length" icon="extension" :title="__('No extensions found')" />
			<ul v-else class="fd:grid fd:gap-3 fd:@3xl:grid-cols-2 fd:@6xl:grid-cols-3" :aria-label="__('Extensions')">
				<li v-for="extension in results.data.value.items" :key="extension.id" class="fd:flex fd:flex-col fd:gap-3 fd:rounded-xl fd:border fd:border-ui-border fd:p-4">
					<div class="fd:flex fd:items-start fd:gap-3">
						<img v-if="extension.icon" :src="extension.icon" alt="" class="fd:size-12 fd:rounded-lg" loading="lazy" />
						<div class="fd:min-w-0 fd:flex-1">
							<p class="fd:font-medium fd:text-ui-text">{{ extension.title }}</p>
							<p class="fd:text-theme-xs fd:text-ui-muted">{{ extension.vendor }}</p>
						</div>
						<Badge v-if="installed.has(extension.slug)" tone="success">{{ __('Installed') }}</Badge>
					</div>
					<p class="fd:line-clamp-3 fd:flex-1 fd:text-theme-sm fd:text-ui-muted">{{ extension.excerpt }}</p>
					<div class="fd:flex fd:items-center fd:justify-between fd:gap-2">
						<span class="fd:text-theme-sm fd:font-medium fd:text-ui-text">
							{{ extension.price }}
							<span v-if="extension.rating" class="fd:text-theme-xs fd:text-ui-muted">· {{ sprintf(__('%1$s ★ (%2$d)'), extension.rating.toFixed(1), extension.reviews_count) }}</span>
						</span>
						<Button size="sm" variant="outline" icon="arrow-up-right" :href="extension.link" target="_blank" :aria-label="sprintf(__('%s on WooCommerce.com'), extension.title)">{{ __('View') }}</Button>
					</div>
				</li>
			</ul>
		</div>
		<div v-if="(results.data.value?.totalPages ?? 1) > 1" class="fd:border-t fd:border-ui-border fd:p-4">
			<Pagination v-model="page" :total-pages="results.data.value?.totalPages ?? 1" />
		</div>
	</Card>
</template>
