import type { Component } from 'vue';
import CodeEditor from './CodeEditor.vue';
import ColorScale from './ColorScale.vue';
import ExternalStylesheets from './ExternalStylesheets.vue';
import FontSelector from './FontSelector.vue';
import GoogleAnalyticsConnection from './GoogleAnalyticsConnection.vue';
import GoogleRecaptchaConnection from './GoogleRecaptchaConnection.vue';
import LayoutSelector from './LayoutSelector.vue';
import LicenceKey from './LicenceKey.vue';
import RemoteSites from './RemoteSites.vue';
import ResetSettings from './ResetSettings.vue';
import TextPairs from './TextPairs.vue';

/**
 * The settings that are small screens of their own, by the name the shared schema gives them
 * (`customRender`). Adding one to the schema and here is all it takes for the screen to show it.
 *
 * Each takes `{ setting, settings }` (`CustomRenderProps`) and emits `change` with the keys it
 * changed.
 */
export const CUSTOM_RENDERS: Record<string, Component> = {
	'license-key': LicenceKey,
	'remote-sites': RemoteSites,
	'font-selector': FontSelector,
	'google-analytics-connection': GoogleAnalyticsConnection,
	'google-recaptcha-connection': GoogleRecaptchaConnection,
	'reset-settings': ResetSettings,
	'color-scale': ColorScale,
	'code-editor': CodeEditor,
	'external-stylesheets': ExternalStylesheets,
	'text-pairs': TextPairs,
	'layout-selector': LayoutSelector,
};
