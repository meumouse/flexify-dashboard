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

const ALLOWED_TAGS = ['A', 'B', 'BR', 'CODE', 'EM', 'I', 'LI', 'OL', 'P', 'SPAN', 'STRONG', 'UL'];
const DROPPED_TAGS = ['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'TEMPLATE'];

/**
 * HTML the server sent (an order note, a review, the help of a screen), kept to simple formatting
 * and safe links.
 *
 * Parsed inside a `<template>`, whose content is inert: nothing runs and nothing loads while it is
 * cleaned. This cleans HTML our API returned before rendering it; it reads nothing from the page.
 *
 * @param html The fragment.
 */
export function safeHtml(html?: string | null): string {
	const template = document.createElement('template');

	template.innerHTML = html ?? '';

	const clean = (node: Element | DocumentFragment) => {
		[...node.children].forEach((child) => {
			clean(child);

			if (DROPPED_TAGS.includes(child.tagName)) {
				child.remove();
				return;
			}

			if (!ALLOWED_TAGS.includes(child.tagName)) {
				child.replaceWith(...child.childNodes);
				return;
			}

			[...child.attributes].forEach((attribute) => {
				const keepHref = child.tagName === 'A' && attribute.name === 'href' && /^(https?:|mailto:|\/)/i.test(attribute.value.trim());

				if (!keepHref) {
					child.removeAttribute(attribute.name);
				}
			});

			if (child.tagName === 'A') {
				child.setAttribute('target', '_blank');
				child.setAttribute('rel', 'noopener noreferrer');
			}
		});
	};

	clean(template.content);

	const wrapper = document.createElement('div');

	wrapper.append(template.content.cloneNode(true));

	return wrapper.innerHTML;
}
