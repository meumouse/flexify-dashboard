import { useQueryCache } from '@pinia/colada';
import { ref, toValue, type MaybeRefOrGetter } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { useNamespace } from '@/core/api';
import { errorMessage } from '@/core/errors';
import { __ } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import type { SettingsValues } from '@/shared/settings/schema';
import { requestBody, type OrderPanelAction } from '@/shared/woo/orderPanels';
import { orderKeys } from '../queries';

/**
 * Runs the buttons of the panels extensions add to an order: asks the confirmation the action
 * declares, calls the extension's own route and, whatever it changed (status, notes, meta), fetches
 * the order, its context and its notes again.
 *
 * @param orderId The order the panels belong to.
 * @returns `run`, and `running`: the id of the action under way, or an empty string.
 */
export function useOrderPanelAction(orderId: MaybeRefOrGetter<number>) {
	const cache = useQueryCache();
	const toasts = useToasts();
	const confirm = useConfirm();
	const running = ref('');

	/**
	 * Run an action with a request.
	 *
	 * @param key Identifies the action while it runs (panel and action id).
	 * @param action The action.
	 * @param values The form's values, when the action submits one.
	 * @param prompt The value typed in the action's prompt; its dialog already asked the confirmation.
	 * @returns Whether the request succeeded.
	 */
	async function run(key: string, action: OrderPanelAction, values: SettingsValues = {}, prompt?: string): Promise<boolean> {
		const request = action.request;

		if (!request) {
			return false;
		}

		if (action.confirm && prompt === undefined && !(await confirm({ title: action.confirm, confirmLabel: action.label, danger: action.variant === 'danger' }))) {
			return false;
		}

		running.value = key;

		try {
			const body = requestBody(request, values, action.prompt && prompt !== undefined ? { name: action.prompt.name, value: prompt } : undefined);
			const response = await useNamespace(request.namespace).request<{ message?: unknown } | null>(request.method, request.route, request.method === 'GET' ? undefined : body);
			const message = typeof response?.message === 'string' && response.message ? response.message : __('Done');

			toasts.success(message, { title: action.label });

			const id = toValue(orderId);

			refreshQueries(cache, orderKeys.order(id), orderKeys.context(id), orderKeys.notes(id));

			return true;
		} catch (error) {
			toasts.error(errorMessage(error), { title: action.label });

			return false;
		} finally {
			running.value = '';
		}
	}

	return { run, running };
}
