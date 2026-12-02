import { describe, expect, it } from 'vitest';
import { moveProvider, orderedProviders, type PaymentProvider } from './payments';

const provider = (id: string, _type: string, _order: number): PaymentProvider => ({ id, _type, _order, title: id, description: '' });

const all = orderedProviders(
	[provider('_wc_pes_stripe', 'suggestion', 0), provider('pix', 'gateway', 1), provider('_wc_offline_payment_methods_group', 'offline_pms_group', 3), provider('card', 'gateway', 2)],
	[provider('bacs', 'offline_pm', 4), provider('cheque', 'offline_pm', 5), provider('cod', 'offline_pm', 6)],
);

describe('payment providers order', () => {
	it('lists everything in one order', () => {
		expect(all.map((item) => item.id)).toEqual(['_wc_pes_stripe', 'pix', 'card', '_wc_offline_payment_methods_group', 'bacs', 'cheque', 'cod']);
	});

	it('moves an offline method within the offline methods, the rest keeping their slots', () => {
		expect(moveProvider(all, 'bacs', 1)).toEqual({ _wc_pes_stripe: 0, pix: 1, card: 2, _wc_offline_payment_methods_group: 3, cheque: 4, bacs: 5, cod: 6 });
	});

	it('moves a gateway past nothing of another kind', () => {
		expect(moveProvider(all, 'card', -1)).toMatchObject({ card: 1, pix: 2 });
		expect(moveProvider(all, 'pix', -1)).toBeNull();
		expect(moveProvider(all, 'card', 1)).toBeNull();
	});
});
