import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';
import { resolve } from 'node:path';

const alias = { '@': resolve(import.meta.dirname, 'src') };

/**
 * Two test projects while both frameworks live in the tree.
 *
 * The React tests were written against jsdom and Testing Library; the Vue ones use happy-dom,
 * which is faster and what the Account Genius kit was tested with. The `vue` project also runs
 * the convention tests under `tests/` and the build tests under `build/`, which read files and
 * need no DOM at all. The `react` project disappears with `src/react`.
 */
export default defineConfig({
	test: {
		projects: [
			{
				plugins: [react()],
				resolve: { alias },
				test: {
					name: 'react',
					environment: 'jsdom',
					globals: true,
					include: ['src/react/**/*.test.{ts,tsx}'],
					setupFiles: ['./tests/setup-react.ts'],
					css: false,
				},
			},
			{
				plugins: [vue()],
				resolve: { alias },
				test: {
					name: 'vue',
					environment: 'happy-dom',
					include: ['src/**/*.test.ts', 'tests/**/*.test.ts', 'build/**/*.test.ts'],
					exclude: ['src/react/**', 'node_modules/**'],
					css: false,
				},
			},
		],
	},
});
