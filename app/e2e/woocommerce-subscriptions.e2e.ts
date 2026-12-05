import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { wooActive, wpSite, wpSubscriptions } from './support/wp';

/**
 * The subscriptions screen (Vue), which takes over WooCommerce Subscriptions' list. It exists only
 * with WooCommerce and Subscriptions both active; without either, the address is the plugin's or
 * nobody's, and the panel leaves it alone.
 */

const ROOT = '#fd-subscriptions-page';
const PATH = 'admin.php?page=wc-orders--shop_subscription';

interface SubscriptionsData {
	active: boolean;
	product: number;
	customer: number;
	subscriptions: { active: number; on_hold: number; pending_cancel: number };
	renewal: number;
}

interface Subscription {
	status: string;
	next_payment: string;
	end: string;
	billing_interval: number;
	billing_period: string;
	orders: number[];
	payment_method: string;
	manual: boolean;
	customer_note: string;
	billing_city: string;
}

let data: SubscriptionsData;

const stored = (id: number) => wpSubscriptions<Subscription>('get', String(id));
const link = (page: Page, id: number) => page.locator(ROOT).getByRole('link', { name: `#${id}`, exact: true });

test.describe('with WooCommerce Subscriptions', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');

	test.beforeAll(() => {
		test.skip(!wpSubscriptions<{ active: boolean }>('plugin', 'on').active, 'WooCommerce Subscriptions is not installed');
		data = wpSubscriptions<SubscriptionsData>('data', 'on');
	});

	test.afterAll(() => {
		wpSubscriptions('data', 'off');
	});

	test('the list takes over the plugin screen, accessible and within the width', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, PATH);
		await expect(page.getByRole('heading', { name: 'Subscriptions', level: 1 })).toBeVisible();
		await expect(page.locator('.wp-list-table')).toHaveCount(0);

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);
		expect(errors).toEqual([]);
	});

	test('the list filters by status and sorts by the next payment, all in the address', async ({ page }) => {
		await openAdmin(page, `${PATH}#/?search=e2e-assinante`);
		await expect(link(page, data.subscriptions.active)).toBeVisible();
		await expect(link(page, data.subscriptions.on_hold)).toBeVisible();
		await expect(link(page, data.subscriptions.pending_cancel)).toBeVisible();
		// Checked while the list is at rest: a refetch dims it, and axe measures the dimmed text.
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);

		await page.getByRole('tab', { name: /^Active/ }).click();
		await expect(page).toHaveURL(/status=active/);
		await expect(link(page, data.subscriptions.active)).toBeVisible();
		await expect(link(page, data.subscriptions.on_hold)).toHaveCount(0);

		await page.getByRole('tab', { name: /^All/ }).click();
		await page.locator(ROOT).getByRole('combobox', { name: 'Sort by' }).click();
		await page.getByRole('option', { name: 'Next payment (soonest)' }).click();
		await expect(page).toHaveURL(/orderby=next_payment/);
	});

	test('a subscription is suspended and reactivated from its row', async ({ page }) => {
		const id = data.subscriptions.active;

		await openAdmin(page, `${PATH}#/?search=e2e-assinante`);
		await page.getByRole('button', { name: `Actions for subscription #${id}` }).click();
		await page.getByRole('menuitem', { name: 'Suspend' }).click();
		await expect(page.getByText('1 subscription updated')).toBeVisible();
		expect(stored(id).status).toBe('on-hold');

		await page.getByRole('button', { name: `Actions for subscription #${id}` }).click();
		await page.getByRole('menuitem', { name: 'Reactivate' }).click();
		await expect(page.getByText('1 subscription updated').last()).toBeVisible();
		await expect.poll(() => stored(id).status).toBe('active');
	});

	test('a suspended subscription is cancelled at once, after a confirmation', async ({ page }) => {
		const id = data.subscriptions.on_hold;

		await openAdmin(page, `${PATH}#/?search=e2e-assinante`);
		await page.getByRole('button', { name: `Actions for subscription #${id}` }).click();
		await page.getByRole('menuitem', { name: 'Cancel immediately' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Cancel immediately' }).click();

		await expect.poll(() => stored(id).status).toBe('cancelled');
	});

	test('a subscription opens with its schedule and orders, and a pending renewal order is created', async ({ page }) => {
		const errors = collectErrors(page);
		const id = data.subscriptions.active;

		await openAdmin(page, `${PATH}#/?search=e2e-assinante`);
		await link(page, id).click();

		await expect(page).toHaveURL(new RegExp(`#/subscription/${id}$`));
		await expect(page.getByRole('heading', { name: `Subscription #${id}`, level: 1 })).toBeVisible();
		await expect(page.getByRole('list', { name: 'Related orders' }).getByRole('link', { name: `#${data.renewal}` })).toBeVisible();
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);

		const before = stored(id).orders.length;

		await page.getByRole('button', { name: 'Actions' }).click();
		await page.getByRole('menuitem', { name: 'Create pending renewal order' }).click();

		await expect(page.getByText(/Order #\d+ created/)).toBeVisible();
		expect(stored(id).orders.length).toBe(before + 1);
		expect(errors).toEqual([]);
	});

	// The "active" subscription is on hold by now: the details test created a pending renewal for it.
	// Manual renewal lets every date of an on-hold subscription change.
	test('the schedule and the note of a subscription are edited', async ({ page }) => {
		const id = data.subscriptions.active;

		await openAdmin(page, `${PATH}#/subscription/${id}/edit`);
		await expect(page.getByRole('heading', { name: `Edit subscription #${id}`, level: 1 })).toBeVisible();
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);

		await page.locator(ROOT).getByRole('combobox', { name: 'Billing interval' }).click();
		await page.getByRole('option', { name: 'every 2nd' }).click();
		await page.getByLabel('Note', { exact: true }).fill('E2E nota da assinatura');
		await page.getByRole('button', { name: 'Save subscription' }).click();

		await expect(page.getByText('Subscription updated')).toBeVisible();
		await expect(page).toHaveURL(new RegExp(`#/subscription/${id}$`));

		const saved = stored(id);

		expect(saved.billing_interval).toBe(2);
		expect(saved.customer_note).toBe('E2E nota da assinatura');
	});

	test('a date out of order is refused next to the field', async ({ page, isMobile }) => {
		// On a phone the kit's date field is picked on its calendar, never typed: the past date is typed where it can be.
		test.skip(isMobile, 'the date field takes no typing on a phone');

		const id = data.subscriptions.active;
		const end = page.getByLabel('End', { exact: true });

		await openAdmin(page, `${PATH}#/subscription/${id}/edit`);
		await end.fill('01/01/2020 10:00');
		await end.blur();
		await page.getByRole('button', { name: 'Save subscription' }).click();

		await expect(page.getByText('Choose a date at least an hour from now.')).toBeVisible();
		expect(stored(id).end || '').toBe('');
	});

	test('a subscription is created by hand for a customer', async ({ page }) => {
		// Creating one schedules its renewal and notifications: on a busy local site the save alone can pass 30 s.
		test.slow();

		await openAdmin(page, `${PATH}#/new`);
		await expect(page.getByRole('heading', { name: 'Add subscription', level: 1 })).toBeVisible();

		await page.getByRole('searchbox', { name: 'Search customers by name or email' }).fill('e2e-assinante');
		await page.getByRole('button', { name: /E2E Assinante/ }).click();
		await page.getByRole('searchbox', { name: 'Search products by name or SKU to add' }).fill('Assinatura Mensal');
		await page.getByRole('button', { name: /Assinatura Mensal E2E/ }).click();
		await expect(page.getByRole('list', { name: 'Subscription items' })).toContainText('Assinatura Mensal E2E');

		await expectNoHorizontalScroll(page);
		await page.getByRole('button', { name: 'Create subscription' }).click();

		await expect(page.getByText(/Subscription #\d+ created/)).toBeVisible();
		await expect(page).toHaveURL(/#\/subscription\/\d+$/);

		const created = Number(/#\/subscription\/(\d+)$/.exec(page.url())?.[1]);

		expect(stored(created).status).toBe('active');
	});

	test('the plugin edit address opens the subscription here', async ({ page }) => {
		await openAdmin(page, `${PATH}&action=edit&id=${data.subscriptions.pending_cancel}`);
		await expect(page).toHaveURL(new RegExp(`#/subscription/${data.subscriptions.pending_cancel}$`));
		await expect(page.getByRole('heading', { name: `Subscription #${data.subscriptions.pending_cancel}`, level: 1 })).toBeVisible();
	});

	test('the settings tab shows suspension options as the plugin does, and saves what it packs them into', async ({ page }) => {
		const settings = page.locator('#fd-store-settings-page');

		await openAdmin(page, 'admin.php?page=wc-settings&tab=subscriptions');
		await expect(settings.getByRole('checkbox', { name: /^Enable subscriber suspensions/ })).toBeVisible();
		await expect(settings.getByLabel('Suspensions per Billing Period')).toHaveCount(0);

		await settings.getByRole('checkbox', { name: /^Enable subscriber suspensions/ }).check();
		await settings.getByRole('checkbox', { name: /^Limit the number of times/ }).check();
		await settings.getByLabel('Suspensions per Billing Period').fill('2');
		await page.getByRole('button', { name: 'Save changes' }).click();

		await expect(page.getByText('Settings saved')).toBeVisible();
		// Three controls on screen, one option in the database: the plugin's own save packs them.
		expect(wpSite<{ value: string }>('option', 'woocommerce_subscriptions_max_customer_suspensions').value).toBe('2');
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, '#fd-store-settings-page');
	});

	test('a storewide plan is added through the plugin and listed', async ({ page }) => {
		await openAdmin(page, `${PATH}#/plans`);
		await expect(page.getByRole('heading', { name: 'Subscription plans', level: 1 })).toBeVisible();
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, ROOT);

		const before = wpSubscriptions<{ plans: unknown[] }>('plans').plans.length;

		await page.locator(ROOT).getByRole('button', { name: 'Add plan' }).first().click();
		await page.getByLabel('Discount (%)').fill('10');
		await page.getByRole('dialog').getByRole('button', { name: 'Add plan' }).click();

		await expect(page.getByText('Plan added')).toBeVisible();
		expect(wpSubscriptions<{ plans: unknown[] }>('plans').plans.length).toBe(before + 1);
		await expect(page.getByRole('list', { name: 'Subscription plans' })).toContainText('10% off');
	});

	test('the product editor keeps the subscription fields and options in one card, side by side where they fit', async ({ page }, testInfo) => {
		const errors = collectErrors(page);

		await openAdmin(page, `edit.php?post_type=product#/product/${data.product}`);

		const panel = page.locator('[data-product-panel="flexify_subscription_pricing"]');

		await expect(panel.getByRole('heading', { name: 'Subscription', level: 3 })).toBeVisible();
		await expect(panel.getByRole('heading', { name: 'Price and billing', level: 4 })).toBeVisible();
		await expect(panel.getByRole('heading', { name: 'Options', level: 4 })).toBeVisible();
		await expect(page.locator('[data-product-panel="flexify_subscription_options"]')).toHaveCount(0);

		// The columns follow the card, not the window: a phone stacks the fields.
		const columns = await panel
			.getByTestId('product-panel-fields')
			.first()
			.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length);

		expect(columns).toBe(testInfo.project.name === 'phone' ? 1 : 2);

		await panel.getByRole('combobox', { name: 'Limit subscription' }).click();
		await page.getByRole('option', { name: 'Limit to one active subscription' }).click();

		await expectNoHorizontalScroll(page);
		await expectAccessible(page, '#fd-products-page');

		await page.getByRole('button', { name: 'Update' }).click();
		await expect(page.getByText(/^Product saved/)).toBeVisible();

		await page.reload();
		await expect(page.locator('[data-product-panel="flexify_subscription_pricing"]').getByRole('combobox', { name: 'Limit subscription' })).toContainText('Limit to one active subscription');
		expect(errors).toEqual([]);
	});

	test('a recurring coupon lasts a number of payments', async ({ page }) => {
		await openAdmin(page, 'edit.php?post_type=shop_coupon');
		await page.getByRole('button', { name: 'Add coupon' }).first().click();
		await page.getByLabel('Coupon code').fill('e2e-assinatura');
		await page.getByRole('dialog').getByRole('combobox', { name: 'Discount type' }).click();
		await page.getByRole('option', { name: 'Recurring Product % Discount' }).click();
		await page.getByLabel(/^Amount/).fill('15');
		await page.getByLabel('Active for how many payments').fill('3');
		await page.getByRole('dialog').getByRole('button', { name: /Create coupon|Save coupon/ }).click();

		await expect(page.getByText('Coupon created')).toBeVisible();
		expect(wpSubscriptions<{ type: string; payments: string }>('coupon', 'e2e-assinatura')).toEqual({ type: 'recurring_percent', payments: '3' });
	});

	test('renewal orders are marked and filtered in the orders list, and show their subscription', async ({ page }) => {
		await openAdmin(page, 'admin.php?page=wc-orders#/?subscription=renewal');
		const root = page.locator('#fd-orders-page');

		await expect(root.getByRole('link', { name: `#${data.renewal}`, exact: true })).toBeVisible();
		// On a phone the table is a list of cards, and the table cells it hides are still in the page.
		await expect(root.getByText('Renewal', { exact: true }).filter({ visible: true }).first()).toBeVisible();
		await expectNoHorizontalScroll(page);

		await root.getByRole('link', { name: `#${data.renewal}`, exact: true }).click();
		await expect(page.getByRole('list', { name: 'Subscriptions' }).getByRole('link', { name: `#${data.subscriptions.active}` })).toBeVisible();
	});

	test('a customer lists their subscriptions', async ({ page }) => {
		await openAdmin(page, `admin.php?page=wc-admin&path=/customers#/user/${data.customer}`);
		await expect(page.getByRole('list', { name: 'Subscriptions' }).getByRole('link', { name: `#${data.subscriptions.pending_cancel}` })).toBeVisible();
	});

	test('the e-mails of the plugin are listed with the store e-mails', async ({ page }) => {
		await openAdmin(page, 'admin.php?page=wc-settings&tab=email');
		await expect(page.getByText('New Renewal Order').first()).toBeVisible();
	});

	test('the dashboard shows the recurring revenue and the renewals due', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, 'index.php?dashboard_category=ecommerce');
		await expect(page.getByRole('heading', { name: 'Subscriptions', exact: true })).toBeVisible();
		await expect(page.getByText('Monthly recurring revenue')).toBeVisible();
		await expect(page.getByText('Could not load this card.')).toHaveCount(0);
		expect(errors).toEqual([]);
	});

	test('on a copy of the live store the list says renewals are manual and offers the plugin’s choices', async ({ page }) => {
		expect(wpSubscriptions<{ duplicate: boolean }>('site', 'copy').duplicate).toBe(true);

		try {
			await openAdmin(page, PATH);
			await expect(page.getByText('This site is a copy of the live store')).toBeVisible();
			await expect(page.getByRole('link', { name: 'Keep renewals manual' })).toHaveAttribute('href', /wc_subscription_duplicate_site=ignore&_wcsnonce=/);
			await expectAccessible(page, ROOT);
		} finally {
			wpSubscriptions('site', 'live');
		}
	});

	test('the system report has a WooCommerce Subscriptions section', async ({ page }) => {
		await openAdmin(page, 'admin.php?page=wc-status');
		await expect(page.getByRole('heading', { name: 'WooCommerce Subscriptions' })).toBeVisible();
		await expect(page.getByText('Report cache', { exact: true })).toBeVisible();
	});

	test('the classic screen is one link away', async ({ page }) => {
		await openAdmin(page, `${PATH}&fd_classic=1`);
		await expect(page.locator(ROOT)).toHaveCount(0);
		await expect(page.locator('.wp-list-table')).toHaveCount(1);
	});

	test('the plugin reports open in Analytics, with the period, renewals due and recurring revenue', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, 'admin.php?page=wc-reports&tab=subscriptions');
		// WordPress encodes the slashes of `path` on the redirect.
		await expect(page).toHaveURL(/path=(%2F|\/)analytics(%2F|\/)overview#\/subscriptions/);
		await expect(page.getByRole('heading', { name: 'Subscriptions', level: 1 })).toBeVisible();
		await expect(page.getByRole('list', { name: 'Subscriptions in the period' })).toContainText('Renewals');
		await expect(page.getByText('Monthly recurring revenue')).toBeVisible();
		await expectNoHorizontalScroll(page);
		await expectAccessible(page, '#fd-analytics-page');
		expect(errors).toEqual([]);
	});

	test('without the plugin the address is left alone', async ({ page }) => {
		wpSubscriptions('plugin', 'off');

		try {
			// WordPress answers an unknown admin page with an error status, so the page is not opened through openAdmin.
			await page.goto(`/wp-admin/${PATH}`);
			await expect(page.locator(ROOT)).toHaveCount(0);
		} finally {
			wpSubscriptions('plugin', 'on');
		}
	});
});

test('without WooCommerce the subscriptions screen is not there', async ({ page }) => {
	test.skip(wooActive(), 'WooCommerce is on in this pass');

	await page.goto(`/wp-admin/${PATH}`);

	await expect(page.locator(ROOT)).toHaveCount(0);
	await expect(page.locator('#fd-woocommerce-script')).toHaveCount(0);
});
