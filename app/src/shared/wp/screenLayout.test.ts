import { describe, expect, it } from 'vitest';
import { arrange, crossCard, placeCard, readScreenLayouts, stepCard, toggleCard, type Arrangement } from './screenLayout';

const DEFAULTS: Arrangement = { main: ['items', 'notes'], side: ['customer', 'billing', 'payment'] };
const everyCard = () => true;

describe('readScreenLayouts', () => {
	it('keeps the lists of strings, by screen', () => {
		expect(readScreenLayouts({ order: { hidden: ['payment'], main: ['notes', 'items'] } })).toEqual({ order: { hidden: ['payment'], main: ['notes', 'items'] } });
	});

	it('drops what is not a list of strings', () => {
		expect(readScreenLayouts({ order: { hidden: ['payment', 3, null], side: 'customer' }, post: ['seo'], product: null })).toEqual({ order: { hidden: ['payment'] } });
	});

	it('answers an empty map for anything that is not an object', () => {
		expect(readScreenLayouts(null)).toEqual({});
		expect(readScreenLayouts(['order'])).toEqual({});
		expect(readScreenLayouts('order')).toEqual({});
	});
});

describe('toggleCard', () => {
	it('hides a card that showed and shows one that was hidden, in a new list', () => {
		const hidden = ['payment'];

		expect(toggleCard(hidden, 'billing')).toEqual(['payment', 'billing']);
		expect(toggleCard(['payment', 'billing'], 'payment')).toEqual(['billing']);
		expect(hidden).toEqual(['payment']);
	});
});

describe('arrange', () => {
	it('is the default when nothing was stored', () => {
		expect(arrange(DEFAULTS)).toEqual(DEFAULTS);
		expect(arrange(DEFAULTS, { hidden: ['payment'] })).toEqual(DEFAULTS);
	});

	it('keeps what the user stored, cards of other orders included', () => {
		expect(arrange(DEFAULTS, { main: ['notes', 'customer_note', 'items'], side: ['payment', 'customer', 'billing'] })).toEqual({
			main: ['notes', 'customer_note', 'items'],
			side: ['payment', 'customer', 'billing'],
		});
	});

	it('puts a card the user never placed after the one before it by default', () => {
		const defaults: Arrangement = { main: ['items', 'notes'], side: ['customer', 'history', 'billing'] };

		expect(arrange(defaults, { main: ['notes', 'items'], side: ['billing', 'customer'] })).toEqual({ main: ['notes', 'items'], side: ['billing', 'customer', 'history'] });
	});

	it('puts a card first when nothing before it is in its column', () => {
		expect(arrange({ main: ['more', 'items'], side: [] }, { main: ['items'], side: [] })).toEqual({ main: ['more', 'items'], side: [] });
	});

	it('leaves a card where the user moved it, even in the other column', () => {
		expect(arrange(DEFAULTS, { main: ['items', 'payment', 'notes'], side: ['customer', 'billing'] })).toEqual({ main: ['items', 'payment', 'notes'], side: ['customer', 'billing'] });
	});

	it('keeps a card stored in both columns in the first one only', () => {
		expect(arrange(DEFAULTS, { main: ['items', 'notes', 'payment'], side: ['payment', 'customer', 'billing'] }).side).toEqual(['customer', 'billing']);
	});
});

describe('placeCard', () => {
	it('puts a card before another one, in any column', () => {
		expect(placeCard(DEFAULTS, 'payment', 'main', 'notes')).toEqual({ main: ['items', 'payment', 'notes'], side: ['customer', 'billing'] });
		expect(placeCard(DEFAULTS, 'billing', 'side', 'customer')).toEqual({ main: ['items', 'notes'], side: ['billing', 'customer', 'payment'] });
	});

	it('puts a card last without a card to go before', () => {
		expect(placeCard(DEFAULTS, 'items', 'side', null).side).toEqual(['customer', 'billing', 'payment', 'items']);
		expect(placeCard(DEFAULTS, 'items', 'main', 'missing').main).toEqual(['notes', 'items']);
	});
});

describe('stepCard', () => {
	it('moves a card one place within its column', () => {
		expect(stepCard(DEFAULTS, everyCard, 'billing', -1).side).toEqual(['billing', 'customer', 'payment']);
		expect(stepCard(DEFAULTS, everyCard, 'billing', 1).side).toEqual(['customer', 'payment', 'billing']);
	});

	it('reads the columns as one list, the way they stack on a phone', () => {
		expect(stepCard(DEFAULTS, everyCard, 'customer', -1)).toEqual({ main: ['items', 'notes', 'customer'], side: ['billing', 'payment'] });
		expect(stepCard(DEFAULTS, everyCard, 'notes', 1)).toEqual({ main: ['items'], side: ['notes', 'customer', 'billing', 'payment'] });
	});

	it('skips the cards that are not on screen', () => {
		const onScreen = (id: string) => id !== 'billing';

		expect(stepCard(DEFAULTS, onScreen, 'payment', -1).side).toEqual(['payment', 'customer', 'billing']);
	});

	it('leaves the arrangement as it is at either end', () => {
		expect(stepCard(DEFAULTS, everyCard, 'items', -1)).toBe(DEFAULTS);
		expect(stepCard(DEFAULTS, everyCard, 'payment', 1)).toBe(DEFAULTS);
		expect(stepCard(DEFAULTS, everyCard, 'missing', 1)).toBe(DEFAULTS);
	});
});

describe('crossCard', () => {
	it('moves a card to the same place in the other column', () => {
		expect(crossCard(DEFAULTS, everyCard, 'notes')).toEqual({ main: ['items'], side: ['customer', 'notes', 'billing', 'payment'] });
		expect(crossCard(DEFAULTS, everyCard, 'customer')).toEqual({ main: ['customer', 'items', 'notes'], side: ['billing', 'payment'] });
	});

	it('puts it last when the other column is shorter', () => {
		expect(crossCard(DEFAULTS, everyCard, 'payment')).toEqual({ main: ['items', 'notes', 'payment'], side: ['customer', 'billing'] });
	});
});
