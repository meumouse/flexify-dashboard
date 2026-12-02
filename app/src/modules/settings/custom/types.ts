import type { SettingDefinition, Settings } from '../schema';

/**
 * What every custom setting receives: its own definition and the whole draft, since some of them
 * (the font, the licence, the colour scale) read and write more than one key. They answer with a
 * `change` event carrying the keys that changed.
 */
export interface CustomRenderProps {
	setting: SettingDefinition;
	settings: Settings;
}
