import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';
import { fixture, wooActive, wp, wpSite, wpSubscriptions } from './support/wp';

/**
 * The cards of the detail and editor screens, as each user arranges them: hidden from the "Arrange
 * cards" panel, moved up and down there (the phone's way), moved with the arrow keys on a card's handle
 * and dragged by it (from the tablet up). Every change is in the user's meta, so it survives a reload,
 * and "Restore the default layout" forgets it. The subscription details only hide, from a menu.
 *
 * Each test starts from the default layout: the meta is deleted before it, so a failed test does not
 * leave the next one a moved card.
 *
 * The data is the fixtures': `content on` for the post, `woo-data on` for the order and the product,
 * `data on` of the subscriptions fixtures for the subscription.
 */

type Stored = Record<string, { hidden?: string[]; main?: string[]; side?: string[] }>;

const META_KEY = 'flexify_dashboard_screen_layout';

const userId = (): string => String(fixture().user.id);

/** What the server keeps for the test user; an empty meta comes back as an empty string. */
const stored = (): Stored => wpSite<{ value: Stored | '' }>('user-meta', userId(), META_KEY).value || {};

test.beforeEach(() => {
	wpSite('user-meta-delete', userId(), META_KEY);
});

/** Resolves once the server answered the next save of a layout. */
const nextSave = (page: Page) => page.waitForResponse((response) => response.url().includes('screen-layout') && response.request().method() === 'PUT');

/** The ids of a column's cards, in the order they are drawn. */
const column = (page: Page, root: string, name: 'main' | 'side'): Promise<string[]> =>
	page.locator(`${root} [data-fd-column="${name}"] > [data-fd-card]`).evaluateAll((cards) => cards.map((card) => card.getAttribute('data-fd-card') ?? ''));

const cardHeading = (page: Page, root: string, title: string) => page.locator(root).getByRole('heading', { name: title, level: 3, exact: true });

const arranger = (page: Page) => page.getByRole('dialog', { name: 'Arrange cards' });

async function openArranger(page: Page, root: string): Promise<void> {
	await page.locator(root).getByRole('button', { name: 'Arrange cards' }).click();
	await expect(arranger(page)).toBeVisible();
}

/** Swap two neighbours of a list, as one step up of the second does. */
const swapped = (list: string[], index: number): string[] => [...list.slice(0, index - 1), list[index], list[index - 1], ...list.slice(index + 1)];

/**
 * The flow every screen that reorders goes through, from the panel: the card is hidden and kept as
 * hidden across a reload, then shown again; it moves one place up, which a reload keeps; restoring the
 * default layout puts it back and empties what the screen kept.
 */
async function arrangeFromPanel(page: Page, root: string, screen: string, card: { id: string; title: string; column: 'main' | 'side' }): Promise<void> {
	await expect(cardHeading(page, root, card.title)).toBeVisible();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, root);

	const before = await column(page, root, card.column);
	const index = before.indexOf(card.id);

	expect(index).toBeGreaterThan(0);

	await openArranger(page, root);
	await expect(arranger(page).getByRole('switch', { name: `Show ${card.title}` })).toHaveAttribute('aria-checked', 'true');
	// A popover from the tablet up, a sheet (`<dialog>`) on a phone: the panel's own marker is in both.
	await expectAccessible(page, '[data-fd-component="card-arranger"]');

	let saved = nextSave(page);
	await arranger(page).getByRole('switch', { name: `Show ${card.title}` }).click();
	expect((await saved).ok()).toBe(true);
	await expect(cardHeading(page, root, card.title)).toBeHidden();
	expect(stored()[screen]?.hidden).toEqual([card.id]);

	await page.reload();
	await expect(page.locator(root).getByRole('button', { name: 'Arrange cards' })).toBeVisible();
	await expect(cardHeading(page, root, card.title)).toBeHidden();
	await expectNoHorizontalScroll(page);

	await openArranger(page, root);
	saved = nextSave(page);
	await arranger(page).getByRole('switch', { name: `Show ${card.title}` }).click();
	expect((await saved).ok()).toBe(true);
	await expect(cardHeading(page, root, card.title)).toBeVisible();
	expect(stored()[screen]).toBeUndefined();

	saved = nextSave(page);
	await arranger(page).getByRole('button', { name: `Move ${card.title} up` }).click();
	expect((await saved).ok()).toBe(true);
	await expect.poll(() => column(page, root, card.column)).toEqual(swapped(before, index));
	await page.keyboard.press('Escape');

	await page.reload();
	await expect(page.locator(root).getByRole('button', { name: 'Arrange cards' })).toBeVisible();
	await expect.poll(() => column(page, root, card.column)).toEqual(swapped(before, index));

	await openArranger(page, root);
	saved = nextSave(page);
	await arranger(page).getByRole('button', { name: 'Restore the default layout' }).click();
	expect((await saved).ok()).toBe(true);
	await expect(arranger(page)).toBeHidden();
	await expect.poll(() => column(page, root, card.column)).toEqual(before);
	expect(stored()[screen]).toBeUndefined();
}

