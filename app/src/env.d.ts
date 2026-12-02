/// <reference types="vite/client" />

declare module '*.vue' {
	import type { DefineComponent } from 'vue';

	const component: DefineComponent<object, object, unknown>;

	export default component;
}

/** The `wp.i18n` runtime WordPress loads as a script dependency of every entry. */
interface WpI18n {
	__(text: string, domain?: string): string;
	_x(text: string, context: string, domain?: string): string;
	_n(single: string, plural: string, number: number, domain?: string): string;
	sprintf(format: string, ...args: unknown[]): string;
}

interface Window {
	wp?: { i18n?: WpI18n };
}
