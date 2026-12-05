import { useQueryCache } from '@pinia/colada';
import type { Pinia } from 'pinia';
import { ref } from 'vue';
import { setRestNonce } from '@/core/api';
import { bootJson, setScreenBoot } from '@/core/boot';
import { canLeaveScreen } from '@/core/leave';
import { hasActiveScreen, unmountActiveScreen } from '@/core/mount';
import { fetchScreen, type ScreenAnswer, type ScreenContext } from '@/core/screenContext';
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

/** Stores that belong to the document, not to a screen: the cache, the session, the shared dialogs, the card layouts. */
const KEPT_STORES = /^(_pc_|session$|confirm$|media-picker$|screen-layout$)/;

/** How long the bar waits for the screen's first requests before it lets go. */
const SETTLE_TIMEOUT = 8000;
const SETTLE_POLL = 60;

/** How long an answer asked for on press stays good for the click that follows. */
const HEAD_START = 5000;

/** After this long a page load that never left the page (a download) gives the bar back. */
const LEAVE_TIMEOUT = 10_000;

/** Whether a navigation is under way; drives the progress bar. */
const navigating = ref(false);

/** The address being shown. The menu marks its current item from it. */
const location = ref(typeof window === 'undefined' ? '' : window.location.href);

/** The title of the screen just shown, for a status region to announce. */
const announcement = ref('');

let pinia: Pinia | null = null;
let adminUrl = '';
let installed = false;
/** Whether hosted screens are swapped in place. Off, the host only draws the bar over page loads. */
let inPlace = true;
/** The browser is on its way to another document; the bar stays up until it gets there. */
let leaving = false;
let leaveTimer: number | undefined;
/** The answer asked for when a link was pressed, for the click about to come. */
let headStart: { target: string; answer: Promise<ScreenAnswer>; at: number } | null = null;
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

let assign = (address: string): void => window.location.assign(address);

/** Keep the bar up while the browser loads another document, which is a wait like any other. */
function showLeaving(): void {
	leaving = true;
	navigating.value = true;
	window.clearTimeout(leaveTimer);
	// A link that turns out to be a download leaves nothing: the page stays, and so would the bar.
	leaveTimer = window.setTimeout(stopLeaving, LEAVE_TIMEOUT);
}

function stopLeaving(): void {
	window.clearTimeout(leaveTimer);

	if (leaving) {
		leaving = false;
		navigating.value = false;
	}
}

/** The way out of every doubt: the navigation the browser would have done by itself. */
function loadPage(address: string): void {
	showLeaving();
	assign(address);
}

/** Whether an address is a screen the shell can show from where the page is now. */
function isHosted(address: string): boolean {
	// From a native page there is nothing to swap: its own scripts own the content.
	return installed && inPlace && hasActiveScreen() && resolveScreen(address, adminUrl) !== null && resolveScreen(current, adminUrl) !== null;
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

/**
 * Swap the screen, cross-fading the old one into the new where the browser can (a view transition:
 * the frame around the screen is the same before and after, so only the screen is seen to change).
 *
 * @returns Whether the screen mounted.
 */
async function swap(module: ScreenModule, context: ScreenContext, address: string, push: boolean): Promise<boolean> {
	const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

	if (calm || typeof document.startViewTransition !== 'function') {
		return show(module, context, address, push);
	}

	let shown = false;

	try {
		await document.startViewTransition(() => {
			shown = show(module, context, address, push);
		}).updateCallbackDone;
	} catch {
		// The transition is decoration: a browser that refuses it (a hidden tab, another one running)
		// still ran the callback, or the swap runs now.
		shown ||= show(module, context, address, push);
	}

	return shown;
}

/** Put the screen the server described in the page, in place of the one there. */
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
		const pressed = headStart && headStart.target === target && Date.now() - headStart.at < HEAD_START ? headStart.answer : null;

		headStart = null;

		const [guessed, answer] = await Promise.all([loadScreen(guess), pressed ?? fetchScreen(target, abort.signal)]);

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

		if (!module || !(await swap(module, answer.context, target, push))) {
			loadPage(target);

			return;
		}

		await settled();
	} catch {
		loadPage(target);
	} finally {
		if (mine === run && !leaving) {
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

/**
 * The link an event is on, when following it changes what this window shows: not one that opens
 * elsewhere or saves a file, and not a fragment of the address already shown (a route inside the
 * screen, which is its router's business).
 */
function linkOf(event: Event): HTMLAnchorElement | null {
	const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;

	if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download') || link.getAttribute('href')?.startsWith('#')) {
		return null;
	}

	return link;
}

function onClick(event: MouseEvent): void {
	const link = isPlainClick(event) ? linkOf(event) : null;

	if (!link) {
		return;
	}

	if (isHosted(link.href)) {
		event.preventDefault();
		void navigate(link.href);
	} else if (new URL(link.href).origin === window.location.origin && screenKey(link.href) !== screenKey(window.location.href)) {
		// The browser takes it from here; the bar covers the wait for the next document.
		showLeaving();
	}
}

/** The pointer is over a link to a hosted screen: fetch its code, which costs the server nothing. */
function onPointerOver(event: Event): void {
	const link = linkOf(event);

	if (link && isHosted(link.href)) {
		void loadScreen(resolveScreen(link.href, adminUrl)!.name);
	}
}

/**
 * The link is being pressed: ask for the screen now. The click comes a tenth of a second later, and
 * a press that never becomes one is rare — unlike a hover, which would have the server draw a page
 * for every menu item the pointer crosses.
 */
function onPointerDown(event: PointerEvent): void {
	const link = event.button === 0 ? linkOf(event) : null;

	if (link && isHosted(link.href)) {
		const target = link.href;

		headStart = { target, answer: fetchScreen(target), at: Date.now() };
	}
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
 * @param options.inPlace Swap hosted screens in place (default). Off, every link loads its page and
 *                        the host only draws the bar over the wait.
 * @param options.loadPage How to load an address as a page (default: `location.assign`); a test passes its own.
 * @returns A function that stops hosting.
 */
export function installScreenHost(options: { pinia: Pinia; adminUrl: string; inPlace?: boolean; loadPage?: (address: string) => void }): () => void {
	pinia = options.pinia;
	assign = options.loadPage ?? assign;
	inPlace = options.inPlace !== false;
	adminUrl = options.adminUrl;
	current = window.location.href;
	location.value = current;
	installed = true;
	// What the page itself was given, so the first swap knows what to take away.
	bodyClasses = classList(bootJson<{ body_class?: string } | null>('fd-screen', null)?.body_class ?? '');

	// Bubble phase on the document: a router link or a button inside a link has had its say by then.
	document.addEventListener('click', onClick);
	document.addEventListener('pointerover', onPointerOver, { passive: true });
	document.addEventListener('pointerdown', onPointerDown, { passive: true });
	// A page restored from the back/forward cache comes back as it was left: with the bar up.
	window.addEventListener('pageshow', stopLeaving);
	// Capture phase, to hear of a move to another screen before the router of the one on the page.
	window.addEventListener('popstate', onPopState, { capture: true });

	return () => {
		document.removeEventListener('click', onClick);
		document.removeEventListener('pointerover', onPointerOver);
		document.removeEventListener('pointerdown', onPointerDown);
		window.removeEventListener('pageshow', stopLeaving);
		stopLeaving();
		headStart = null;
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
