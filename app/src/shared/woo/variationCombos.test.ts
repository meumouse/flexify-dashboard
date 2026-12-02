import { describe, expect, it } from 'vitest';
import { buildCombos, comboKey, missingCombos } from '@/shared/woo/variationCombos';

describe('variationCombos', () => {
	const attributes = [
		{ id: 1, name: 'Tamanho', options: ['P', 'M'] },
		{ id: 2, name: 'Cor', options: ['Azul'] },
	];

	it('builds every combination of the attribute options', () => {
		expect(buildCombos(attributes)).toEqual([
			[
				{ id: 1, name: 'Tamanho', option: 'P' },
				{ id: 2, name: 'Cor', option: 'Azul' },
			],
			[
				{ id: 1, name: 'Tamanho', option: 'M' },
				{ id: 2, name: 'Cor', option: 'Azul' },
			],
		]);
	});

	it('keys a combination by attribute and option, whatever the order', () => {
		const first = comboKey(
			[
				{ id: 2, name: 'Cor', option: 'Azul' },
				{ id: 1, name: 'Tamanho', option: 'P' },
			],
			attributes,
		);
		const second = comboKey(
			[
				{ id: 1, name: 'Tamanho', option: 'P' },
				{ id: 2, name: 'Cor', option: 'Azul' },
			],
			attributes,
		);

		expect(first).toBe(second);
	});

	it('only reports the combinations that are missing', () => {
		const existing = [
			{
				attributes: [
					{ id: 1, name: 'Tamanho', option: 'P' },
					{ id: 2, name: 'Cor', option: 'Azul' },
				],
			},
		];

		expect(missingCombos(attributes, existing)).toEqual([
			[
				{ id: 1, name: 'Tamanho', option: 'M' },
				{ id: 2, name: 'Cor', option: 'Azul' },
			],
		]);
	});

	it('matches custom attributes by name, ignoring case', () => {
		const custom = [{ name: 'Material', options: ['Couro'] }];
		const existing = [{ attributes: [{ name: 'material', option: 'Couro' }] }];

		expect(missingCombos(custom, existing)).toEqual([]);
	});
});
