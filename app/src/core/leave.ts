/**
 * What may object to the screen being replaced.
 *
 * Leaving a screen used to be leaving a page, and the browser asked (`beforeunload`). When the shell
 * swaps the screen in place there is no unload, so whoever would lose something registers here and
 * the shell asks before it swaps.
 */

/** Answers whether the screen may go: `false` keeps it. */
export type LeaveGuard = () => boolean | Promise<boolean>;

const guards = new Set<LeaveGuard>();

/**
 * Be asked before the screen is replaced.
 *
 * @param guard Called when the shell is about to show another screen.
 * @returns A function that withdraws the guard; call it when the asker goes away.
 */
export function onLeaveScreen(guard: LeaveGuard): () => void {
	guards.add(guard);

	return () => {
		guards.delete(guard);
	};
}

/**
 * Whether every guard lets the screen go. They are asked one at a time, and the first refusal ends
 * it: two confirmations on top of each other would be asking about the same click twice.
 */
export async function canLeaveScreen(): Promise<boolean> {
	for (const guard of [...guards]) {
		if (!(await guard())) {
			return false;
		}
	}

	return true;
}

/** Forget every guard, so a test starts clean. */
export function resetLeaveGuards(): void {
	guards.clear();
}
