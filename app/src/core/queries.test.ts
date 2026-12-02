import type { QueryCache } from '@pinia/colada';
import { describe, expect, it, vi } from 'vitest';
import { refreshQueries } from './queries';

describe('refreshQueries', () => {
	it('invalidates every key and leaves no rejection behind when a refetch fails', async () => {
		const unhandled = vi.fn();
		const invalidateQueries = vi.fn(() => Promise.reject(new DOMException('signal is aborted without reason', 'AbortError')));

		process.on('unhandledRejection', unhandled);
		refreshQueries({ invalidateQueries } as unknown as QueryCache, ['menus'], ['menu', 3]);
		await new Promise((resolve) => setTimeout(resolve, 0));
		process.off('unhandledRejection', unhandled);

		expect(invalidateQueries).toHaveBeenCalledTimes(2);
		expect(invalidateQueries).toHaveBeenNthCalledWith(2, { key: ['menu', 3] });
		expect(unhandled).not.toHaveBeenCalled();
	});
});
