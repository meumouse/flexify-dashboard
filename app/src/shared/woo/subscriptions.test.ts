import { describe, expect, it } from 'vitest';
import { actionNeedsConfirmation, isDestructiveAction, itemsSummary, subscriptionStatusTone } from './subscriptions';

describe('subscriptionStatusTone', () => {
	it('is green while the subscription renews and red once it was cancelled', () => {
		expect(subscriptionStatusTone('active')).toBe('success');
		expect(subscriptionStatusTone('on-hold')).toBe('warning');
		expect(subscriptionStatusTone('pending-cancel')).toBe('warning');
		expect(subscriptionStatusTone('cancelled')).toBe('danger');
		expect(subscriptionStatusTone('expired')).toBe('neutral');
		expect(subscriptionStatusTone('an-extension-status')).toBe('neutral');
	});
});

describe('itemsSummary', () => {
	const item = (name: string, quantity = 1) => ({ name, quantity, product_id: 1 });

	it('names up to two items, with the quantity when there is more than one', () => {
		expect(itemsSummary([item('Café'), item('Filtro', 3)], '+%d more')).toBe('Café, Filtro × 3');
	});

	it('counts the rest', () => {
		expect(itemsSummary([item('A'), item('B'), item('C'), item('D')], '+%d more')).toBe('A, B +2 more');
	});

	it('is empty without items', () => {
		expect(itemsSummary([], '+%d more')).toBe('');
	});
});

describe('isDestructiveAction', () => {
	it('asks before cancelling or deleting, not before suspending', () => {
		expect(isDestructiveAction('cancel')).toBe(true);
		expect(isDestructiveAction('cancel-now')).toBe(true);
		expect(isDestructiveAction('delete')).toBe(true);
		expect(isDestructiveAction('on-hold')).toBe(false);
		expect(isDestructiveAction('trash')).toBe(false);
	});
});

describe('actionNeedsConfirmation', () => {
	it('asks before charging or writing to the customer, not before creating a pending order', () => {
		expect(actionNeedsConfirmation('wcs_process_renewal')).toBe(true);
		expect(actionNeedsConfirmation('wcs_customer_notification_renewal')).toBe(true);
		expect(actionNeedsConfirmation('wcs_create_pending_renewal')).toBe(false);
	});
});
