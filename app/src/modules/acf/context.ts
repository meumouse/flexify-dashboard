import { inject, provide, reactive, toValue, type InjectionKey, type MaybeRefOrGetter } from 'vue';
import type { AcfTarget } from './api';
import type { AcfRef, AcfRefs } from './types';

/**
 * What a form of Advanced Custom Fields shares with the controls inside it.
 *
 * A field that points at something else (a post, a term, a user, a file) stores an id, and the
 * control shows a title. The titles of what is stored come with the form (`refs`); the title of
 * something just chosen is known where it was chosen. Both are read here, so a control deep in a
 * group or a tab needs no prop of its own for them. The target is there for the controls that ask
 * the server for choices.
 */
export interface AcfFormContext {
	/** The object the form is about, or `null` while there is none. */
	target: () => AcfTarget | null;
	/** What a stored or just chosen value points at. */
	refOf: (fieldKey: string, value: string) => AcfRef | undefined;
	/** Keep what a value just chosen points at. */
	remember: (fieldKey: string, ref: AcfRef) => void;
}

const contextKey: InjectionKey<AcfFormContext> = Symbol('fd-acf-form');

function createContext(target: MaybeRefOrGetter<AcfTarget | null>, refs: () => AcfRefs | undefined): AcfFormContext {
	const chosen = reactive(new Map<string, AcfRef>());
	const id = (fieldKey: string, value: string) => `${fieldKey}:${value}`;

	return {
		target: () => toValue(target),
		refOf: (fieldKey, value) => chosen.get(id(fieldKey, value)) ?? refs()?.[fieldKey]?.find((ref) => ref.value === value),
		remember: (fieldKey, ref) => void chosen.set(id(fieldKey, ref.value), ref),
	};
}

/**
 * Share a form with the controls under the component that calls this.
 *
 * @param target The object the form is about.
 * @param refs What the stored ids point at, by field key, as the form's route answered.
 */
export function provideAcfContext(target: MaybeRefOrGetter<AcfTarget | null>, refs: () => AcfRefs | undefined): AcfFormContext {
	const context = createContext(target, refs);

	provide(contextKey, context);

	return context;
}

/** The form a control is in. Outside one, a control still remembers what it chose itself. */
export function useAcfContext(): AcfFormContext {
	return inject(contextKey, null) ?? createContext(null, () => undefined);
}
