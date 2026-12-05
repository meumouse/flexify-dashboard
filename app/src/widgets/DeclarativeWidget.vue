<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed, ref } from 'vue';
import ApexChart from '@/charts/ApexChart.vue';
import ChartDonut from '@/charts/ChartDonut.vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { useNamespace } from '@/core/api';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import CardState from '@/modules/dashboard/cards/CardState.vue';
import StatRow from '@/modules/dashboard/cards/StatRow.vue';
import { isoDate } from '@/modules/dashboard/cards/shared';
import Button from '@/ui/Button.vue';
import Notice from '@/ui/Notice.vue';
import Icon from '@/ui/icons/Icon.vue';
import { currencyOf, formatValue, isOk, listAt, valueAt } from './paths';
import type { WidgetAction, WidgetDefinition, WidgetValue } from './types';

/**
 * Draw a widget a plugin described as data: fetch its route (with the dashboard period, when the
 * route takes one) and lay the answer out with the renderer it named.
 */
const props = defineProps<{ widget: WidgetDefinition; dateRange: [Date, Date] }>();

const client = useNamespace(props.widget.source.namespace);
const locale = document.documentElement.lang || undefined;

const params = computed(() => {
	const period = props.widget.source.period;

	return {
		...(props.widget.source.params ?? {}),
		...(period ? { [period.from]: isoDate(props.dateRange[0]), [period.to]: isoDate(props.dateRange[1]) } : {}),
	};
});

const answer = useQuery({
	key: () => ['widget', props.widget.id, params.value] as never,
	query: () => client.request<unknown>('GET', `${props.widget.source.route}${query(params.value)}`, undefined, { priority: 'low' }),
});

const data = computed(() => answer.data.value);
const currency = computed(() => currencyOf(props.widget.currency, data.value));
const text = (value: unknown, format?: WidgetValue['format']) => formatValue(value, format, currency.value, locale);

const kpis = computed(() =>
	props.widget.renderer === 'kpis'
		? props.widget.fields.items.map((item) => ({
				label: item.label,
				value: text(valueAt(data.value, item.path), item.format),
				trend: item.trend_path ? Number(valueAt(data.value, item.trend_path)) : null,
			}))
		: [],
);

const facts = computed(() => (props.widget.renderer === 'facts' ? props.widget.fields.items.map((item) => ({ label: item.label, value: text(valueAt(data.value, item.path), item.format) })) : []));

const rows = computed(() => {
	if (props.widget.renderer !== 'list') {
		return [];
	}

	const { items, title, meta, value, value_format, url, limit } = props.widget.fields;

	return listAt(data.value, items)
		.slice(0, limit ?? 5)
		.map((entry, index) => ({
			key: index,
			title: htmlToText(String(valueAt(entry, title) ?? '')),
			meta: meta ? String(valueAt(entry, meta) ?? '') : '',
			value: value ? text(valueAt(entry, value), value_format) : '',
			url: url ? String(valueAt(entry, url) ?? '') : '',
		}));
});

const series = computed(() =>
	props.widget.renderer === 'series'
		? {
				labels: listAt(data.value, props.widget.fields.labels).map(String),
				series: props.widget.fields.series.map((entry) => ({ name: entry.name, data: listAt(data.value, entry.path).map(Number) })),
				chart: props.widget.fields.chart ?? 'area',
				format: props.widget.fields.format,
			}
		: null,
);

const segments = computed(() => {
	if (props.widget.renderer !== 'donut') {
		return [];
	}

	const { items, label, value } = props.widget.fields;

	return listAt(data.value, items).map((entry) => ({ label: String(valueAt(entry, label) ?? ''), value: Number(valueAt(entry, value) ?? 0) }));
});

const checks = computed(() => {
	if (props.widget.renderer !== 'checklist') {
		return [];
	}

	const { items, label, ok, hint } = props.widget.fields;

	return listAt(data.value, items).map((entry) => ({ label: String(valueAt(entry, label) ?? ''), ok: isOk(valueAt(entry, ok)), hint: hint ? String(valueAt(entry, hint) ?? '') : '' }));
});

const toasts = useToasts();
const confirm = useConfirm();
/** Id of the action whose request is under way. */
const running = ref('');

/** Call the route of an action, say what it answered and read the widget again. */
async function run(action: WidgetAction): Promise<void> {
	const request = action.request;

	if (!request || running.value || (action.confirm && !(await confirm({ title: action.confirm, confirmLabel: action.label })))) {
		return;
	}

	running.value = action.id;

	try {
		const response = await useNamespace(request.namespace).request<{ message?: unknown } | null>(request.method, request.route, {});

		toasts.success(typeof response?.message === 'string' && response.message ? response.message : __('Done'), { title: action.label });
		void answer.refetch();
	} catch (error) {
		toasts.error(errorMessage(error), { title: action.label });
	} finally {
		running.value = '';
	}
}

