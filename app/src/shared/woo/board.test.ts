import { describe, expect, it } from 'vitest';
import { boardColumns, statusAfterDrop } from '@/shared/woo/board';

describe('orders board', () => {
	it('shows the statuses that still move, custom ones included, in registered order', () => {
		const columns = boardColumns([
			{ value: 'pending', label: 'Pendente' },
			{ value: 'processing', label: 'Processando' },
			{ value: 'completed', label: 'Concluído' },
			{ value: 'cancelled', label: 'Cancelado' },
			{ value: 'checkout-draft', label: 'Rascunho' },
			{ value: 'shipped', label: 'Enviado' },
		]);

		expect(columns.map((column) => column.value)).toEqual(['pending', 'processing', 'completed', 'shipped']);
	});

	it('changes nothing when a card is dropped where it already is or off the board', () => {
		expect(statusAfterDrop('processing', 'completed')).toBe('completed');
		expect(statusAfterDrop('processing', 'shipped')).toBe('shipped');
		expect(statusAfterDrop('processing', 'processing')).toBeNull();
		expect(statusAfterDrop('processing', 'refunded')).toBeNull();
	});
});
