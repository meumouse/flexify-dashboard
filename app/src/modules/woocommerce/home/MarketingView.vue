<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { useWooApi } from '../api';
import { useWooStore } from '../store';

/**
 * Marketing: the channels installed (Google, Meta, Pinterest… through their extensions) and whether
 * each is set up, the campaigns they run, what WooCommerce recommends adding, and the coupons.
 */

interface Channel {
	slug: string;
	name: string;
	description: string;
	icon: string;
	is_setup_completed: boolean;
	settings_url: string;
	errors_count: number;
}

interface Campaign {
	id: string;
	channel: string;
	title: string;
	manage_url: string;
	cost: { value: string; currency: string } | null;
}

interface Recommendation {
	title: string;
	description: string;
	url: string;
	icon: string;
}

const woo = useWooStore();
const { admin } = useWooApi();

const channels = useQuery<Channel[]>({ key: ['woo', 'marketing', 'channels'], query: () => admin.request('GET', 'marketing/channels') });
const campaigns = useQuery<Campaign[]>({ key: ['woo', 'marketing', 'campaigns'], query: () => admin.request('GET', 'marketing/campaigns?per_page=10') });
const recommendations = useQuery<Recommendation[]>({ key: ['woo', 'marketing', 'recommendations'], query: () => admin.request('GET', 'marketing/recommendations?category=channels') });
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6">
		<Card :title="__('Channels')" :description="__('Where the store sells and advertises besides its own site.')">
			<template #actions>
				<Button variant="outline" icon="gift" :href="`${woo.data.urls.products ?? ''}#/coupons`">{{ __('Coupons') }}</Button>
			</template>
			<Skeleton v-if="channels.isPending.value" height="6rem" />
			<EmptyState v-else-if="!channels.data.value?.length" icon="megaphone" :title="__('No channels yet')" :description="__('Marketing extensions you install show up here.')" />
			<ul v-else class="fd:divide-y fd:divide-ui-border" :aria-label="__('Channels')">
				<li v-for="channel in channels.data.value" :key="channel.slug" class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:py-3">
					<img v-if="channel.icon" :src="channel.icon" alt="" class="fd:size-10 fd:rounded-lg" />
					<div class="fd:min-w-0 fd:flex-1">
						<p class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:font-medium fd:text-ui-text">
							<span>{{ htmlToText(channel.name) }}</span>
							<Badge :tone="channel.is_setup_completed ? 'success' : 'warning'">{{ channel.is_setup_completed ? __('Set up') : __('Needs setup') }}</Badge>
							<Badge v-if="channel.errors_count" tone="danger">{{ channel.errors_count }}</Badge>
						</p>
						<p class="fd:line-clamp-2 fd:text-theme-xs fd:text-ui-muted">{{ htmlToText(channel.description) }}</p>
					</div>
					<Button size="sm" variant="outline" :href="channel.settings_url">{{ __('Manage') }}</Button>
				</li>
			</ul>
		</Card>

		<Card :title="__('Campaigns')">
			<Skeleton v-if="campaigns.isPending.value" height="4rem" />
			<p v-else-if="!campaigns.data.value?.length" class="fd:text-theme-sm fd:text-ui-muted">{{ __('No campaigns running.') }}</p>
			<ul v-else class="fd:divide-y fd:divide-ui-border" :aria-label="__('Campaigns')">
				<li v-for="campaign in campaigns.data.value" :key="campaign.id" class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:py-2.5 fd:text-theme-sm">
					<a :href="campaign.manage_url" class="fd:min-w-0 fd:flex-1 fd:truncate fd:font-medium fd:text-ui-text fd:hover:text-ui-primary">{{ htmlToText(campaign.title) }}</a>
					<span class="fd:text-ui-muted">{{ campaign.channel }}</span>
					<span v-if="campaign.cost" class="fd:tabular-nums">{{ campaign.cost.value }} {{ campaign.cost.currency }}</span>
				</li>
			</ul>
		</Card>

		<Card v-if="recommendations.data.value?.length" :title="__('Recommended')" :description="__('Channels WooCommerce suggests for the store.')">
			<ul class="fd:grid fd:gap-3 fd:@3xl:grid-cols-2" :aria-label="__('Recommended')">
				<li v-for="item in recommendations.data.value" :key="item.url" class="fd:flex fd:gap-3 fd:rounded-xl fd:border fd:border-ui-border fd:p-3">
					<img v-if="item.icon" :src="item.icon" alt="" class="fd:size-10 fd:rounded-lg" />
					<div class="fd:min-w-0 fd:flex-1">
						<p class="fd:font-medium fd:text-ui-text">{{ htmlToText(item.title) }}</p>
						<p class="fd:line-clamp-2 fd:text-theme-xs fd:text-ui-muted">{{ htmlToText(item.description) }}</p>
					</div>
					<Button size="sm" variant="outline" :href="item.url" target="_blank">{{ __('Learn more') }}</Button>
				</li>
			</ul>
		</Card>
	</div>
</template>
