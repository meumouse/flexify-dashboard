import { computed, onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { useSaveSeo, useSeoActive, useSeoForm, useSeoPreviewRequest } from './api';
import type { SeoDraft, SeoPreview, SeoTarget, SeoValues } from './types';
import { changedValues, cloneValues, normalizedRobots } from './values';

/** How long the form rests before the preview is asked again. */
const PREVIEW_DELAY = 500;

/**
 * The SEO fields of an object, for a form that saves that object itself.
 *
 * The fields are the SEO plugin's, so they are stored after the object, once it has an id:
 *
 *     const post = await save(...);
 *     await seo.save(post.id);
 *
 * A screen reads `dirty` beside its own changes, and `state` to know what to draw in the place of
 * the fields: nothing without a plugin (`none`), a placeholder while the form is on its way
 * (`loading`), the way to the plugin's own editor (`unsupported`) or the fields (`ready`).
 *
 * @param target The object, or `null` while there is none (a dialog that is closed).
 * @param object The object's own fields as the screen holds them: the preview resolves the plugin's
 *   variables against them, so a title being typed shows before it is saved.
 */
export function useSeoSection(target: MaybeRefOrGetter<SeoTarget | null>, object: MaybeRefOrGetter<SeoDraft> = {}) {
	const active = useSeoActive();
	const form = useSeoForm(target);
	const saving = useSaveSeo();
	const requestPreview = useSeoPreviewRequest();
	const toasts = useToasts();

	/** What the form holds. */
	const draft = ref<SeoValues>(cloneValues(undefined));
	/** What a search engine would show for it. */
	const preview = ref<SeoPreview>({ title: '', description: '', url: '' });

	const data = computed(() => (toValue(target) ? form.data.value : undefined));
	const plugin = computed(() => data.value?.plugin ?? null);
	const sections = computed(() => data.value?.sections ?? { general: false, advanced: false, social: false });
	const features = computed(() => data.value?.features ?? { focus_keyword: false, cornerstone: false, robots_inherit: 'all' as const, robots_flags: false });

	const state = computed<'none' | 'loading' | 'unsupported' | 'ready'>(() => {
		if (!active || !toValue(target)) {
			return 'none';
		}

		if (!data.value) {
			// A form that failed to load leaves the screen as it is without the plugin.
			return form.error.value ? 'none' : 'loading';
		}

		if (!plugin.value) {
			return 'none';
		}

		// A plugin that keeps every part from this user has no form to show them.
		return data.value.supported && Object.values(sections.value).some(Boolean) ? 'ready' : 'unsupported';
	});

	/** What the save compares against. */
	const stored = computed(() => cloneValues(data.value?.values));

	/** What the preview on screen was made of: the form's texts and the object's own fields. */
	const signature = (): string => JSON.stringify([draft.value.title.trim(), draft.value.description.trim(), toValue(object)]);
	let previewed = '';

	// The preview follows the form after a pause. Each request cancels the one before it: an answer
	// that arrives late would show the text of three letters ago.
	let timer: ReturnType<typeof setTimeout> | undefined;
	let request: AbortController | undefined;

	/** Ask for the preview of what the screen holds, once it rests. */
	function schedule(): void {
		const current = toValue(target);

		clearTimeout(timer);

		// Nothing is previewed for an object the plugin does not edit.
		if (!current || state.value !== 'ready') {
			return;
		}

		timer = setTimeout(() => {
			const asked = signature();

			request?.abort();
			request = new AbortController();

			requestPreview(current, draft.value.title.trim(), draft.value.description.trim(), toValue(object), request.signal)
				.then((answer) => {
					preview.value = answer;
					previewed = asked;
				})
				// A preview that fails keeps the last one; the form still saves.
				.catch(() => undefined);
		}, PREVIEW_DELAY);
	}

	/**
	 * Whether the screen holds the object the server resolved the preview against. A name typed
	 * while the form was on its way is not in it.
	 */
	function screenMatches(): boolean {
		const known = data.value?.subject;
		const held = toValue(object);

		return !known || (['title', 'excerpt'] as const).every((key) => held[key] === undefined || held[key].trim() === (known[key] ?? '').trim());
	}

	/** Start over from what is stored. */
	function reset(): void {
		draft.value = cloneValues(data.value?.values);
		preview.value = { ...(data.value?.preview ?? { title: '', description: '', url: '' }) };

		if (screenMatches()) {
			// The form came with the preview of exactly this: it is not asked again until something changes.
			previewed = signature();
		} else {
			previewed = '';
			schedule();
		}
	}

	const payload = (): Partial<SeoValues> =>
		changedValues({ ...draft.value, robots: normalizedRobots(draft.value.robots, features.value.robots_inherit) }, stored.value, sections.value);

	/** Whether the form holds something that is not stored: for a screen that warns before leaving. */
	const dirty = computed(() => state.value === 'ready' && Object.keys(payload()).length > 0);

	/** Whether a save is the reason the form changed. */
	let justSaved = false;

	watch(
		data,
		(next, previous) => {
			// The same object answered again (the window got the focus back) while the form holds
			// something of its own: what was typed stays.
			if (next && previous && next !== previous && next.object === previous.object && next.id === previous.id && dirty.value && !justSaved) {
				return;
			}

			justSaved = false;
			reset();
		},
		{ immediate: true },
	);

	/**
	 * Store the values.
	 *
	 * @param id Id of the object, now that it is saved.
	 * @returns `false` when the plugin refused them; the failure is already toasted.
	 */
	async function save(id: number): Promise<boolean> {
		const current = toValue(target);

		if (!current || state.value !== 'ready' || !dirty.value) {
			return true;
		}

		try {
			justSaved = true;
			// The answer is the form of the object with its id, and takes its place in the cache.
			await saving.mutateAsync({ target: { ...current, id }, values: payload() });

			return true;
		} catch (error) {
			justSaved = false;
			toasts.error(errorMessage(error));

			return false;
		}
	}

	watch(signature, (next) => {
		clearTimeout(timer);

		if (state.value === 'ready' && next !== previewed) {
			schedule();
		}
	});

	onScopeDispose(() => {
		clearTimeout(timer);
		request?.abort();
	});

	const busy = computed(() => saving.isLoading.value);

	return { state, plugin, others: computed(() => data.value?.others ?? []), sections, features, templates: computed(() => data.value?.templates ?? { title: '', description: '' }), scores: computed(() => data.value?.scores ?? []), draft, preview, dirty, reset, save, busy };
}

/** What {@link useSeoSection} answers. */
export type SeoSection = ReturnType<typeof useSeoSection>;
