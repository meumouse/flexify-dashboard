import { describe, expect, it } from 'vitest';
import { panelHasContent, requestBody, type OrderPanel, type OrderPanelRequest } from './orderPanels';

const REQUEST: OrderPanelRequest = { namespace: 'hubgo/v1', route: 'orders/12/tracking', method: 'POST', body: { order_id: 12 } };

const EMPTY: OrderPanel = {
	id: 'hubgo',
	title: 'Rastreio',
	priority: 10,
	description: '',
	empty: '',
	badges: [],
	stats: [],
	rows: [],
	notices: [],
	items: [],
	actions: [],
	form: null,
};

describe('order panels', () => {
	it('sends the declared body with the form values and the prompted value', () => {
		expect(requestBody(REQUEST, { tracking_number: 'BR123', notify: true }, { name: 'amount', value: '10.50' })).toEqual({
			order_id: 12,
			tracking_number: 'BR123',
			notify: 'yes',
			amount: '10.50',
		});
	});

	it('posts a cleared checkbox as no, the way the classic box posts it', () => {
		expect(requestBody(REQUEST, { notify: false })).toEqual({ order_id: 12, notify: 'no' });
	});

	it('leaves the declared body untouched', () => {
		requestBody(REQUEST, { tracking_number: 'BR123' });

		expect(REQUEST.body).toEqual({ order_id: 12 });
	});

	it('tells a panel with something to draw from one with only a title', () => {
		expect(panelHasContent(EMPTY)).toBe(false);
		expect(panelHasContent({ ...EMPTY, rows: [{ label: 'Txid', value: 'abc', url: '', copy: true }] })).toBe(true);
	});
});
