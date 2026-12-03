import { describe, expect, it } from 'vitest';
import { actionNeedsConfirmation, describePlan, monthlyRecurring, subscriberCount, isDestructiveAction, itemsSummary, scheduleErrors, subscriptionStatusTone, toLocalInput, toSubscriptionDate } from './subscriptions';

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

describe('toSubscriptionDate and toLocalInput', () => {
	it('turn a field value into the UTC the plugin stores, and back', () => {
		const local = toLocalInput('2026-12-08T19:15:33Z');

		expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
		expect(toSubscriptionDate(local)).toBe('2026-12-08 19:15:00');
	});

	it('keep an empty date empty', () => {
		expect(toLocalInput('')).toBe('');
		expect(toSubscriptionDate('')).toBe('');
	});
});

describe('scheduleErrors', () => {
	const messages = { soon: 'soon', afterStart: 'after start', afterTrial: 'after trial', afterNextPayment: 'after next' };
	const now = new Date('2026-12-01T12:00').getTime();

	it('accepts a schedule in order', () => {
		expect(scheduleErrors({ start: '2026-11-01T10:00', trial_end: '2026-12-05T10:00', next_payment: '2026-12-05T10:00', end: '2027-06-01T10:00' }, ['end'], messages, now)).toEqual({});
	});

	it('wants a changed date an hour ahead, and leaves an untouched past one alone', () => {
		expect(scheduleErrors({ start: '2026-11-01T10:00', next_payment: '2026-12-01T12:30' }, ['next_payment'], messages, now)).toEqual({ next_payment: 'soon' });
		expect(scheduleErrors({ start: '2026-11-01T10:00', next_payment: '2026-11-30T12:30' }, [], messages, now)).toEqual({});
	});

	it('wants the end after the next payment, and the next payment after the trial', () => {
		expect(scheduleErrors({ start: '2026-11-01T10:00', next_payment: '2026-12-10T10:00', end: '2026-12-09T10:00' }, ['end'], messages, now)).toEqual({ end: 'after next' });
		expect(scheduleErrors({ start: '2026-11-01T10:00', trial_end: '2026-12-20T10:00', next_payment: '2026-12-10T10:00' }, [], messages, now)).toEqual({ next_payment: 'after trial' });
	});
});

describe('describePlan', () => {
	const labels = {
		interval: (value: number) => (value === 1 ? 'every' : `every ${value}nd`),
		period: (value: string) => value,
		length: (count: number) => `${count} renewals`,
		trial: (count: number, period: string) => `${count}-${period} free trial`,
	};
	const plan = { subscription_period: 'month', subscription_period_interval: 2, subscription_length: 0, subscription_trial_length: 0, subscription_trial_period: '' };

	it('names the period, then the length and the trial when there are any', () => {
		expect(describePlan(plan, labels)).toBe('every 2nd month');
		expect(describePlan({ ...plan, subscription_length: 12, subscription_trial_length: 7, subscription_trial_period: 'day' }, labels)).toBe('every 2nd month, 12 renewals, 7-day free trial');
	});
});

describe('monthlyRecurring', () => {
	const group = (period: string, interval: number, total: number, status: 'active' | 'pending-cancel' = 'active') => ({ period, interval, total, status, subscriptions: 1 });

	it('spreads each recurring total over its cycle', () => {
		expect(monthlyRecurring([group('month', 1, 50)])).toBeCloseTo(50);
		expect(monthlyRecurring([group('month', 3, 120)])).toBeCloseTo(40);
		expect(monthlyRecurring([group('year', 1, 1200)])).toBeCloseTo(100);
		expect(monthlyRecurring([group('week', 1, 10)])).toBeCloseTo(43.48, 1);
	});

	it('leaves out subscriptions that will not renew', () => {
		expect(monthlyRecurring([group('month', 1, 50), group('month', 1, 30, 'pending-cancel')])).toBeCloseTo(50);
		expect(subscriberCount([group('month', 1, 50), group('month', 1, 30, 'pending-cancel')])).toEqual({ active: 1, pendingCancel: 1 });
	});
});
