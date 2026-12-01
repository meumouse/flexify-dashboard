import { useState } from 'react';
import { cn } from '@/react/lib/cn';
import { Icon } from '@/react/ui';

/**
 * A plugin's icon, or a puzzle piece when it has none. An icon whose address stopped
 * answering falls back the same way instead of leaving a broken image in the row.
 */
export const PluginIcon = ({ src, className }: { src?: string; className?: string }) => {
	const [broken, setBroken] = useState(false);

	if (src && !broken) {
		return <img src={src} alt="" aria-hidden onError={() => setBroken(true)} className={cn('h-12 w-12 shrink-0 rounded-lg object-cover', className)} />;
	}

	return (
		<span aria-hidden className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-400 dark:bg-gray-800', className)}>
			<Icon name="extension" className="text-theme-xl" />
		</span>
	);
};
