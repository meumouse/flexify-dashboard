/**
 * The address of a WordPress export file (WXR). Core builds the file from the filters in the query
 * of `export.php?download=true`; each kind of content reads its own parameter names.
 */

/** What an export is narrowed by. Empty values mean "all". */
export interface ExportChoice {
	/** `all`, `posts`, `pages`, `attachment`, or a custom post type. */
	content: string;
	category?: string;
	author?: string;
	/** `2026-01`, or '' for no start. */
	start?: string;
	end?: string;
	status?: string;
}

/** The parameter prefix core reads for each kind of content that has filters. */
const PREFIX: Record<string, string> = { posts: 'post', pages: 'page', attachment: 'attachment' };

/**
 * The download address for a choice.
 *
 * Core reads `$_GET['post_author']` and its siblings without checking they exist, so for a kind with
 * filters every one of its parameters is sent, `0` standing for "all" as on the native form.
 *
 * @param base `export.php` as the page printed it.
 * @param choice What to export.
 */
export function exportUrl(base: string, choice: ExportChoice): string {
	const address = new URL(base, typeof window === 'undefined' ? 'http://localhost' : window.location.href);
	const prefix = PREFIX[choice.content];
	const value = (text?: string) => text || '0';

	address.searchParams.set('download', 'true');
	address.searchParams.set('content', choice.content);

	if (choice.content === 'posts') {
		address.searchParams.set('cat', value(choice.category));
	}

	if (choice.content === 'posts' || choice.content === 'pages') {
		address.searchParams.set(`${prefix}_author`, value(choice.author));
		address.searchParams.set(`${prefix}_status`, value(choice.status));
	}

	if (prefix) {
		address.searchParams.set(`${prefix}_start_date`, value(choice.start));
		address.searchParams.set(`${prefix}_end_date`, value(choice.end));
	}

	return address.toString();
}

/** Whether a date range ends before it starts (`2026-03` to `2026-01`). An open end is fine. */
export function isRangeInverted(start?: string, end?: string): boolean {
	return Boolean(start && end && end < start);
}
