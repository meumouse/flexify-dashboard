import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'node:path';

/**
 * Unit, component, convention and build tests in one project.
 *
 * Components run in happy-dom. The convention tests under `tests/` and the build tests under
 * `build/` read files and need no DOM at all, but happy-dom costs them nothing.
 */
export default defineConfig({
	plugins: [vue()],
	resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } },
	test: {
		environment: 'happy-dom',
		include: ['src/**/*.test.ts', 'tests/**/*.test.ts', 'build/**/*.test.ts'],
		exclude: ['node_modules/**'],
		css: false,
	},
});
