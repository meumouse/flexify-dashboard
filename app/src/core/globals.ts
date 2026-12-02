import { __, _n, sprintf } from './i18n';

/**
 * Put the translation helpers on `window`, where the plugin's plain shared JavaScript expects them.
 *
 * The dashboard card registry (`shared/dashboard/registry.js`) and the settings schema call a global
 * `__` while they are being evaluated, because 2.0.0 published them that way and extensions rely on
 * it. Import this module **first** in an entry that loads them: modules evaluate in import order.
 */
type Globals = { __?: unknown; _n?: unknown; sprintf?: unknown };

if (typeof window !== 'undefined') {
	const scope = window as unknown as Globals;

	// Whatever is already there wins: it may apply the white-label replacements.
	scope.__ ??= __;
	scope._n ??= _n;
	scope.sprintf ??= sprintf;
}
