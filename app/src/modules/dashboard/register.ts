import { h, markRaw, type Component } from 'vue';
import { __ } from '@/core/i18n';
import { dashboardRegistry } from '@/shared/dashboard/registry.js';
import ActiveUsersCard from './cards/ActiveUsersCard.vue';
import AnalyticsMapCard from './cards/AnalyticsMapCard.vue';
import DeviceUsageCard from './cards/DeviceUsageCard.vue';
import MediaAnalyticsCard from './cards/MediaAnalyticsCard.vue';
import PageViewsChartCard from './cards/PageViewsChartCard.vue';
import RankedStatsCard from './cards/RankedStatsCard.vue';
import RankMathCard from './cards/RankMathCard.vue';
import RecentCommentsCard from './cards/RecentCommentsCard.vue';
import RecentPostsCard from './cards/RecentPostsCard.vue';
import ScheduledPostsCard from './cards/ScheduledPostsCard.vue';
import SeoOverviewCard from './cards/SeoOverviewCard.vue';
import ServerHealthCard from './cards/ServerHealthCard.vue';
import StoreChannelsCard from './cards/StoreChannelsCard.vue';
import StoreInboxCard from './cards/StoreInboxCard.vue';
import StoreMetricsCard from './cards/StoreMetricsCard.vue';
import StoreRecentOrdersCard from './cards/StoreRecentOrdersCard.vue';
import StoreRevenueCard from './cards/StoreRevenueCard.vue';
import StoreSetupCard from './cards/StoreSetupCard.vue';
import StoreSubscriptionsCard from './cards/StoreSubscriptionsCard.vue';
import StoreTargetCard from './cards/StoreTargetCard.vue';
import StoreTopProductsCard from './cards/StoreTopProductsCard.vue';
import TrafficCard from './cards/TrafficCard.vue';
import UsersChartCard from './cards/UsersChartCard.vue';

/**
 * Register the cards the plugin ships, through the same public registry extensions use
 * (`window.flexifyDashboard.dashboard`, docs/dashboard-card-api.md). Each is a Vue component that
 * receives `dateRange`; `props` are extra fixed props, for the cards that are one component with
 * several settings.
 */

const WOO = ['woocommerce/woocommerce.php'];
const SUBSCRIPTIONS = [...WOO, 'woocommerce-subscriptions/woocommerce-subscriptions.php'];

type Native = { id: string; title: string; category: 'overview' | 'analytics' | 'ecommerce'; width: number; component: Component; props?: Record<string, unknown>; priority?: number; capabilities?: string[]; plugins?: string[] };

/** A component with fixed props, registered as a component of its own. */
const withProps = (component: Component, fixed: Record<string, unknown>): Component =>
	markRaw({
		name: 'FixedPropsCard',
		props: ['dateRange'],
		render() {
			return h(component, { ...fixed, dateRange: (this as unknown as { dateRange?: [Date, Date] }).dateRange });
		},
	});


