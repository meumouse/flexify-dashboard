/**
 * jest-dom matchers for Vitest 5.
 *
 * jest-dom augments `Assertion<R, T>` without the constraints Vitest 5 declares on those type
 * parameters, so TypeScript drops the merge and every `toBeInTheDocument()` stops type-checking.
 * `Matchers` is the interface Vitest documents for custom matchers, and it declares the same
 * parameters here as in Vitest, so this merge holds.
 */
import type { TestingLibraryMatchers } from '@testing-library/jest-dom/matchers';

declare module 'vitest' {
	interface Matchers<R extends void | Promise<void> = void | Promise<void>, T = unknown>
		extends TestingLibraryMatchers<T, R> {}
}
