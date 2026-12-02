/**
 * The text of an HTML fragment the REST API returned (`title.rendered`, `excerpt.rendered`), with
 * entities decoded (`&#8217;` → ’) and tags dropped.
 *
 * Parsed inside a `<template>`, whose content is inert: scripts do not run and images do not load,
 * so this is safe on any string. Reading text out of *our* API response is not reading WordPress
 * markup (AGENTS.md, section 1).
 *
 * @param html The fragment.
 */
export function htmlToText(html: string): string {
	const template = document.createElement('template');

	template.innerHTML = html;

	return template.content.textContent?.trim() ?? '';
}
