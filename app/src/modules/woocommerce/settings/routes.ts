import type { RouteRecordRaw } from 'vue-router';
import SchemaView from './SchemaView.vue';

/**
 * The routes of each kind of section; the PHP chooses the view (`StoreSettings::get_view()`). Most
 * views are one page; the shipping zones have a zone under them.
 */
const VIEWS: Record<string, RouteRecordRaw[]> = {
	'site-visibility': [{ path: '/', component: () => import('./SiteVisibilityView.vue') }],
	'shipping-zones': [
		{ path: '/', component: () => import('./shipping/ShippingZonesView.vue') },
		{ path: '/zone/:id(\\d+|new)', component: () => import('./shipping/ShippingZoneView.vue') },
	],
	'shipping-classes': [{ path: '/', component: () => import('./shipping/ShippingClassesView.vue') }],
	'pickup-location': [{ path: '/', component: () => import('./shipping/PickupLocationView.vue') }],
	payments: [
		{ path: '/', component: () => import('./payments/PaymentsView.vue') },
		{ path: '/gateway/:id', component: () => import('./payments/GatewayView.vue') },
	],
	'tax-options': [{ path: '/', component: () => import('./tax/TaxOptionsView.vue') }],
	'tax-rates': [{ path: '/', component: () => import('./tax/TaxRatesView.vue') }],
	emails: [
		{ path: '/', component: () => import('./emails/EmailsView.vue') },
		{ path: '/email/:id', component: () => import('./emails/EmailView.vue') },
	],
	'api-keys': [{ path: '/', component: () => import('./advanced/ApiKeysView.vue') }],
	webhooks: [{ path: '/', component: () => import('./advanced/WebhooksView.vue') }],
};

/**
 * Routes of the settings screen for the view the page was printed for.
 *
 * @param view `schema` or the name of a view of its own.
 */
export function settingsRoutes(view: string): RouteRecordRaw[] {
	return [...(VIEWS[view] ?? [{ path: '/', component: SchemaView }]), { path: '/:pathMatch(.*)*', redirect: '/' }];
}