test.describe('the post editor', () => {
	let post: number;

	test.beforeAll(() => {
		post = wp<{ published: number }>('content', 'on').published;
	});

	test.afterAll(() => {
		wp('content', 'off');
	});

	test('hides, shows and moves the search engines card from the panel', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, `edit.php#/edit/${post}`);
		await arrangeFromPanel(page, '#fd-posts-page', 'post', { id: 'seo', title: 'Search engines', column: 'main' });
		expect(errors).toEqual([]);
	});

	test('the title and content card moves, but cannot be hidden', async ({ page }) => {
		await openAdmin(page, `edit.php#/edit/${post}`);
		await openArranger(page, '#fd-posts-page');

		const row = arranger(page).locator('[data-fd-arranger-card="content"]');

		await expect(row).toContainText('Title and content');
		await expect(row.getByRole('switch')).toHaveCount(0);
		await expect(row.getByRole('button', { name: 'Move Title and content up' })).toBeDisabled();
		await expect(row.getByRole('button', { name: 'Move Title and content down' })).toBeEnabled();
	});
});

test.describe('with WooCommerce', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');

	let data: { orders: { processing: number }; products: { simple: number }; paths: { products: string; orders: string } };

	test.beforeAll(() => {
		data = wp('woo-data', 'on');
	});

	test.afterAll(() => {
		wp('woo-data', 'off');
	});

	const ORDERS = '#fd-orders-page';

	/**
	 * Open the order and wait for what adds cards after the order itself: its context (history,
	 * attribution, boxes, custom fields) and what other plugins print. Read before that, a column is
	 * missing cards that come in later.
	 */
	async function openOrder(page: Page): Promise<void> {
		// Neither is a test of its own: one that never comes only costs the wait.
		const context = page.waitForResponse((response) => response.url().includes(`orders/${data.orders.processing}/context`), { timeout: 15_000 }).catch(() => null);
		const fragments = page
			.waitForResponse((response) => response.url().includes('region=') && response.url().includes(`id=${data.orders.processing}`), { timeout: 15_000 })
			.catch(() => null);

		await openAdmin(page, `${data.paths.orders}#/order/${data.orders.processing}`);
		await expect(page.getByRole('heading', { name: `Order #${data.orders.processing}`, level: 1 })).toBeVisible();
		await Promise.all([context, fragments]);
		await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
	}

	test('the order details hide, show and move the payment card from the panel', async ({ page }) => {
		const errors = collectErrors(page);

		await openOrder(page);
		await arrangeFromPanel(page, ORDERS, 'order', { id: 'payment', title: 'Payment', column: 'side' });
		expect(errors).toEqual([]);
	});

	test('the product editor hides, shows and moves the tags card from the panel', async ({ page }) => {
		const errors = collectErrors(page);

		await openAdmin(page, `${data.paths.products}#/product/${data.products.simple}`);
		await expect(page.getByRole('textbox', { name: 'Product name', exact: true })).toHaveValue('E2E Camiseta');
		await arrangeFromPanel(page, '#fd-products-page', 'product', { id: 'tags', title: 'Tags', column: 'side' });
		expect(errors).toEqual([]);
	});

	test('a card moves with the arrow keys on its handle, within its column and to the other', async ({ page, isMobile }) => {
		test.skip(isMobile, 'A phone shows one column and no handles; the panel moves the cards there.');

		await openOrder(page);

		const side = await column(page, ORDERS, 'side');
		const index = side.indexOf('payment');
		const handle = page.locator(ORDERS).getByRole('button', { name: 'Move Payment', exact: true });

		await handle.focus();

		let saved = nextSave(page);
		await page.keyboard.press('ArrowUp');
		expect((await saved).ok()).toBe(true);
		await expect.poll(() => column(page, ORDERS, 'side')).toEqual(swapped(side, index));
		await expect(page.locator(`${ORDERS} [aria-live="polite"]`)).toContainText(`Payment: position ${index} of ${side.length}, Sidebar.`);
		await expect(handle).toBeFocused();

		saved = nextSave(page);
		await page.keyboard.press('ArrowLeft');
		expect((await saved).ok()).toBe(true);
		await expect.poll(async () => (await column(page, ORDERS, 'main')).includes('payment')).toBe(true);
		await expect(page.locator(`${ORDERS} [aria-live="polite"]`)).toContainText('Main column');
		await expect(handle).toBeFocused();
		expect(stored().order?.main).toContain('payment');
		await expectNoHorizontalScroll(page);
	});

	test('a dragged card goes back on Escape and lands where it is released, in the other column', async ({ page, isMobile }, testInfo) => {
		test.skip(isMobile, 'A phone shows one column and no handles; the panel moves the cards there.');
		test.skip(testInfo.project.name !== 'desktop', 'The columns stand side by side only on a wide screen.');

		await openOrder(page);

		const main = await column(page, ORDERS, 'main');
		const side = await column(page, ORDERS, 'side');
		const payment = page.locator(`${ORDERS} [data-fd-card="payment"]`);
		const notes = page.locator(`${ORDERS} [data-fd-card="notes"]`);

		const pickUpAndHoldOverNotes = async () => {
			await payment.hover();

			const handle = (await page.locator(ORDERS).getByRole('button', { name: 'Move Payment', exact: true }).boundingBox())!;
			const target = (await notes.boundingBox())!;

			await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
			await page.mouse.down();
			// Above the middle of the notes: the card is to land just before them.
			await page.mouse.move(target.x + target.width / 2, target.y + Math.min(24, target.height / 4), { steps: 12 });
			await expect.poll(async () => (await column(page, ORDERS, 'main')).includes('payment')).toBe(true);
		};

		await pickUpAndHoldOverNotes();
		await page.keyboard.press('Escape');
		await page.mouse.up();

		await expect.poll(() => column(page, ORDERS, 'side')).toEqual(side);
		expect(await column(page, ORDERS, 'main')).toEqual(main);
		expect(stored().order).toBeUndefined();

		const saved = nextSave(page);
		await pickUpAndHoldOverNotes();
		await page.mouse.up();
		expect((await saved).ok()).toBe(true);

		const expected = [...main.slice(0, main.indexOf('notes')), 'payment', ...main.slice(main.indexOf('notes'))];

		await expect.poll(() => column(page, ORDERS, 'main')).toEqual(expected);
		expect(stored().order?.main).toEqual(expected);

		await page.reload();
		await expect.poll(() => column(page, ORDERS, 'main')).toEqual(expected);
	});
});

