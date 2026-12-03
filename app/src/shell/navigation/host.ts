import { useQueryCache } from '@pinia/colada';
import type { Pinia } from 'pinia';
import { ref } from 'vue';
import { setRestNonce } from '@/core/api';
import { bootJson, setScreenBoot } from '@/core/boot';
import { canLeaveScreen } from '@/core/leave';
import { hasActiveScreen, unmountActiveScreen } from '@/core/mount';
import { fetchScreen, type ScreenContext } from '@/core/screenContext';
import { resolveScreen, screenKey } from '@/shared/navigation/screens';
import { SCREEN_LOADERS, screenOfEntry, type ScreenModule } from './loaders';

/**
 * The shell as host: it shows another screen of the panel without the browser loading a document.
 *
 * The sidebar and the top bar stay as they are; what is swapped is the screen inside `#wpcontent`.
 * Every address stays a real wp-admin address (`history.pushState`), so a reload, a new tab or a
 * pasted link land on the page WordPress serves there, exactly as before.
 *
 * The rule that keeps this safe: whenever anything is not as expected — the address is not a screen
 * the shell hosts, the server answers something else, the screen fails to mount — the browser is
 * sent to the address with a normal page load. The worst case is the navigation there was before.
 */

/** Element the screens live in; the shell moved it inside its own frame. */
const CONTENT_ID = 'wpcontent';

/** Stores that belong to the document, not to a screen: the cache, the session, the shared dialogs. */
const KEPT_STORES = /^(_pc_|session$|confirm$|media-picker$)/;

/** How long the bar waits for the screen's first requests before it lets go. */
const SETTLE_TIMEOUT = 8000;
const SETTLE_POLL = 60;

/** Whether a navigation is under way; drives the progress bar. */
const navigating = ref(false);

/** The address being shown. The menu marks its current item from it. */
const location = ref(typeof window === 'undefined' ? '' : window.location.href);

/** The title of the screen just shown, for a status region to announce. */
const announcement = ref('');

let pinia: Pinia | null = null;
let adminUrl = '';
let installed = false;
let current = '';
let run = 0;
let abort: AbortController | null = null;
/** Store ids that existed before the hosted screen mounted; what came after is the screen's. */
let storesBefore: Set<string> | null = null;
let listeners: Array<(context: ScreenContext) => void> = [];
/** The body classes of the screen on the page, to take away when it goes. */
let bodyClasses: string[] = [];

const classList = (classes: string): string[] => classes.split(' ').filter(Boolean);

/** Give the body the classes plugins add for the screen, in place of the previous screen's. */
function swapBodyClasses(classes: string): void {
	const next = classList(classes);

	document.body.classList.remove(...bodyClasses.filter((name) => !next.includes(name)));
	document.body.classList.add(...next);
	bodyClasses = next;
}

/** The way out of every doubt: the navigation the browser would have done by itself. */
let loadPage = (address: string): void => window.location.assign(address);

/** Whether an address is a screen the shell can show from where the page is now. */
function isHosted(address: string): boolean {
	// From a native page there is nothing to swap: its own scripts own the content.
	return installed && hasActiveScreen() && resolveScreen(address, adminUrl) !== null && resolveScreen(current, adminUrl) !== null;
}

/** Take down what the previous screen created in the shared Pinia, so the next visit starts fresh. */
function disposeScreenStores(): void {
	if (!pinia || !storesBefore) {
		return;
	}

	for (const [id, store] of [...pinia._s]) {
		if (!storesBefore.has(id) && !KEPT_STORES.test(id)) {
			store.$dispose();
			delete pinia.state.value[id];
		}
	}

	storesBefore = null;
}

/** Resolve once the screen's first requests are back, or after {@link SETTLE_TIMEOUT}. */
function settled(): Promise<void> {
	const cache = pinia ? useQueryCache(pinia) : null;
	const started = Date.now();

	return new Promise((resolve) => {
		const check = () => {
			const loading = cache?.getEntries().some((entry) => entry.asyncStatus.value === 'loading') ?? false;

			if (!loading || Date.now() - started > SETTLE_TIMEOUT) {
				resolve();
			} else {
				window.setTimeout(check, SETTLE_POLL);
			}
		};

		// The screen asks for its data as it mounts; look after it had the chance to.
		window.setTimeout(check, SETTLE_POLL);
	});
}

/** Swap the screen in the page for the one the server described. */
function show(module: ScreenModule, context: ScreenContext, address: string, push: boolean): boolean {
	const content = document.getElementById(CONTENT_ID);

	if (!content || !pinia) {
		return false;
	}

	unmountActiveScreen();
	disposeScreenStores();

	const mountPoint = document.createElement('div');

	mountPoint.id = context.mount;
	// Everything of the previous screen goes: its mount point, its JSON blocks, native leftovers.
	content.replaceChildren(mountPoint);

	if (push) {
		window.history.pushState(null, '', address);
	}

	setScreenBoot({ attrs: context.attrs, json: context.json });
	storesBefore = new Set(pinia._s.keys());

	if (!module.mount({ pinia })) {
		return false;
	}

	current = window.location.href;
	location.value = current;

	if (context.title) {
		document.title = context.title;
	}

	swapBodyClasses(context.body_class);
	// A panel that no longer reloads outlives the nonce its page was printed with.
	setRestNonce(context.rest_nonce);

	window.scrollTo(0, 0);
	// Keyboard and screen reader users start at the new screen, not at the link they left behind.
	content.tabIndex = -1;
	content.focus({ preventScroll: true });
	announcement.value = context.title;
	listeners.forEach((listener) => listener(context));

	return true;
}

