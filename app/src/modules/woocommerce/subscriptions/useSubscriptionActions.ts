import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { __, _n, sprintf } from '@/core/i18n';
import { isDestructiveAction, type SubscriptionAction, type SubscriptionRow } from '@/shared/woo/subscriptions';
import { useSubscriptionsBulk } from './queries';

/** Icon of each status change, on a row menu, the selection bar and the details header. */
export const ACTION_ICONS: Record<SubscriptionAction, string> = {
	active: 'check-circle',
	'on-hold': 'clock',
	cancel: 'calendar',
	'cancel-now': 'x-circle',
	trash: 'trash',
	untrash: 'undo',
	delete: 'trash',
};

/**
 * What each status change is called. `cancel-now` reads "Cancel now" on a subscription already
 * waiting for the end of its paid period, "Cancel immediately" on the others.
 *
 * @param action The change.
 * @param row The subscription it is for, when there is one.
 */
export function actionLabel(action: SubscriptionAction, row?: Pick<SubscriptionRow, 'status'>): string {
	switch (action) {
		case 'active':
			return __('Reactivate');
		case 'on-hold':
			return __('Suspend');
		case 'cancel':
			return __('Cancel at the end of the paid period');
		case 'cancel-now':
			return row?.status === 'pending-cancel' ? __('Cancel now') : __('Cancel immediately');
		case 'trash':
			return __('Move to trash');
		case 'untrash':
			return __('Restore');
		case 'delete':
			return __('Delete permanently');
	}
}

/**
 * Status changes of subscriptions, as the list and the details screen run them: confirmed first when
 * they cannot be undone with one click, one request for all of them, and a toast with what changed
 * and the first thing that did not.
 */
export function useSubscriptionStatusActions() {
	const confirm = useConfirm();
	const toasts = useToasts();
	const bulk = useSubscriptionsBulk();

	async function confirmAction(action: SubscriptionAction, count: number, row?: Pick<SubscriptionRow, 'status' | 'number'>): Promise<boolean> {
		if (!isDestructiveAction(action)) {
			return true;
		}

		const messages: Partial<Record<SubscriptionAction, string>> = {
			cancel: _n(
				'The subscription stops renewing and ends when the period already paid for is over.',
				'%d subscriptions stop renewing and end when the period already paid for is over.',
				count,
			),
			'cancel-now': _n('The subscription ends now and will not renew.', '%d subscriptions end now and will not renew.', count),
			delete: _n('The subscription will be permanently deleted. This cannot be undone.', '%d subscriptions will be permanently deleted. This cannot be undone.', count),
		};

		return confirm({
			title: row ? sprintf(__('%1$s subscription #%2$s?'), actionLabel(action, row), row.number) : `${actionLabel(action)}?`,
			message: sprintf(messages[action] ?? '', count),
			confirmLabel: actionLabel(action, row),
			danger: true,
		});
	}

	/**
	 * Apply a status change.
	 *
	 * @returns The ids that changed; empty when the user said no or nothing changed.
	 */
	async function run(action: SubscriptionAction, ids: number[], row?: Pick<SubscriptionRow, 'status' | 'number'>): Promise<number[]> {
		if (!ids.length || !(await confirmAction(action, ids.length, row))) {
			return [];
		}

		const { updated = [], failed = [] } = (await bulk.mutateAsync({ ids, action })) ?? {};

		if (updated.length) {
			toasts.success(sprintf(_n('%d subscription updated', '%d subscriptions updated', updated.length), updated.length));
		}

		if (failed.length) {
			toasts.error(failed[0]?.message || '', { title: sprintf(_n('%d subscription could not be updated', '%d subscriptions could not be updated', failed.length), failed.length) });
		}

		return updated;
	}

	return { run, busy: bulk.isLoading };
}