const empty = computed(() => ['list', 'donut', 'checklist'].includes(props.widget.renderer) && !rows.value.length && !segments.value.length && !checks.value.length);
</script>

<template>
	<div data-fd-component="declarative-widget" :data-fd-variant="widget.renderer">
		<CardState v-if="answer.isLoading.value" state="loading" />
		<Notice v-else-if="answer.error.value" tone="warning">{{ errorMessage(answer.error.value) }}</Notice>
		<CardState v-else-if="empty" state="empty" :message="__('Nothing to show yet.')" />

		<StatRow v-else-if="widget.renderer === 'kpis'" :stats="kpis" />

		<dl v-else-if="widget.renderer === 'facts'" class="fd:grid fd:gap-2 fd:text-theme-sm">
			<div v-for="fact in facts" :key="fact.label" class="fd:flex fd:justify-between fd:gap-4">
				<dt class="fd:text-gray-500 fd:dark:text-gray-400">{{ fact.label }}</dt>
				<dd class="fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ fact.value }}</dd>
			</div>
		</dl>

		<ul v-else-if="widget.renderer === 'list'" class="fd:grid fd:gap-1">
			<li v-for="row in rows" :key="row.key" class="fd:flex fd:items-center fd:gap-3 fd:rounded-xl fd:p-3 fd:hover:bg-gray-50 fd:dark:hover:bg-white/5">
				<span class="fd:min-w-0 fd:flex-1">
					<component :is="row.url ? 'a' : 'span'" :href="row.url || undefined" class="fd:block fd:truncate fd:text-theme-sm fd:font-medium fd:text-gray-800 fd:hover:text-ui-primary fd:dark:text-white/90">{{ row.title }}</component>
					<span v-if="row.meta" class="fd:block fd:truncate fd:text-theme-xs fd:text-gray-500 fd:dark:text-gray-400">{{ row.meta }}</span>
				</span>
				<span v-if="row.value" class="fd:shrink-0 fd:text-theme-sm fd:font-medium fd:text-gray-800 fd:dark:text-white/90">{{ row.value }}</span>
			</li>
		</ul>

		<ApexChart
			v-else-if="series"
			:type="series.chart"
			:series="series.series"
			:categories="series.labels"
			:format="series.format ? (value: number) => text(value, series!.format) : undefined"
			:label="widget.title"
		/>

		<ChartDonut v-else-if="widget.renderer === 'donut'" :segments="segments" :label="widget.title" />

		<ul v-else-if="widget.renderer === 'checklist'" class="fd:grid fd:gap-2">
			<li v-for="check in checks" :key="check.label" class="fd:flex fd:items-start fd:gap-2 fd:text-theme-sm">
				<Icon :icon="check.ok ? 'check-circle' : 'alert-triangle'" :size="18" :class="['fd:mt-0.5 fd:shrink-0', check.ok ? 'fd:text-ui-success' : 'fd:text-ui-warning']" />
				<span class="fd:min-w-0">
					<span class="fd:text-gray-800 fd:dark:text-white/90">{{ check.label }}</span>
					<span v-if="check.hint" class="fd:block fd:text-theme-xs fd:text-gray-500 fd:dark:text-gray-400">{{ check.hint }}</span>
				</span>
			</li>
		</ul>

		<a v-if="widget.link && !answer.isLoading.value" :href="widget.link.url" class="fd:mt-4 fd:inline-flex fd:items-center fd:gap-1 fd:text-theme-sm fd:font-medium fd:text-ui-primary fd:hover:underline">
			{{ widget.link.label }}<Icon icon="chevron-right" :size="16" />
		</a>

		<div v-if="widget.actions?.length && !answer.isLoading.value" class="fd:mt-4 fd:flex fd:flex-wrap fd:gap-2" data-fd-part="actions">
			<Button
				v-for="action in widget.actions"
				:key="action.id"
				size="sm"
				variant="outline"
				:href="action.url || undefined"
				:target="action.url && action.new_tab ? '_blank' : undefined"
				:loading="running === action.id"
				:disabled="Boolean(running) && running !== action.id"
				:data-widget-action="action.id"
				@click="action.request && run(action)"
			>
				{{ action.label }}
			</Button>
		</div>
	</div>
</template>