/**
 * Go to an address: in place when it is a screen the shell hosts, with a page load otherwise.
 *
 * @param address Where to go, absolute or relative to the current address.
 * @param options.push Add a history entry (default). Off when the browser already moved, on back
 *                     and forward.
 */
export async function navigate(address: string, options: { push?: boolean } = {}): Promise<void> {
	const target = new URL(address, window.location.href).href;
	const push = options.push !== false;

	if (!isHosted(target)) {
		loadPage(target);

		return;
	}

	if (!(await canLeaveScreen())) {
		if (!push) {
			// The browser already moved; put the address back on the screen that stays.
			window.history.pushState(null, '', current);
		}

		return;
	}

	const mine = ++run;

	abort?.abort();
	abort = new AbortController();
	navigating.value = true;

	try {
		// The address only suggests a screen (several share a file); the code of the likely one is
		// fetched alongside the data, so that in the usual case neither waits for the other.
		const guess = resolveScreen(target, adminUrl)!.name;
		const [guessed, answer] = await Promise.all([loadScreen(guess), fetchScreen(target, abort.signal)]);

		if (mine !== run) {
			return;
		}

		if (answer.kind === 'redirect') {
			navigating.value = false;
			await navigate(answer.to, { push });

			return;
		}

		if (answer.kind !== 'screen') {
			loadPage(target);

			return;
		}

		// The server names the screen. When it is not the one the address suggested, its code is fetched now.
		const name = screenOfEntry(answer.context.entry);
		const module = name === guess ? guessed : await loadScreen(name);

		if (mine !== run) {
			return;
		}

		if (!module || !show(module, answer.context, target, push)) {
			loadPage(target);

			return;
		}

		await settled();
	} catch {
		loadPage(target);
	} finally {
		if (mine === run) {
			navigating.value = false;
		}
	}
}

/** The code of a screen, or `null` when the shell hosts none by that name or it failed to load. */
function loadScreen(name: string): Promise<ScreenModule | null> {
	return SCREEN_LOADERS[name]?.().catch(() => null) ?? Promise.resolve(null);
}

/** Whether a click should be left to the browser: not a plain left click, or already handled. */
function isPlainClick(event: MouseEvent): boolean {
	return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function onClick(event: MouseEvent): void {
	if (!isPlainClick(event) || !(event.target instanceof Element)) {
		return;
	}

	const link = event.target.closest<HTMLAnchorElement>('a[href]');

	if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) {
		return;
	}

	// A fragment of the address already shown is a route inside the screen: its router's business.
	if (link.getAttribute('href')?.startsWith('#') || !isHosted(link.href)) {
		return;
	}

	event.preventDefault();
	void navigate(link.href);
}

function onPopState(event: PopStateEvent): void {
	// Same document address: the fragment changed, which is the screen's own router moving.
	if (!current || screenKey(window.location.href) === screenKey(current)) {
		current = window.location.href;
		location.value = current;

		return;
	}

	// The screen on the page has a router listening too, and this address is not one of its routes.
	event.stopImmediatePropagation();

	if (resolveScreen(window.location.href, adminUrl)) {
		void navigate(window.location.href, { push: false });
	} else {
		window.location.reload();
	}
}

/**
 * Start hosting: follow links to hosted screens in place, and the browser's back and forward.
 *
 * @param options.pinia The shell's Pinia, which hosted screens share.
 * @param options.adminUrl The site's `wp-admin/` URL.
 * @param options.loadPage How to load an address as a page (default: `location.assign`); a test passes its own.
 * @returns A function that stops hosting.
 */
export function installScreenHost(options: { pinia: Pinia; adminUrl: string; loadPage?: (address: string) => void }): () => void {
	pinia = options.pinia;
	loadPage = options.loadPage ?? loadPage;
	adminUrl = options.adminUrl;
	current = window.location.href;
	location.value = current;
	installed = true;
	// What the page itself was given, so the first swap knows what to take away.
	bodyClasses = classList(bootJson<{ body_class?: string } | null>('fd-screen', null)?.body_class ?? '');

	// Bubble phase on the document: a router link or a button inside a link has had its say by then.
	document.addEventListener('click', onClick);
	// Capture phase, to hear of a move to another screen before the router of the one on the page.
	window.addEventListener('popstate', onPopState, { capture: true });

	return () => {
		document.removeEventListener('click', onClick);
		window.removeEventListener('popstate', onPopState, { capture: true });
		abort?.abort();
		installed = false;
		pinia = null;
		storesBefore = null;
		listeners = [];
		navigating.value = false;
	};
}

/**
 * Be told when the shell has shown a screen, with the data the server sent for it.
 *
 * @param listener Called after the screen is mounted.
 * @returns A function that stops the listening.
 */
export function onScreenShown(listener: (context: ScreenContext) => void): () => void {
	listeners.push(listener);

	return () => {
		listeners = listeners.filter((item) => item !== listener);
	};
}

/** What the shell draws from the host: the progress bar, the current menu item, the announcement. */
export function useScreenHost() {
	return { navigating, location, announcement, navigate };
}
