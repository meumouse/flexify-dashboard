<script setup lang="ts">
import { computed, ref } from 'vue';
import { __ } from '@/core/i18n';
import SettingsField from '@/modules/settings-schema/SettingsField.vue';
import { initialValues, isFieldVisible, type SettingsValues } from '@/shared/settings/schema';
import { panelHasContent, type OrderPanel, type OrderPanelAction } from '@/shared/woo/orderPanels';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import CopyValue from '@/ui/CopyValue.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Link from '@/ui/Link.vue';
import Modal from '@/ui/Modal.vue';
import Notice from '@/ui/Notice.vue';
import { useOrderPanelAction } from './useOrderPanelAction';

/**
 * A box another plugin adds to the order screen, drawn from the data it described
 * (`flexify-dashboard/woocommerce/order-panels`): badges, tiles, rows, a list, buttons and a form.
 */
const props = defineProps<{
	panel: OrderPanel;
	orderId: number;
	/** Where the order opens in WooCommerce's own screen, for fields the form cannot draw. */
	classicUrl: string;
}>();

const { run, running } = useOrderPanelAction(() => props.orderId);

const formOpen = ref(false);
const formValues = ref<SettingsValues>({});
const formFields = computed(() => (props.panel.form?.fields ?? []).filter((field) => isFieldVisible(field, formValues.value)));

/** The action waiting for its prompt, and what was typed. */
const prompting = ref<{ key: string; action: OrderPanelAction } | null>(null);
// A number field hands back a number: read it as text, the way the request sends it.
const promptValue = ref<string | number>('');
const promptText = (): string => String(promptValue.value).trim();
const promptOpen = computed({
	get: () => prompting.value !== null,
	set: (open) => {
		if (!open) {
			prompting.value = null;
		}
	},
});

const actionKey = (action: OrderPanelAction, item = ''): string => [props.panel.id, item, action.id].filter(Boolean).join(':');
const buttonVariant = (action: OrderPanelAction) => (action.variant === 'primary' ? 'primary' : action.variant === 'danger' ? 'danger' : 'outline');

function trigger(action: OrderPanelAction, item = ''): void {
	if (action.prompt) {
		promptValue.value = '';
		prompting.value = { key: actionKey(action, item), action };
		return;
	}

	void run(actionKey(action, item), action);
}

async function submitPrompt(): Promise<void> {
	const current = prompting.value;

	if (!current || (current.action.prompt?.required && !promptText())) {
		return;
	}

	prompting.value = null;
	await run(current.key, current.action, {}, promptText());
}

function openForm(): void {
	formValues.value = initialValues({ groups: [{ id: 'form', title: '', description: '', fields: props.panel.form?.fields ?? [] }] });
	formOpen.value = true;
}

async function submitForm(): Promise<void> {
	const form = props.panel.form;

	if (form && (await run(actionKey(form.submit), form.submit, visibleValues()))) {
		formOpen.value = false;
	}
}

/** Only what the form shows goes: a hidden field is not part of the answer, as in the classic box. */
function visibleValues(): SettingsValues {
	return Object.fromEntries(formFields.value.map((field) => [field.id, formValues.value[field.id]]));
}
</script>

