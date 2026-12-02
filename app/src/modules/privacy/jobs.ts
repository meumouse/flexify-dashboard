/**
 * Building a personal data export, or erasing personal data, the way WordPress does it: the site
 * has a list of exporters (or erasers), each walked page by page through an admin-ajax action that
 * answers whether it is done. One request at a time, in order — the last one of an export is what
 * writes the file.
 */

/** What one call of core's action answers. */
export interface JobPage {
	/** This exporter or eraser has no more pages. */
	done: boolean;
	/** Export: address of the finished file, on the last call. */
	url?: string;
	/** Erasure: whether something was removed, and whether something had to be kept. */
	items_removed?: boolean;
	items_retained?: boolean;
	/** Erasure: why something was kept. */
	messages?: string[];
}

/** What a whole job came to. */
export interface JobResult {
	url: string;
	removed: boolean;
	retained: boolean;
	messages: string[];
}

/** A step that never says it is done would otherwise turn into a request loop. */
const MAX_PAGES = 500;

/**
 * Walk every step of a job.
 *
 * @param steps How many exporters or erasers the site has.
 * @param call One request: the step (1-based) and its page (1-based).
 * @param onProgress Called before each step, with the share of steps finished (0 to 1).
 * @throws When a step goes past `MAX_PAGES` pages, or `call` throws.
 */
export async function runPrivacyJob(steps: number, call: (step: number, page: number) => Promise<JobPage>, onProgress?: (share: number) => void): Promise<JobResult> {
	const result: JobResult = { url: '', removed: false, retained: false, messages: [] };

	for (let step = 1; step <= steps; step++) {
		onProgress?.((step - 1) / steps);

		for (let page = 1; ; page++) {
			if (page > MAX_PAGES) {
				throw new Error('A step of the job did not finish.');
			}

			const answer = await call(step, page);

			result.url = answer.url || result.url;
			result.removed ||= answer.items_removed === true;
			result.retained ||= answer.items_retained === true;
			result.messages.push(...(answer.messages ?? []));

			if (answer.done) {
				break;
			}
		}
	}

	onProgress?.(1);

	return result;
}
