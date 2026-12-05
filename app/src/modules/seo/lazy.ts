import { defineAsyncComponent } from 'vue';

/**
 * The fields of the site's SEO plugin, loaded when a screen first draws them.
 *
 * Most sites the panel runs on have no SEO plugin, or none on the screen at hand: a screen that
 * imported the fields directly would carry them on its first load. What decides whether there is
 * a form (`useSeoSection`) is small and stays in the screen's own script.
 */
export const SeoFields = defineAsyncComponent(() => import('./SeoFields.vue'));