test.describe('with WooCommerce Subscriptions', () => {
	test.skip(!wooActive(), 'WooCommerce is off in this pass');

	let subscription: number;

	test.beforeAll(() => {
		test.skip(!wpSubscriptions<{ active: boolean }>('plugin', 'on').active, 'WooCommerce Subscriptions is not installed');
		subscription = wpSubscriptions<{ subscriptions: { active: number } }>('data', 'on').subscriptions.active;
	});

	test.afterAll(() => {
		wpSubscriptions('data', 'off');
	});

	test('the subscription details hide and show the schedule card from their menu', async ({ page }) => {
		const errors = collectErrors(page);
		const root = '#fd-subscriptions-page';

		await openAdmin(page, `admin.php?page=wc-orders--shop_subscription#/subscription/${subscription}`);
		await expect(page.getByRole('heading', { name: `Subscription #${subscription}`, level: 1 })).toBeVisible();
		await expect(cardHeading(page, root, 'Schedule')).toBeVisible();
		await expectAccessible(page, root);

		await page.locator(root).getByRole('button', { name: 'Visible cards' }).click();
		await expect(page.getByRole('menuitemcheckbox', { name: 'Schedule', exact: true })).toHaveAttribute('aria-checked', 'true');
		await expectAccessible(page, '[role="menu"][aria-label="Visible cards"]');

		let saved = nextSave(page);
		await page.getByRole('menuitemcheckbox', { name: 'Schedule', exact: true }).click();
		expect((await saved).ok()).toBe(true);
		await expect(cardHeading(page, root, 'Schedule')).toBeHidden();
		expect(stored().subscription?.hidden).toEqual(['schedule']);

		await page.reload();
		await expect(page.locator(root).getByRole('button', { name: 'Visible cards' })).toBeVisible();
		await expect(cardHeading(page, root, 'Schedule')).toBeHidden();
		await expectNoHorizontalScroll(page);

		saved = nextSave(page);
		await page.locator(root).getByRole('button', { name: 'Visible cards' }).click();
		await page.getByRole('menuitemcheckbox', { name: 'Schedule', exact: true }).click();
		expect((await saved).ok()).toBe(true);
		await expect(cardHeading(page, root, 'Schedule')).toBeVisible();
		expect(stored().subscription).toBeUndefined();
		expect(errors).toEqual([]);
	});
});