<template>
	<Card :title="panel.title" :data-order-panel="panel.id">
		<div class="fd:flex fd:flex-col fd:gap-4 fd:text-theme-sm">
			<p v-if="panel.description" class="fd:text-ui-muted">{{ panel.description }}</p>

			<div v-if="panel.badges.length" class="fd:flex fd:flex-wrap fd:gap-2">
				<Badge v-for="(badge, index) in panel.badges" :key="index" :tone="badge.tone">{{ badge.label }}</Badge>
			</div>

			<Notice v-for="(notice, index) in panel.notices" :key="`notice-${index}`" :tone="notice.tone">
				{{ notice.message }}
				<Link v-if="notice.link" :href="notice.link.url" :target="notice.link.new_tab ? '_blank' : undefined">{{ notice.link.label }}</Link>
			</Notice>

			<dl v-if="panel.stats.length" class="fd:grid fd:grid-cols-2 fd:gap-3">
				<div v-for="(stat, index) in panel.stats" :key="index" class="fd:min-w-0 fd:rounded-xl fd:bg-ui-surface-muted fd:px-3 fd:py-2.5">
					<dt class="fd:text-theme-xs fd:text-ui-muted">{{ stat.label }}</dt>
					<dd class="fd:truncate fd:font-semibold fd:text-ui-text">{{ stat.value }}</dd>
				</div>
			</dl>

			<dl v-if="panel.rows.length" class="fd:flex fd:flex-col fd:gap-3">
				<div v-for="(row, index) in panel.rows" :key="index" class="fd:flex fd:min-w-0 fd:flex-col fd:gap-0.5">
					<dt class="fd:text-theme-xs fd:text-ui-muted">{{ row.label }}</dt>
					<dd class="fd:min-w-0 fd:break-words fd:text-ui-text">
						<CopyValue v-if="row.copy" :value="row.value" :label="row.label" />
						<Link v-else-if="row.url" :href="row.url" target="_blank">{{ row.value }}</Link>
						<template v-else>{{ row.value }}</template>
					</dd>
				</div>
			</dl>

			<ul v-if="panel.items.length" class="fd:flex fd:flex-col fd:divide-y fd:divide-ui-border fd:rounded-xl fd:border fd:border-ui-border">
				<li v-for="item in panel.items" :key="item.id" class="fd:flex fd:flex-col fd:gap-1 fd:px-3 fd:py-2.5" :data-order-panel-item="item.id">
					<div class="fd:flex fd:items-start fd:justify-between fd:gap-3">
						<a v-if="item.url" :href="item.url" target="_blank" rel="noopener noreferrer" class="fd:min-w-0 fd:font-medium fd:break-words fd:text-ui-primary fd:hover:underline">{{ item.title }}</a>
						<span v-else class="fd:min-w-0 fd:font-medium fd:break-words fd:text-ui-text">{{ item.title }}</span>
						<span v-if="item.meta" class="fd:shrink-0 fd:text-theme-xs fd:text-ui-muted">{{ item.meta }}</span>
					</div>
					<p v-if="item.description" class="fd:break-words fd:text-ui-muted">{{ item.description }}</p>
					<div v-if="item.actions.length" class="fd:mt-1 fd:flex fd:flex-wrap fd:gap-2">
						<Button
							v-for="action in item.actions"
							:key="action.id"
							size="sm"
							:variant="buttonVariant(action)"
							:icon="action.icon || undefined"
							:href="action.url || undefined"
							:target="action.url && action.new_tab ? '_blank' : undefined"
							:loading="running === actionKey(action, item.id)"
							:disabled="Boolean(running) && running !== actionKey(action, item.id)"
							@click="action.request && trigger(action, item.id)"
						>
							{{ action.label }}
						</Button>
					</div>
				</li>
			</ul>

			<p v-if="!panelHasContent(panel) && panel.empty" class="fd:text-ui-muted">{{ panel.empty }}</p>

			<form v-if="panel.form && formOpen" class="fd:flex fd:flex-col fd:gap-4 fd:rounded-xl fd:border fd:border-ui-border fd:p-3" @submit.prevent="submitForm">
				<SettingsField
					v-for="field in formFields"
					:key="field.id"
					:field="field"
					:model-value="formValues[field.id]"
					:classic-url="classicUrl"
					@update:model-value="formValues = { ...formValues, [field.id]: $event }"
				/>
				<div class="fd:flex fd:flex-wrap fd:justify-end fd:gap-2">
					<Button variant="outline" size="sm" @click="formOpen = false">{{ __('Cancel') }}</Button>
					<Button type="submit" size="sm" :loading="running === actionKey(panel.form.submit)">{{ panel.form.submit.label }}</Button>
				</div>
			</form>

			<div v-if="panel.actions.length || (panel.form && !formOpen)" class="fd:flex fd:flex-wrap fd:gap-2">
				<Button v-if="panel.form && !formOpen" variant="outline" size="sm" icon="plus" @click="openForm">{{ panel.form.label }}</Button>
				<Button
					v-for="action in panel.actions"
					:key="action.id"
					size="sm"
					:variant="buttonVariant(action)"
					:icon="action.icon || undefined"
					:href="action.url || undefined"
					:target="action.url && action.new_tab ? '_blank' : undefined"
					:loading="running === actionKey(action)"
					:disabled="Boolean(running) && running !== actionKey(action)"
					@click="action.request && trigger(action)"
				>
					{{ action.label }}
				</Button>
			</div>
		</div>

		<Modal v-model:open="promptOpen" :title="prompting?.action.label ?? ''" :description="prompting?.action.confirm" size="sm">
			<form v-if="prompting?.action.prompt" :id="`fd-panel-prompt-${panel.id}`" @submit.prevent="submitPrompt">
				<FormField :label="prompting.action.prompt.label" :hint="prompting.action.prompt.description" :required="prompting.action.prompt.required">
					<Input v-model="promptValue" :type="prompting.action.prompt.type" :inputmode="prompting.action.prompt.type === 'number' ? 'decimal' : undefined" step="any" autofocus />
				</FormField>
			</form>
			<template #footer>
				<Button variant="outline" @click="promptOpen = false">{{ __('Cancel') }}</Button>
				<Button type="submit" :form="`fd-panel-prompt-${panel.id}`" :variant="prompting ? buttonVariant(prompting.action) : 'primary'">{{ prompting?.action.label }}</Button>
			</template>
		</Modal>
	</Card>
</template>
