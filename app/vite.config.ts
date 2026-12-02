import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';
import { entries } from './build/entries';

const root = import.meta.dirname;

/**
 * One build for both frameworks while the screens move from React to Vue.
 *
 * Every admin screen is one entry, and each entry belongs to exactly one framework (see
 * `build/entries.ts`). Both plugins run over the same files, so each is told which files are
 * its own: React's would otherwise try to compile the TypeScript inside `.vue` files.
 */
export default defineConfig({
	base: './',
	root: 'src',
	plugins: [tailwindcss(), vue(), react({ include: /\/src\/react\/.*\.tsx?$/ })],
	resolve: {
		alias: {
			'@': resolve(root, 'src'),
		},
	},
	build: {
		outDir: '../dist',
		assetsDir: 'assets',
		emptyOutDir: true,
		manifest: true,
		sourcemap: true,
		rollupOptions: {
			input: Object.fromEntries(Object.entries(entries).map(([name, source]) => [name, resolve(root, 'src', source)])),
			output: {
				entryFileNames: '[name].build.[hash].js',
				chunkFileNames: 'assets/[name]-[hash].js',
				// The PHP side falls back to `assets/styles/<entry>.css` when the manifest does not
				// name a stylesheet, so entry stylesheets keep their unhashed name.
				assetFileNames: (assetInfo) => {
					const name = assetInfo.names?.[0] ?? '';

					if (name.endsWith('.css')) {
						if (name.includes('theme')) {
							return 'assets/styles/theme.css';
						}

						if (name.includes('app')) {
							return 'assets/styles/app.[hash][extname]';
						}

						return 'assets/styles/[name][extname]';
					}

					return 'assets/[name]-[hash][extname]';
				},
			},
		},
	},
});
