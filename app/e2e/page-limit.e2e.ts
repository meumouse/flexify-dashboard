import { expect, test } from '@playwright/test';
import { collectErrors, openAdmin } from './support/page';

/**
 * The document ends where the shell ends, whatever a plugin page puts inside it.
 *
 * Headpress's search report hides each chart's data table for screen readers with a Tailwind
 * `sr-only`. A table ignores the 1px height, so the hidden table kept its whole height, placed
 * against `#wpbody`, and the page scrolled hundreds of pixels past the shell into a band with no
 * sidebar and no background. The same markup is injected here on a core screen, so the test does not
 * depend on that plugin being installed.
 */

/** Tailwind's `sr-only`, as a plugin built with Tailwind ships it. */
const SR_ONLY = '.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border-width:0}';

for (const className of ['sr-only', 'screen-reader-text']) {
	test(`a table hidden with .${className} does not stretch the page past the shell`, async ({ page }) => {
		const errors = collectErrors(page);

		// A classic screen keeps WordPress's own `#wpbody`, the frame a plugin page draws in; our
		// own screens replace it.
		await openAdmin(page, 'export-personal-data.php?fd_classic=1');
		await expect(page.locator('.flexify-dashboard-layout')).toBeVisible();
		await expect(page.locator('.flexify-dashboard-layout #wpbody')).toBeAttached();

		const pastTheShell = await page.evaluate(
			({ css, name }) => {
				const style = document.createElement('style');
				style.textContent = css;
				document.head.append(style);

				const rows = Array.from({ length: 80 }, (_, index) => `<tr><th scope="row">Day ${index}</th><td>${index}</td></tr>`).join('');
				const table = document.createElement('table');
				table.className = name;
				table.innerHTML = `<caption>Searches per day</caption><tbody>${rows}</tbody>`;
				// Where a plugin page draws: inside `#wpbody`, which is what the table is placed against.
				document.querySelector('#wpbody')!.append(table);

				const shell = document.querySelector('.flexify-dashboard-layout')!.getBoundingClientRect();

				return document.documentElement.scrollHeight - Math.max(window.innerHeight, shell.bottom + window.scrollY);
			},
			{ css: SR_ONLY, name: className },
		);

		expect(pastTheShell, 'pixels the document scrolls past the shell').toBeLessThanOrEqual(1);
		// Still a table for assistive technology, which `display: block` would have cost it.
		await expect(page.getByRole('table', { name: 'Searches per day' })).toBeAttached();
		expect(errors).toEqual([]);
	});
}