const NATIVE: Native[] = [
	{ id: 'recent-posts', title: __('Recent Posts'), category: 'overview', width: 4, component: RecentPostsCard },
	{ id: 'scheduled-posts', title: __('Scheduled Posts'), category: 'overview', width: 4, component: ScheduledPostsCard },
	{ id: 'recent-comments', title: __('Recent Comments'), category: 'overview', width: 4, component: RecentCommentsCard },
	{ id: 'media-analytics', title: __('Media library'), category: 'overview', width: 4, component: MediaAnalyticsCard },
	{ id: 'server-health', title: __('Server health'), category: 'overview', width: 4, component: ServerHealthCard },
	{ id: 'users-chart', title: __('Users'), category: 'overview', width: 4, component: UsersChartCard },

	{ id: 'page-analytics', title: __('Traffic'), category: 'analytics', width: 4, component: TrafficCard },
	{ id: 'page-views-chart', title: __('Page views'), category: 'analytics', width: 8, component: PageViewsChartCard },
	{ id: 'active-users', title: __('Active users'), category: 'analytics', width: 4, component: ActiveUsersCard },
	{ id: 'bounce-rate-time', title: __('Engagement'), category: 'analytics', width: 4, component: withProps(TrafficCard, { variant: 'engagement' }) },
	{ id: 'device-usage', title: __('Devices'), category: 'analytics', width: 4, component: DeviceUsageCard },
	{ id: 'top-pages', title: __('Top pages'), category: 'analytics', width: 4, component: withProps(RankedStatsCard, { statType: 'pages', icon: 'file', emptyMessage: __('No page views in this period.') }) },
	{ id: 'top-countries', title: __('Top countries'), category: 'analytics', width: 4, component: withProps(RankedStatsCard, { statType: 'geo', icon: 'globe', emptyMessage: __('No visits in this period.') }) },
	{ id: 'top-referrers', title: __('Top referrers'), category: 'analytics', width: 4, component: withProps(RankedStatsCard, { statType: 'referrers', icon: 'arrow-up-right', emptyMessage: __('No referrers in this period.') }) },
	{ id: 'analytics-map', title: __('Visitor map'), category: 'analytics', width: 8, component: AnalyticsMapCard, capabilities: ['edit_posts'] },
	{ id: 'seo-overview', title: __('SEO'), category: 'analytics', width: 4, component: SeoOverviewCard, capabilities: ['edit_posts'] },
	{ id: 'rank-math-overview', title: __('Rank Math'), category: 'analytics', width: 12, component: RankMathCard, capabilities: ['read'] },

	// Ordered so the default grid fills its rows: the overview, revenue beside the best sellers,
	// the target beside the channels, then the latest orders.
	{ id: 'woo-store-metrics', title: __('Store overview'), category: 'ecommerce', width: 12, priority: 10, component: StoreMetricsCard, plugins: WOO },
	{ id: 'woo-revenue-chart', title: __('Revenue'), category: 'ecommerce', width: 8, priority: 20, component: StoreRevenueCard, plugins: WOO },
	{ id: 'woo-top-products', title: __('Top products'), category: 'ecommerce', width: 4, priority: 30, component: StoreTopProductsCard, plugins: WOO },
	{ id: 'woo-monthly-target', title: __('Monthly target'), category: 'ecommerce', width: 4, priority: 40, component: StoreTargetCard, plugins: WOO },
	{ id: 'woo-sales-channels', title: __('Sales by channel'), category: 'ecommerce', width: 8, priority: 50, component: StoreChannelsCard, plugins: WOO },
	{ id: 'woo-recent-orders', title: __('Recent orders'), category: 'ecommerce', width: 12, priority: 60, component: StoreRecentOrdersCard, plugins: WOO },
	{ id: 'woo-setup-tasks', title: __('Store setup'), category: 'ecommerce', width: 4, priority: 70, component: StoreSetupCard, plugins: WOO, capabilities: ['manage_woocommerce'] },
	{ id: 'woo-inbox', title: __('Store inbox'), category: 'ecommerce', width: 8, priority: 80, component: StoreInboxCard, plugins: WOO, capabilities: ['manage_woocommerce'] },
	{ id: 'woo-subscriptions', title: __('Subscriptions'), category: 'ecommerce', width: 12, priority: 15, component: StoreSubscriptionsCard, plugins: SUBSCRIPTIONS, capabilities: ['view_woocommerce_reports'] },
];

export function registerNativeCards(): void {
	NATIVE.forEach((card) =>
		dashboardRegistry.registerCard(
			{
				id: card.id,
				title: card.title,
				category: card.category,
				width: card.width,
				mobileWidth: 12,
				priority: card.priority,
				framework: 'vue',
				component: markRaw(card.component),
				requires_capabilities: card.capabilities,
				requires_plugins: card.plugins,
			},
			`internal:${card.id}`,
		),
	);
}
