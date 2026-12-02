import { describe, expect, it, vi } from 'vitest';
import { runPrivacyJob, type JobPage } from './jobs';

describe('runPrivacyJob', () => {
	it('walks each step page by page, in order, until it says it is done', async () => {
		const calls: string[] = [];
		const answers: Record<string, JobPage> = { '1:1': { done: false }, '1:2': { done: true }, '2:1': { done: true, url: 'https://site.test/export.zip' } };

		const result = await runPrivacyJob(2, async (step, page) => {
			calls.push(`${step}:${page}`);

			return answers[`${step}:${page}`]!;
		});

		expect(calls).toEqual(['1:1', '1:2', '2:1']);
		expect(result.url).toBe('https://site.test/export.zip');
	});

	it('adds up what an erasure removed, kept, and said', async () => {
		const result = await runPrivacyJob(2, async (step) => (step === 1 ? { done: true, items_removed: true } : { done: true, items_retained: true, messages: ['Orders are kept for tax records.'] }));

		expect(result).toMatchObject({ removed: true, retained: true, messages: ['Orders are kept for tax records.'] });
	});

	it('reports progress by step and ends at one', async () => {
		const progress = vi.fn();

		await runPrivacyJob(2, async () => ({ done: true }), progress);

		expect(progress.mock.calls.map(([share]) => share)).toEqual([0, 0.5, 1]);
	});

	it('does nothing, and finishes, when the site has no steps', async () => {
		const call = vi.fn();

		expect(await runPrivacyJob(0, call)).toMatchObject({ url: '', removed: false });
		expect(call).not.toHaveBeenCalled();
	});

	it('stops a step that never finishes instead of looping forever', async () => {
		await expect(runPrivacyJob(1, async () => ({ done: false }))).rejects.toThrow();
	});
});
