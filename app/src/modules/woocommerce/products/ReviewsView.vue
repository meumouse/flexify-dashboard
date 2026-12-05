<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed, ref } from 'vue';
import { useNamespace } from '@/core/api';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Avatar from '@/ui/Avatar.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Tabs from '@/ui/Tabs.vue';
import Textarea from '@/ui/Textarea.vue';
import type { ProductReview } from '@/shared/woo/types';
import ListPanel from '../components/ListPanel.vue';
import SearchField from '../components/SearchField.vue';
import SidePanel from '../components/SidePanel.vue';
import { useWooApi, withQuery } from '../api';
import { formatDate, safeHtml } from '../orders/orderFormat';
import { useWooMutation, wooKeys, type ListPage } from '../queries';
import { useGoBack, useRouteFilters } from '../shared/routeFilters';
import { useWooStore } from '../store';

/**
 * Product reviews: moderated by status, searched, answered as the store, and sent to spam or the
 * trash. A reply is a WordPress comment under the review, as WooCommerce's own screen writes it.
 */

const woo = useWooStore();
const { wc } = useWooApi();
const wp = useNamespace('wp/v2');
const goBack = useGoBack();
const confirm = useConfirm();
const toasts = useToasts();

const { filters, setFilters } = useRouteFilters({ status: 'all', search: '', page: 1, per_page: 20 });

const params = computed(() => ({ status: filters.value.status, search: filters.value.search, page: filters.value.page, per_page: filters.value.per_page }));
const reviews = useQuery<ListPage<ProductReview>>({
	key: () => wooKeys.reviews(params.value),
	query: () => wc.requestPage<ProductReview>(withQuery('products/reviews', params.value)),
	placeholderData: (previous) => previous,
});

const tabs = [
	{ value: 'all', label: __('All') },
	{ value: 'hold', label: __('Pending') },
	{ value: 'approved', label: __('Approved') },
	{ value: 'spam', label: __('Spam') },
	{ value: 'trash', label: __('Trash') },
];
const status = computed({ get: () => String(filters.value.status), set: (value: string) => setFilters({ status: value, page: 1 }) });

const update = useWooMutation<unknown, { id: number; status: string }>(({ id, status: next }) => wc.request('PUT', `products/reviews/${id}`, { status: next }), [wooKeys.reviewsRoot]);
const destroy = useWooMutation<unknown, number>((id) => wc.request('DELETE', `products/reviews/${id}?force=true`), [wooKeys.reviewsRoot]);

const MESSAGES: Record<string, string> = {
	approved: __('Review approved'),
	hold: __('Review unapproved'),
	spam: __('Review marked as spam'),
	trash: __('Review moved to the trash'),
	untrash: __('Review restored'),
	unspam: __('Review restored'),
};

async function setStatus(review: ProductReview, next: string): Promise<void> {
	await update.mutateAsync({ id: review.id, status: next });
	toasts.success(MESSAGES[next] ?? __('Review updated'));
}

async function remove(review: ProductReview): Promise<void> {
	const confirmed = await confirm({ title: __('Delete this review for good?'), message: __('It cannot be restored.'), confirmLabel: __('Delete permanently'), danger: true });

	if (confirmed) {
		await destroy.mutateAsync(review.id);
		toasts.success(__('Review deleted'));
	}
}

/** Stars as text, read out as the number they stand for. */
const stars = (rating: number) => '★'.repeat(rating) + '☆'.repeat(Math.max(0, 5 - rating));

const replying = ref<ProductReview | null>(null);
const reply = ref('');
const sending = ref(false);
const replyOpen = computed({ get: () => replying.value !== null, set: (open: boolean) => !open && (replying.value = null) });

function openReply(review: ProductReview): void {
	replying.value = review;
	reply.value = '';
}

