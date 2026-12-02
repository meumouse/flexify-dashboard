import { describe, expect, it } from 'vitest';
import { boardColumns, statusAfterDrop } from '@/shared/woo/board';

describe('orders board', () => {
	it('shows the statuses that still move, in board order', () => {
		const columns = boardColumns([
			{ value: 'completed', label: 'Concluído' },
			{ value: 'cancelled', label: 'Cancelado' },
			{ value: 'pending', label: 'Pendente' },
			{ value: 'processing', label: 'Processando' },
		]);

		expect(columns.map((column) => column.value)).toEqual(['pending', 'processing', 'completed']);
	});

	it('changes nothing when a card is dropped where it already is or off the board', () => {
		expect(statusAfterDrop('processing', 'completed')).toBe('completed');
		expect(statusAfterDrop('processing', 'processing')).toBeNull();
		expect(statusAfterDrop('processing', 'refunded')).toBeNull();
	});
});
