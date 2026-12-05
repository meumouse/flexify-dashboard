import { defineAsyncComponent } from 'vue';

/**
 * The form of Advanced Custom Fields, loaded when a screen first draws it.
 *
 * The form brings a control of the kit for each field type, and most sites have no field group on
 * most screens: a screen that imported it directly would carry all of that on its first load.
 * What decides whether there is a form (`useAcfSection`, `useAcfForm`) is small and stays in the
 * screen's own script.
 */
export const AcfSections = defineAsyncComponent(() => import('./AcfSections.vue'));
