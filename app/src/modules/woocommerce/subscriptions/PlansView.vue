<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { computed, reactive, ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { describePlan, type SubscriptionPlan } from '@/shared/woo/subscriptions';
import SidePanel from '../components/SidePanel.vue';
import { useWooApi } from '../api';
import { useWooStore } from '../store';
import { subscriptionKeys } from './queries';

/**
 * Subscription plans of the whole store: the schemes customers can subscribe any product with, as
 * Subscriptions offers them on the product page and in the cart. Read through the panel's route (the
 * plugin has none to read), created, changed, reordered and deleted through the plugin's own.
 */

const woo = useWooStore();
const { wc, fd } = useWooApi();
const cache = useQueryCache();
const confirm = useConfirm();
const toasts = useToasts();
const periods = woo.data.subscriptions?.periods ?? [];

const plansQuery = useQuery<SubscriptionPlan[]>({ key: subscriptionKeys.plans, query: () => fd<SubscriptionPlan[]>('GET', 'subscriptions/plans') });
const plans = computed(() => plansQuery.data.value ?? []);

const editorOpen = ref(false);
const saving = ref(false);
const form = reactive({
	id: '',
	subscription_period: 'month',
	subscription_period_interval: '1',
	subscription_length: '0',
	subscription_trial_length: '0',
	subscription_trial_period: 'day',
	subscription_signup_fee: '',
	subscription_pricing_method: 'inherit',
	subscription_discount: '',
});

const periodOptions = periods.map((period) => ({ value: period.value, label: period.label }));
const intervalOptions = (woo.data.subscriptions?.intervals ?? []).map((interval) => ({ value: String(interval.value), label: interval.label }));
const pricingOptions = [
	{ value: 'inherit', label: __('Percentage off the product price') },
	{ value: 'fixed_discount', label: __('Fixed amount off the product price') },
];

const intervals = new Map((woo.data.subscriptions?.intervals ?? []).map((interval) => [interval.value, interval.label]));
const periodNames = new Map(periods.map((period) => [period.value, period.label]));

/** The plan in the plugin's words: "every 2nd month, 12 renewals, 7-day free trial". */
function describe(plan: SubscriptionPlan): string {
	return describePlan(plan, {
		interval: (value) => intervals.get(value) ?? String(value),
		period: (value) => periodNames.get(value) ?? value,
		length: (count) => sprintf(__('%d renewals'), count),
		trial: (count, period) => sprintf(__('%1$d-%2$s free trial'), count, period),
	});
}

function discount(plan: SubscriptionPlan): string {
	if (!Number(plan.subscription_discount)) {
		return __('Product price');
	}

	return plan.subscription_pricing_method === 'fixed_discount' ? sprintf(__('%s off'), woo.price(plan.subscription_discount)) : sprintf(__('%s%% off'), Number(plan.subscription_discount).toLocaleString());
}

function openEditor(plan: SubscriptionPlan | null = null): void {
	Object.assign(form, {
		id: plan?.id ?? '',
		subscription_period: plan?.subscription_period ?? 'month',
		subscription_period_interval: String(plan?.subscription_period_interval ?? 1),
		subscription_length: String(plan?.subscription_length ?? 0),
		subscription_trial_length: String(plan?.subscription_trial_length ?? 0),
		subscription_trial_period: plan?.subscription_trial_period || 'day',
		subscription_signup_fee: plan?.subscription_signup_fee ? woo.localize(plan.subscription_signup_fee) : '',
		subscription_pricing_method: plan?.subscription_pricing_method || 'inherit',
		subscription_discount: plan?.subscription_discount ? woo.localize(plan.subscription_discount) : '',
	});
	editorOpen.value = true;
}

function reload(): void {
	refreshQueries(cache, subscriptionKeys.plans);
}

async function save(): Promise<void> {
	saving.value = true;

	try {
		const data = {
			subscription_period: form.subscription_period,
			subscription_period_interval: Number(form.subscription_period_interval) || 1,
			subscription_length: Number(form.subscription_length) || 0,
			subscription_trial_length: Number(form.subscription_trial_length) || 0,
			subscription_trial_period: form.subscription_trial_period,
			subscription_signup_fee: woo.toDecimal(form.subscription_signup_fee) || '0',
			subscription_pricing_method: form.subscription_pricing_method,
			subscription_discount: Number(woo.toDecimal(form.subscription_discount)) || 0,
		};

		await (form.id ? wc.request('PUT', `subscriptions/storewide-plans/${encodeURIComponent(form.id)}`, data) : wc.request('POST', 'subscriptions/storewide-plans', data));
		toasts.success(form.id ? __('Plan updated') : __('Plan added'));
		editorOpen.value = false;
		reload();
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}

async function remove(plan: SubscriptionPlan): Promise<void> {
	const confirmed = await confirm({
		title: __('Delete this plan?'),
		message: __('Customers can no longer choose it. Subscriptions already made with it keep their schedule.'),
		confirmLabel: __('Delete plan'),
		danger: true,
	});

	if (!confirmed) {
		return;
	}

	try {
		await wc.request('DELETE', `subscriptions/storewide-plans/${encodeURIComponent(plan.id)}`);
		toasts.success(__('Plan deleted'));
		reload();
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

async function move(index: number, offset: number): Promise<void> {
	const ids = plans.value.map((plan) => plan.id);
	const [moved] = ids.splice(index, 1);

	ids.splice(index + offset, 0, moved as string);

	try {
		await wc.request('PUT', 'subscriptions/storewide-plans/reorder', { plan_ids: ids });
		reload();
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
		<PageHeader :title="__('Subscription plans')" :description="__('Plans customers can subscribe any product with, in the order the store shows them.')" back @back="$router.push('/')">
			<template #actions>
				<Button icon="plus" @click="openEditor()">{{ __('Add plan') }}</Button>
			</template>
		</PageHeader>

		<Card flush>
			<div v-if="plansQuery.isPending.value" class="fd:flex fd:flex-col fd:gap-3 fd:p-5"><Skeleton height="3rem" /><Skeleton height="3rem" /></div>
			<EmptyState v-else-if="!plans.length" icon="refresh-cw" :title="__('No storewide plans yet')" :description="__('Products can still have plans of their own, set in the product editor.')" />
			<ul v-else class="fd:divide-y fd:divide-ui-border" :aria-label="__('Subscription plans')">
				<li v-for="(plan, index) in plans" :key="plan.id" class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:px-5 fd:py-4">
					<div class="fd:min-w-0 fd:flex-1">
						<p class="fd:font-medium fd:text-ui-text">{{ describe(plan) }}</p>
						<p class="fd:text-theme-xs fd:text-ui-muted">
							{{ discount(plan) }}
							<template v-if="Number(plan.subscription_signup_fee)"> · {{ sprintf(__('%s sign-up fee'), woo.price(plan.subscription_signup_fee)) }}</template>
						</p>
					</div>
					<Badge v-if="index === 0" tone="info">{{ __('Default') }}</Badge>
					<div class="fd:flex fd:gap-1">
						<IconButton icon="chevron-up" :label="sprintf(__('Move %s up'), describe(plan))" :disabled="index === 0" @click="move(index, -1)" />
						<IconButton icon="chevron-down" :label="sprintf(__('Move %s down'), describe(plan))" :disabled="index === plans.length - 1" @click="move(index, 1)" />
						<IconButton icon="edit" :label="sprintf(__('Edit %s'), describe(plan))" @click="openEditor(plan)" />
						<IconButton icon="trash" :label="sprintf(__('Delete %s'), describe(plan))" @click="remove(plan)" />
					</div>
				</li>
			</ul>
		</Card>

		<SidePanel v-model:open="editorOpen" :title="form.id ? __('Edit plan') : __('Add plan')" width="min(36rem, 94vw)">
			<div class="fd:grid fd:gap-4 fd:sm:grid-cols-2">
				<FormField :label="__('Billing interval')"><Select v-model="form.subscription_period_interval" :options="intervalOptions" /></FormField>
				<FormField :label="__('Billing period')"><Select v-model="form.subscription_period" :options="periodOptions" /></FormField>
				<FormField :label="__('Stop renewing after')" :hint="__('Number of billing periods; 0 renews until cancelled.')">
					<Input v-model="form.subscription_length" type="number" min="0" step="1" />
				</FormField>
				<FormField :label="sprintf(__('Sign-up fee (%s)'), woo.currency.symbol)"><Input v-model="form.subscription_signup_fee" inputmode="decimal" /></FormField>
				<FormField :label="__('Trial length')" :hint="__('0 for no trial.')"><Input v-model="form.subscription_trial_length" type="number" min="0" step="1" /></FormField>
				<FormField :label="__('Trial period')"><Select v-model="form.subscription_trial_period" :options="periodOptions" /></FormField>
				<FormField :label="__('Price')"><Select v-model="form.subscription_pricing_method" :options="pricingOptions" /></FormField>
				<FormField :label="form.subscription_pricing_method === 'fixed_discount' ? sprintf(__('Discount (%s)'), woo.currency.symbol) : sprintf(__('Discount (%s)'), '%')">
					<Input v-model="form.subscription_discount" inputmode="decimal" :placeholder="__('No discount')" />
				</FormField>
			</div>
			<template #footer>
				<Button variant="outline" @click="editorOpen = false">{{ __('Cancel') }}</Button>
				<Button icon="check" :loading="saving" @click="save">{{ form.id ? __('Save plan') : __('Add plan') }}</Button>
			</template>
		</SidePanel>
	</div>
</template>
