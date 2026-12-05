import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { ApiError } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { useAcfForm, useSaveAcf, useValidateAcf, type AcfTarget } from './api';
import { provideAcfContext } from './context';
import type { AcfValues } from './types';
import { cloneValues, drawnGroups, payloadOf } from './values';

/**
 * The fields Advanced Custom Fields adds to an object, for a form that saves that object itself.
 *
 * A screen saves its object at a moment of its own, and the fields are saved after it, once the
 * object has an id. So the screen asks in two steps:
 *
 *     if (!(await acf.validate())) return;      // before the object is saved
 *     const term = await save(...);
 *     await acf.save(term.id);                  // after, with the id
 *
 * A screen that edits an object that already exists reads `dirty` beside its own changes, and
 * skips the second step when it is `false`.
 *
 * A value ACF refuses stops at the first step, with its message under the field, and the object
 * is not saved with half of its fields. Without ACF, or with no field group at the object, both
 * steps answer `true` and ask nothing.
 *
 * @param target The object, or `null` while there is none (a dialog that is closed).
 */
export function useAcfSection(target: MaybeRefOrGetter<AcfTarget | null>) {
	const form = useAcfForm(target);
	const validation = useValidateAcf();
	const saving = useSaveAcf();
	const toasts = useToasts();

	// The controls under the form read the titles of what is stored, and ask choices for this object.
	provideAcfContext(target, () => form.data.value?.refs);

	/** What the form holds, by field key. */
	const draft = ref<AcfValues>({});
	/** Messages by field key, from the route that refused the values. */
	const errors = ref<Record<string, string>>({});

	const groups = computed(() => drawnGroups(form.data.value?.groups));
	/** Labels of the fields the panel does not draw: they are edited on the classic screen. */
	const undrawn = computed(() => (form.data.value?.undrawn ?? []).map((field) => field.label));

	/** Start over from what is stored. A form that opens again calls it: the query may not have changed. */
	function reset(): void {
		draft.value = cloneValues(form.data.value?.values ?? {});
		errors.value = {};
	}

	watch(() => form.data.value, reset, { immediate: true });

	/** What a save sends: every group's fields that are drawn, editable and showing. */
	const payloadFrom = (values: AcfValues): AcfValues => groups.value.reduce<AcfValues>((all, group) => Object.assign(all, payloadOf(group.fields, values)), {});
	const payload = (): AcfValues => payloadFrom(draft.value);

	/** Whether the form holds something that is not stored: for a screen that warns before leaving. */
	const dirty = computed(() => groups.value.length > 0 && JSON.stringify(payload()) !== JSON.stringify(payloadFrom(form.data.value?.values ?? {})));

	/** Run a request. A refusal leaves its messages under the fields; any other failure is toasted. */
	async function run(request: () => Promise<unknown>): Promise<boolean> {
		errors.value = {};

		try {
			await request();

			return true;
		} catch (error) {
			errors.value = error instanceof ApiError ? error.fields : {};
			toasts.error(errorMessage(error));

			return false;
		}
	}

	/** Check the values without storing them. `false` when one was refused. */
	async function validate(): Promise<boolean> {
		const current = toValue(target);

		return !current || !groups.value.length || run(() => validation.mutateAsync({ target: current, values: payload() }));
	}

	/**
	 * Store the values.
	 *
	 * @param id Id of the object, now that it is saved.
	 */
	async function save(id: number): Promise<boolean> {
		const current = toValue(target);

		return !current || !groups.value.length || run(() => saving.mutateAsync({ target: { ...current, id }, values: payload() }));
	}

	const busy = computed(() => validation.isLoading.value || saving.isLoading.value);

	return { groups, undrawn, draft, errors, dirty, reset, validate, save, busy };
}

/** What {@link useAcfSection} answers. */
export type AcfSection = ReturnType<typeof useAcfSection>;
