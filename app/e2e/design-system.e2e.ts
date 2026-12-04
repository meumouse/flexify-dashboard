import { expect, test, type Page } from '@playwright/test';
import { collectErrors, expectAccessible, expectNoHorizontalScroll, openAdmin } from './support/page';

/**
 * The kit, on its showcase page (local and development environments only): every component renders, is accessible and fits the
 * width, and the overlays behave as the native elements they are built on.
 */

const PAGE = 'admin.php?page=flexify-dashboard-design-system';
const ROOT = '#fd-design-system-app';

async function open(page: Page): Promise<string[]> {
	const errors = collectErrors(page);

	await openAdmin(page, PAGE);
	await expect(page.getByRole('heading', { name: 'Design System', level: 1 })).toBeVisible();

	return errors;
}

test('the showcase renders the kit without errors, accessible and within the width', async ({ page }) => {
	const errors = await open(page);

	await expect(page.locator(`${ROOT} [data-fd-component="button"]`).first()).toBeVisible();
	await expect(page.locator(`${ROOT} [data-fd-component="table"]`)).toBeAttached();
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, ROOT);
	expect(errors).toEqual([]);
});

test('a modal is a native modal dialog: Escape closes it and focus goes back', async ({ page }) => {
	await open(page);

	const trigger = page.getByRole('button', { name: 'Open modal' });

	await trigger.click();

	const dialog = page.getByRole('dialog', { name: 'Quick edit' });

	await expect(dialog).toBeVisible();
	expect(await dialog.evaluate((element) => element.matches('dialog:modal'))).toBe(true);
	await expect(dialog.getByRole('textbox', { name: 'Product name' })).toBeFocused();

	await page.keyboard.press('Escape');

	await expect(dialog).toBeHidden();
	await expect(trigger).toBeFocused();
});

test('a select inside a modal lists its options above the dialog', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Open modal' }).click();

	const dialog = page.getByRole('dialog', { name: 'Quick edit' });

	await dialog.getByRole('combobox', { name: 'Order status' }).click();

	const option = page.getByRole('option', { name: 'Completed' });

	await expect(option).toBeVisible();
	await option.click();
	await expect(dialog.getByRole('combobox', { name: 'Order status' })).toContainText('Completed');
});

test('a date is typed or picked on the calendar of the kit, not on the one of the browser', async ({ page, isMobile }) => {
	await open(page);

	const field = page.getByRole('textbox', { name: 'Expiry date' });

	await expect(field).toHaveAttribute('type', 'text');
	await expect(field).toHaveValue('11/28/2026');
	await field.click();

	const calendar = page.getByRole('dialog', { name: 'Choose a date' });

	await expect(calendar.getByRole('grid', { name: 'November 2026' })).toBeVisible();
	await expectAccessible(page, '[data-fd-component="calendar"]');
	await calendar.getByRole('button', { name: /November 12, 2026/ }).click();
	await expect(calendar).toBeHidden();
	await expect(field).toHaveValue('11/12/2026');

	// On a phone the field does not raise the keyboard: the date is picked on the sheet.
	if (!isMobile) {
		await field.fill('12/3/26');
		await field.blur();
		await expect(field).toHaveValue('12/03/2026');

		// What is not a date leaves the field as it was.
		await field.fill('02/30/2026');
		await field.blur();
		await expect(field).toHaveValue('12/03/2026');
	}
});

test('a period is two days picked on the calendar and applied, or cleared', async ({ page }) => {
	await open(page);

	const trigger = page.getByRole('button', { name: /^Period Nov 5/ });

	await trigger.click();

	const panel = page.getByRole('dialog', { name: 'Choose a period' });

	await expect(panel.getByRole('textbox', { name: 'Start date' })).toHaveValue('11/05/2026');
	await panel.getByRole('button', { name: /November 20, 2026/ }).click();
	await panel.getByRole('button', { name: /November 10, 2026/ }).click();
	// Picked end first: the two days are put in order.
	await expect(panel.getByRole('textbox', { name: 'Start date' })).toHaveValue('11/10/2026');
	await expect(panel.getByRole('textbox', { name: 'End date' })).toHaveValue('11/20/2026');
	await expectNoHorizontalScroll(page);
	await panel.getByRole('button', { name: 'Apply' }).click();
	await expect(panel).toBeHidden();

	const applied = page.getByRole('button', { name: /^Period Nov 10/ });

	await expect(applied).toBeVisible();
	await applied.click();
	await panel.getByRole('button', { name: 'Clear' }).click();
	await expect(page.getByRole('button', { name: 'Period Any date' })).toBeVisible();
});

