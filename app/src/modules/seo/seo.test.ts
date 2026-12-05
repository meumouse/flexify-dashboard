import { describe, expect, it } from 'vitest';
import { breadcrumbOf, changedValues, cloneValues, emptyValues, flagsEditable, lengthTone, normalizedRobots } from './values';

const all = { general: true, advanced: true, social: true };

describe('changedValues', () => {
	it('sends nothing while the form holds what is stored', () => {
		expect(changedValues(emptyValues(), emptyValues(), all)).toEqual({});
	});

	it('sends only the keys that differ', () => {
		const draft = { ...emptyValues(), title: 'A title', canonical: 'https://example.test/' };

		expect(changedValues(draft, emptyValues(), all)).toEqual({ title: 'A title', canonical: 'https://example.test/' });
	});

	it('does not take spaces around a text for a change', () => {
		expect(changedValues({ ...emptyValues(), title: '  ' }, emptyValues(), all)).toEqual({});
	});

	it('sends a nested value whole when a part of it changed', () => {
		const draft = cloneValues(emptyValues());

		draft.social.title = 'Shared';
		draft.robots.index = 'noindex';

		expect(changedValues(draft, emptyValues(), all)).toEqual({ social: { ...emptyValues().social, title: 'Shared' }, robots: { ...emptyValues().robots, index: 'noindex' } });
	});

	it('leaves out the parts the user may not edit', () => {
		const draft = { ...emptyValues(), title: 'A title', canonical: 'https://example.test/', social: { ...emptyValues().social, title: 'Shared' } };

		expect(changedValues(draft, emptyValues(), { general: true, advanced: false, social: false })).toEqual({ title: 'A title' });
	});
});

describe('cloneValues', () => {
	it('copies the nested values, so the form does not write on what the query holds', () => {
		const stored = emptyValues();
		const draft = cloneValues(stored);

		draft.robots.nofollow = true;
		draft.social.title = 'Shared';

		expect(stored).toEqual(emptyValues());
	});

	it('answers the empty form for an object with nothing stored', () => {
		expect(cloneValues(undefined)).toEqual(emptyValues());
	});
});

describe('lengthTone', () => {
	it('tells an empty text from a short, a fitting and a cut one', () => {
		expect(lengthTone(0, 60)).toBe('empty');
		expect(lengthTone(20, 60)).toBe('short');
		expect(lengthTone(30, 60)).toBe('good');
		expect(lengthTone(60, 60)).toBe('good');
		expect(lengthTone(61, 60)).toBe('long');
	});
});

describe('breadcrumbOf', () => {
	it('shows the host and each part of the path', () => {
		expect(breadcrumbOf('https://example.test/blog/a-post/')).toBe('example.test › blog › a-post');
	});

	it('shows the host alone for the front page', () => {
		expect(breadcrumbOf('https://example.test/')).toBe('example.test');
	});

	it('decodes what the address escapes', () => {
		expect(breadcrumbOf('https://example.test/caf%C3%A9/')).toBe('example.test › café');
	});

	it('leaves what is not an address as it is', () => {
		expect(breadcrumbOf('')).toBe('');
	});
});

describe('robots', () => {
	it('has no flag to edit under a default that covers every directive', () => {
		expect(flagsEditable('default', 'all')).toBe(false);
		expect(flagsEditable('noindex', 'all')).toBe(true);
		expect(flagsEditable('default', 'index')).toBe(true);
	});

	it('drops the flags ticked before the object went back to the default', () => {
		const robots = { ...emptyValues().robots, nofollow: true };

		expect(normalizedRobots(robots, 'all')).toEqual(emptyValues().robots);
		expect(normalizedRobots(robots, 'index')).toEqual(robots);
	});
});
