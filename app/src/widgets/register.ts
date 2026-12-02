import { bootJson } from '@/core/boot';
import { dashboardRegistry } from '@/shared/dashboard/registry.js';
import type { WidgetDefinition } from './types';

/**
 * Register the widgets PHP described (`Widgets\Registry`, printed in `#fd-dashboard-widgets`) as
 * dashboard cards drawn by `DeclarativeWidget`. PHP already dropped the ones the user may not see and
 * the ones whose plugin is inactive, so everything printed is registered.
 */
export const WIDGETS_SCRIPT_ID = 'fd-dashboard-widgets';

export function registerDeclarativeWidgets(widgets: WidgetDefinition[] = bootJson<WidgetDefinition[]>(WIDGETS_SCRIPT_ID, [])): void {
	widgets.forEach((widget) =>
		dashboardRegistry.registerCard(
			{
				id: widget.id,
				title: widget.title,
				category: widget.category,
				width: widget.width,
				mobileWidth: 12,
				framework: 'declarative',
				component: widget,
			},
			`widgets:${widget.id}`,
		),
	);
}
