/**
 * What changed between two versions of a text, line by line — enough to read a post revision
 * against the one before it.
 */

/** One line of a comparison: in both versions, only in the newer one, or only in the older one. */
export interface DiffLine {
	type: 'same' | 'added' | 'removed';
	text: string;
}

/** Beyond this many line pairs the comparison would stall the page; the versions are shown whole instead. */
const MAX_CELLS = 4_000_000;

/**
 * Compare two texts by line (longest common subsequence): lines of `before` that are gone come out
 * as `removed`, lines new in `after` as `added`, in reading order.
 *
 * Block markup and paragraphs both end in a line break, so a line is the unit an editor changes.
 *
 * @param before The older text.
 * @param after The newer text.
 */
export function diffLines(before: string, after: string): DiffLine[] {
	const a = before === '' ? [] : before.split(/\r?\n/);
	const b = after === '' ? [] : after.split(/\r?\n/);

	if (a.length * b.length > MAX_CELLS) {
		return [...a.map<DiffLine>((text) => ({ type: 'removed', text })), ...b.map<DiffLine>((text) => ({ type: 'added', text }))];
	}

	// lengths[i][j]: the longest common run of a[i..] and b[j..].
	const lengths = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));

	for (let i = a.length - 1; i >= 0; i--) {
		for (let j = b.length - 1; j >= 0; j--) {
			lengths[i]![j] = a[i] === b[j] ? lengths[i + 1]![j + 1]! + 1 : Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!);
		}
	}

	const lines: DiffLine[] = [];
	let i = 0;
	let j = 0;

	while (i < a.length && j < b.length) {
		if (a[i] === b[j]) {
			lines.push({ type: 'same', text: a[i]! });
			i++;
			j++;
		} else if (lengths[i + 1]![j]! >= lengths[i]![j + 1]!) {
			lines.push({ type: 'removed', text: a[i++]! });
		} else {
			lines.push({ type: 'added', text: b[j++]! });
		}
	}

	while (i < a.length) {
		lines.push({ type: 'removed', text: a[i++]! });
	}

	while (j < b.length) {
		lines.push({ type: 'added', text: b[j++]! });
	}

	return lines;
}

/** Whether a comparison found any difference. */
export function hasChanges(lines: DiffLine[]): boolean {
	return lines.some((line) => line.type !== 'same');
}