async function sendReply(): Promise<void> {
	if (!replying.value || !reply.value.trim()) {
		return;
	}

	sending.value = true;

	try {
		await wp.request('POST', 'comments', { post: replying.value.product_id, parent: replying.value.id, content: reply.value.trim(), status: 'approved' });
		toasts.success(__('Reply sent'));
		replying.value = null;
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		sending.value = false;
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<PageHeader :title="__('Reviews')" :description="__('What customers wrote about the products.')" back @back="goBack('/')">
			<template #actions>
				<Button variant="outline" icon="arrow-up-right" :href="woo.data.urls.product_reviews">{{ __('Classic screen') }}</Button>
			</template>
		</PageHeader>

		<ListPanel
			:busy="reviews.isLoading.value && !reviews.isPending.value"
			:total="reviews.data.value?.total ?? 0"
			:total-pages="reviews.data.value?.totalPages ?? 0"
			:page="Number(filters.page)"
			:per-page="Number(filters.per_page)"
			@update:page="setFilters({ page: $event })"
			@update:per-page="setFilters({ per_page: $event, page: 1 })"
		>
			<template #tabs>
				<Tabs v-model="status" :tabs="tabs" :label="__('Review status')" />
			</template>
			<template #search>
				<SearchField :model-value="String(filters.search)" :label="__('Search reviews')" @update:model-value="setFilters({ search: $event, page: 1 })" />
			</template>

			<Notice v-if="reviews.error.value" tone="error">{{ errorMessage(reviews.error.value) }}</Notice>
			<div v-else-if="reviews.isPending.value" class="fd:flex fd:flex-col fd:gap-3 fd:p-4"><Skeleton v-for="index in 3" :key="index" height="6rem" /></div>
			<EmptyState v-else-if="!reviews.data.value?.items.length" icon="star" :title="filters.search ? __('No reviews match your search') : __('No reviews here')" />
			<ul v-else class="fd:flex fd:flex-col fd:gap-3 fd:p-4" :aria-label="__('Reviews')">
				<li v-for="review in reviews.data.value.items" :key="review.id">
					<Card>
						<div class="fd:flex fd:flex-col fd:gap-3">
							<div class="fd:flex fd:flex-wrap fd:items-start fd:gap-3">
								<Avatar :src="review.reviewer_avatar_urls?.['48']" :name="review.reviewer" :size="40" />
								<div class="fd:min-w-0 fd:flex-1">
									<p class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:font-medium fd:text-ui-text">
										<span>{{ review.reviewer }}</span>
										<Badge v-if="review.verified" tone="success">{{ __('Verified owner') }}</Badge>
										<Badge v-if="review.status === 'hold'" tone="warning">{{ __('Pending') }}</Badge>
										<Badge v-if="review.status === 'spam'" tone="danger">{{ __('Spam') }}</Badge>
									</p>
									<p class="fd:text-theme-xs fd:text-ui-muted">
										<span class="fd:text-ui-warning" role="img" :aria-label="sprintf(__('Rated %d out of 5'), review.rating)">{{ stars(review.rating) }}</span>
										· {{ formatDate(review.date_created) }} ·
										<Link :href="review.product_permalink" target="_blank">{{ htmlToText(review.product_name) }}</Link>
									</p>
								</div>
							</div>
							<!-- eslint-disable-next-line vue/no-v-html -- cleaned by safeHtml -->
							<div class="fd:text-theme-sm fd:text-ui-text fd:[&_p]:mb-2" v-html="safeHtml(review.review)" />
							<div class="fd:flex fd:flex-wrap fd:gap-2">
								<template v-if="review.status === 'trash'">
									<Button size="sm" variant="outline" @click="setStatus(review, 'untrash')">{{ __('Restore') }}</Button>
									<Button size="sm" variant="danger" @click="remove(review)">{{ __('Delete permanently') }}</Button>
								</template>
								<template v-else-if="review.status === 'spam'">
									<Button size="sm" variant="outline" @click="setStatus(review, 'unspam')">{{ __('Not spam') }}</Button>
									<Button size="sm" variant="danger" @click="remove(review)">{{ __('Delete permanently') }}</Button>
								</template>
								<template v-else>
									<Button v-if="review.status === 'hold'" size="sm" icon="check" @click="setStatus(review, 'approved')">{{ __('Approve') }}</Button>
									<Button v-else size="sm" variant="outline" @click="setStatus(review, 'hold')">{{ __('Unapprove') }}</Button>
									<Button size="sm" variant="outline" icon="message" @click="openReply(review)">{{ __('Reply') }}</Button>
									<Button size="sm" variant="ghost" @click="setStatus(review, 'spam')">{{ __('Spam') }}</Button>
									<Button size="sm" variant="ghost" icon="trash" @click="setStatus(review, 'trash')">{{ __('Trash') }}</Button>
								</template>
							</div>
						</div>
					</Card>
				</li>
			</ul>
		</ListPanel>

		<SidePanel v-model:open="replyOpen" :title="replying ? sprintf(__('Reply to %s'), replying.reviewer) : ''">
			<form id="fd-review-reply" novalidate @submit.prevent="sendReply">
				<FormField :label="__('Your reply')" :hint="__('Published under your name, under the review.')"><Textarea v-model="reply" :rows="5" /></FormField>
			</form>
			<template #footer>
				<Button variant="outline" @click="replying = null">{{ __('Cancel') }}</Button>
				<Button type="submit" form="fd-review-reply" :loading="sending" :disabled="!reply.trim()">{{ __('Send reply') }}</Button>
			</template>
		</SidePanel>
	</div>
</template>