test('the actions menu opens next to its trigger and closes on a click outside', async ({ page, isMobile }) => {
	await open(page);

	const trigger = page.getByRole('button', { name: 'Actions', exact: true });

	await trigger.scrollIntoViewIfNeeded();
	await trigger.click();

	const item = page.getByRole('menuitem', { name: 'Duplicate' });

	await expect(item).toBeVisible();

	if (isMobile) {
		// On a phone the menu is a bottom sheet: a modal dialog.
		expect(await page.locator(`${ROOT} dialog[data-fd-variant="sheet"][open]`).evaluate((element) => element.matches(':modal'))).toBe(true);
		await page.keyboard.press('Escape');
	} else {
		await page.mouse.click(5, 5);
	}

	await expect(item).toBeHidden();
});

test('toasts pile up in the corner, fan out under the pointer and close by hand', async ({ page, isMobile }) => {
	await open(page);

	const trigger = page.getByRole('button', { name: 'Show a toast' });
	const stack = page.locator('[data-fd-component="toast-stack"]');
	const toasts = stack.locator('[data-fd-component="toast"]');
	const front = stack.locator('[data-fd-front="true"]');

	await trigger.click();
	await trigger.click();

	await expect(toasts).toHaveCount(2);
	await expect(front).toContainText('Your changes are live.');
	await expect(stack).toHaveAttribute('data-fd-expanded', 'false');
	// In the pile the older toast is an edge behind the front one, not a second box above it.
	await expect.poll(async () => (await toasts.first().boundingBox())!.y - (await front.boundingBox())!.y).toBeGreaterThan(-20);
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '[data-fd-component="toast-stack"]');

	// A touch screen has no pointer to rest on the pile: the list opens with the focus instead.
	if (isMobile) {
		await front.getByRole('button', { name: 'Close' }).focus();
	} else {
		await front.hover();
	}

	await expect(stack).toHaveAttribute('data-fd-expanded', 'true');
	await expect.poll(async () => (await front.boundingBox())!.y - (await toasts.first().boundingBox())!.y).toBeGreaterThan(40);

	// While the list is open the countdown is stopped: both outlive their four seconds.
	await page.waitForTimeout(4500);
	await expect(toasts).toHaveCount(2);

	await front.getByRole('button', { name: 'Close' }).click();
	await expect(toasts).toHaveCount(1);
	await toasts.getByRole('button', { name: 'Close' }).click();
	await expect(toasts).toHaveCount(0);
});

test('a toast takes the tone it was shown with, and an action answers and closes it', async ({ page }) => {
	await open(page);

	const stack = page.locator('[data-fd-component="toast-stack"]');
	const front = stack.locator('[data-fd-front="true"]');

	for (const [button, tone] of [['Success', 'success'], ['Error', 'error'], ['Warning', 'warning'], ['Information', 'info']]) {
		await page.getByRole('button', { name: button, exact: true }).click();
		await expect(front).toHaveAttribute('data-fd-variant', tone);
		// A toast that only informs brings no action.
		await expect(front.locator('[data-fd-action="toast-action"]')).toHaveCount(0);
		await front.getByRole('button', { name: 'Close' }).click();
		await expect(stack.locator('[data-fd-component="toast"]')).toHaveCount(0);
	}

	await page.getByRole('button', { name: 'With actions' }).click();
	await expect(front).toContainText('Order deleted.');
	await expect(front.getByRole('button', { name: 'View order' })).toBeVisible();
	// The toast fades in: measured halfway, its muted text fails the contrast it passes once opaque.
	await expect(front).toHaveCSS('opacity', '1');
	await expectNoHorizontalScroll(page);
	await expectAccessible(page, '[data-fd-component="toast-stack"]');

	// The action runs (here it shows another toast) and the one it belonged to is gone.
	await front.getByRole('button', { name: 'Undo' }).click();
	await expect(stack.locator('[data-fd-component="toast"]')).toHaveCount(1);
	await expect(front).toHaveAttribute('data-fd-variant', 'info');
});

test('the drawer closes on a click on the backdrop', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Open drawer' }).click();

	const drawer = page.getByRole('dialog', { name: 'Filters' });

	await expect(drawer).toBeVisible();

	// The backdrop is on the left of a right-side drawer.
	await page.mouse.click(4, 400);

	await expect(drawer).toBeHidden();
});

test('dark mode restyles the kit through its tokens', async ({ page }) => {
	await open(page);

	const card = page.locator(`${ROOT} [data-fd-component="card"]`).first();
	const light = await card.evaluate((element) => getComputedStyle(element).backgroundColor);

	await page.evaluate(() => document.body.classList.add('dark'));

	const dark = await card.evaluate((element) => getComputedStyle(element).backgroundColor);

	expect(dark).not.toBe(light);
	await expectAccessible(page, ROOT);
});
