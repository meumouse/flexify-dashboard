import { useQuery } from '@pinia/colada';
import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue';
import { useApi } from '@/core/api';
import { errorMessage } from '@/core/errors';
import { buildObjectFieldsUrl, changedValues, readObjectFields, valuesOf, type ExtensionFieldGroup, type FieldsTarget, type FieldValues } from '@/shared/wp/objectFields';
import { useSessionStore } from '@/stores/session';
import { useToasts } from './useToasts';

/**
 * The fields other plugins add to the form of an object, for a form that saves that object itself
 * (`Rest\ObjectFields`).
 *
 * A screen saves its object at a moment of its own, and these fields are saved after it, once the
 * object has an id:
 *
 *     const term = await save(...);
 *     await fields.save(term.id);
 *
 * With no field added to the object, `groups` is empty and `save` answers `true` without asking
 * anything. A form that fails to read them is a form without them, never a form that fails.
 *
 * @param target The object, or `null` while there is none (a dialog that is closed).
 */
export function useExtensionFields(target: MaybeRefOrGetter<FieldsTarget | null>) {
	const { wp } = useApi();
	const session = useSessionStore();
	const toasts = useToasts();
	const address = (to: FieldsTarget) => buildObjectFieldsUrl(session.urls.admin, session.rest.nonce, to);

	const query = useQuery<ExtensionFieldGroup[]>({
		key: () => ['object-fields', toValue(target)?.scope ?? '', toValue(target)?.id ?? 0, toValue(target)?.type ?? ''],
		enabled: () => toValue(target) !== null,
		query: async () => readObjectFields(await wp.requestUrl<unknown>('GET', address(toValue(target) as FieldsTarget))),
	});

	const groups = computed(() => (toValue(target) ? (query.data.value ?? []) : []));
	/** What the form holds, by field id. */
	const draft = ref<FieldValues>({});
	const saving = ref(false);

	/** Start over from what is stored. */
	function reset(): void {
		draft.value = valuesOf(groups.value);
	}

	watch(groups, reset, { immediate: true });

	const changes = () => changedValues(groups.value, draft.value);

	return {
		groups,
		draft,
		reset,
		/** Whether the form holds something that is not stored. */
		dirty: computed(() => Object.keys(changes()).length > 0),
		/** Whether the fields are being stored. */
		busy: computed(() => saving.value),
		/**
		 * Store what changed, on the object the form just saved.
		 *
		 * @param id The object's id, when the target did not have one yet (it was being created).
		 * @returns Whether everything was stored; a failure is toasted.
		 */
		async save(id?: number): Promise<boolean> {
			const to = toValue(target);
			const values = changes();

			if (!to || !Object.keys(values).length) {
				return true;
			}

			saving.value = true;

			try {
				const stored = readObjectFields(await wp.requestUrl<unknown>('POST', address({ ...to, id: id ?? to.id }), { values }));

				// The same object: what it answered is what is stored now.
				if ((id ?? to.id) === to.id) {
					query.data.value = stored;
				}

				return true;
			} catch (error) {
				toasts.error(errorMessage(error));

				return false;
			} finally {
				saving.value = false;
			}
		},
	};
}
