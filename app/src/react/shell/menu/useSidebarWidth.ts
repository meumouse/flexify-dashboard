import { useCallback, useState } from 'react';
import { DEFAULT_WIDTH, clampSidebarWidth, readSidebarWidth, storeSidebarWidth } from '@/shared/menu/sidebarWidth';

/**
 * The width of the sidebar when the site lets it be dragged; the rules live in
 * `@/shared/menu/sidebarWidth`, shared with the Vue shell.
 */
export { DEFAULT_WIDTH, MAX_WIDTH, MIN_WIDTH, clampSidebarWidth } from '@/shared/menu/sidebarWidth';

export const useSidebarWidth = (enabled: boolean) => {
	const [width, setWidth] = useState(() => (enabled ? readSidebarWidth() : DEFAULT_WIDTH));

	/** Moves the edge while dragging; nothing is stored until `commit`. */
	const resize = useCallback((next: number) => setWidth(clampSidebarWidth(next)), []);

	const commit = useCallback((next: number) => setWidth(storeSidebarWidth(next)), []);

	return { width: enabled ? width : DEFAULT_WIDTH, resize, commit };
};
