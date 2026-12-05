<script setup lang="ts">
import { useQueryCache } from '@pinia/colada';
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import ActionBar from '@/ui/ActionBar.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import EntityPicker from '@/ui/EntityPicker.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Modal from '@/ui/Modal.vue';
import RadioGroup from '@/ui/RadioGroup.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import { htmlToText } from '@/core/html';
import { apiSettingsSchema, apiValuesToSave, initialValues, type SettingsValues } from '@/shared/woo/settings';
import {
	REST_OF_WORLD,
	locationsToPicker,
	pickerToLocations,
	type ShippingZone,
	type ShippingZoneMethod,
} from '@/shared/woo/shipping';
import SidePanel from '../../components/SidePanel.vue';
import { useWooApi } from '../../api';
import { useUnsavedChanges } from '../../shared/useUnsavedChanges';
import SettingsField from '@/modules/settings-schema/SettingsField.vue';
import { useStoreSettings } from '../store';
import { shippingKeys, useMethodTypes, useRegionOptions, useZone, useZoneLocations, useZoneMethods } from './queries';

/**
 * A shipping zone: its name and regions (saved together), and its methods, each switched on and off,
 * configured in a side panel with the settings form, added and removed on the spot.
 */

const route = useRoute();
const router = useRouter();
const cache = useQueryCache();
const confirm = useConfirm();
const toasts = useToasts();
const settings = useStoreSettings();
const { wc } = useWooApi();

const isNew = computed(() => route.params.id === 'new');
const zoneId = computed(() => (isNew.value ? -1 : Number(route.params.id)));
const isRest = computed(() => zoneId.value === REST_OF_WORLD);
const exists = computed(() => !isNew.value);

const zone = useZone(zoneId, () => exists.value && !isRest.value);
const locations = useZoneLocations(zoneId, () => exists.value && !isRest.value);
const methods = useZoneMethods(zoneId, exists);
const types = useMethodTypes();
const regionChoices = useRegionOptions();

const form = ref({ name: '', regions: [] as string[], postcodes: '', limitPostcodes: false });
const start = ref('');
const nameError = ref('');
const saving = ref(false);

/** Fill the form once the zone and its locations are in (or straight away for a new zone). */
watch(
	[() => zone.data.value, () => locations.data.value, isNew],
	() => {
		if (isNew.value) {
			form.value = { name: '', regions: [], postcodes: '', limitPostcodes: false };
		} else if (zone.data.value && locations.data.value) {
			const picker = locationsToPicker(locations.data.value);

			form.value = { name: zone.data.value.name, ...picker, limitPostcodes: picker.postcodes !== '' };
		} else {
			return;
		}

		start.value = JSON.stringify(form.value);
	},
	{ immediate: true },
);

const dirty = computed(() => !isRest.value && start.value !== '' && JSON.stringify(form.value) !== start.value);

useUnsavedChanges(() => dirty.value, __('The changes made to this zone will be lost.'));

async function saveZone(): Promise<void> {
	if (!form.value.name.trim()) {
		nameError.value = __('The zone needs a name.');
		return;
	}

	nameError.value = '';
	saving.value = true;

	try {
		const saved = isNew.value
			? await wc.request<ShippingZone>('POST', 'shipping/zones', { name: form.value.name.trim() })
			: await wc.request<ShippingZone>('PUT', `shipping/zones/${zoneId.value}`, { name: form.value.name.trim() });

		await wc.request('PUT', `shipping/zones/${saved.id}/locations`, pickerToLocations(form.value.regions, form.value.limitPostcodes ? form.value.postcodes : ''));

		start.value = JSON.stringify(form.value);
		refreshQueries(cache, shippingKeys.root);
		toasts.success(isNew.value ? __('Zone created') : __('Zone saved'));

		if (isNew.value) {
			await router.replace(`/zone/${saved.id}`);
		}
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}

/* Methods ---------------------------------------------------------------------------------------- */

const editing = ref<ShippingZoneMethod | null>(null);
const methodValues = ref<SettingsValues>({});
const methodSchema = computed(() => (editing.value ? apiSettingsSchema(editing.value.settings) : null));
const panelOpen = computed({ get: () => editing.value !== null, set: (open: boolean) => !open && (editing.value = null) });
const methodBusy = ref(false);

function editMethod(method: ShippingZoneMethod): void {
	editing.value = method;
	methodValues.value = initialValues(apiSettingsSchema(method.settings));
}

async function saveMethod(): Promise<void> {
	if (!editing.value || !methodSchema.value) {
		return;
	}

	methodBusy.value = true;

	try {
		await wc.request('PUT', `shipping/zones/${zoneId.value}/methods/${editing.value.instance_id}`, { settings: apiValuesToSave(methodSchema.value, methodValues.value) });
		refreshQueries(cache, shippingKeys.methods(zoneId.value));
		toasts.success(__('Shipping method saved'));
		editing.value = null;
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		methodBusy.value = false;
	}
}

async function toggleMethod(method: ShippingZoneMethod, enabled: boolean): Promise<void> {
	try {
		await wc.request('PUT', `shipping/zones/${zoneId.value}/methods/${method.instance_id}`, { enabled });
		refreshQueries(cache, shippingKeys.methods(zoneId.value));
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

async function deleteMethod(method: ShippingZoneMethod): Promise<void> {
	const confirmed = await confirm({
		title: sprintf(__('Delete “%s”?'), method.title),
		message: __('Customers in this zone stop seeing this shipping option.'),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (!confirmed) {
		return;
	}

	try {
		await wc.request('DELETE', `shipping/zones/${zoneId.value}/methods/${method.instance_id}?force=true`);
		refreshQueries(cache, shippingKeys.methods(zoneId.value));
		toasts.success(__('Shipping method deleted'));
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

const adding = ref(false);
const newMethod = ref('');
const typeOptions = computed(() => (types.data.value ?? []).map((type) => ({ value: type.id, label: htmlToText(type.title), description: htmlToText(type.description) })));

async function addMethod(): Promise<void> {
	if (!newMethod.value) {
		return;
	}

	methodBusy.value = true;

	try {
		const created = await wc.request<ShippingZoneMethod>('POST', `shipping/zones/${zoneId.value}/methods`, { method_id: newMethod.value });

		refreshQueries(cache, shippingKeys.methods(zoneId.value));
		adding.value = false;
		newMethod.value = '';
		editMethod(created);
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		methodBusy.value = false;
	}
}

const title = computed(() => (isNew.value ? __('New shipping zone') : isRest.value ? __('Everywhere else') : (zone.data.value?.name ?? __('Shipping zone'))));
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6">
		<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
			<Button variant="ghost" size="sm" icon="arrow-left" to="/">{{ __('All zones') }}</Button>
			<h2 class="fd:min-w-0 fd:flex-1 fd:truncate fd:font-semibold fd:text-ui-text">{{ title }}</h2>
		</div>

		<Card v-if="!isRest" :title="__('Zone')" :description="__('Name the zone and choose the regions it covers.')">
			<Skeleton v-if="exists && (zone.isPending.value || locations.isPending.value)" height="12rem" />
			<form v-else id="fd-zone-form" class="fd:flex fd:flex-col fd:gap-5" novalidate @submit.prevent="saveZone">
				<FormField :label="__('Zone name')" :error="nameError" :hint="__('Only you see it, e.g. “South region” or “Local delivery”.')" required>
					<Input v-model="form.name" />
				</FormField>
				<FormField :label="__('Regions')" :hint="__('Countries, states or continents. An address in any of them falls in this zone.')">
					<EntityPicker v-model="form.regions" :options="regionChoices" :placeholder="__('Add a region…')" />
				</FormField>
				<FormField :label="__('Limit to specific postcodes')" inline>
					<Switch v-model="form.limitPostcodes" />
				</FormField>
				<FormField v-if="form.limitPostcodes" :label="__('Postcodes')" :hint="__('One per line. Use * as a wildcard (80000*) and ... for a range (80000...82999).')">
					<Textarea v-model="form.postcodes" :rows="4" monospace />
				</FormField>
				<ActionBar>
					<Button type="submit" :loading="saving" :disabled="!isNew && !dirty">{{ isNew ? __('Create zone') : __('Save zone') }}</Button>
				</ActionBar>
			</form>
		</Card>

		<Card :title="__('Shipping methods')" :description="__('What customers in this zone can choose at checkout.')">
			<template v-if="exists" #actions>
				<Button icon="plus" variant="outline" @click="adding = true">{{ __('Add method') }}</Button>
			</template>

			<p v-if="isNew" class="fd:text-theme-sm fd:text-ui-muted">{{ __('Create the zone to add shipping methods to it.') }}</p>
			<Skeleton v-else-if="methods.isPending.value" height="6rem" />
			<EmptyState v-else-if="!methods.data.value?.length" icon="truck" :title="__('No shipping methods')" :description="__('Customers in this zone cannot check out until it has one.')" />
			<ul v-else class="fd:divide-y fd:divide-ui-border" :aria-label="__('Shipping methods')">
				<li v-for="method in methods.data.value" :key="method.instance_id" class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:py-3">
					<Switch
						:model-value="method.enabled"
						:label="sprintf(__('%s enabled'), method.title)"
						@update:model-value="toggleMethod(method, $event)"
					/>
					<div class="fd:min-w-0 fd:flex-1">
						<p class="fd:truncate fd:font-medium fd:text-ui-text">{{ method.title }}</p>
						<Badge tone="neutral">{{ htmlToText(method.method_title) }}</Badge>
					</div>
					<Button size="sm" variant="outline" icon="edit" @click="editMethod(method)">{{ __('Edit') }}</Button>
					<IconButton icon="trash" variant="ghost" :label="sprintf(__('Delete %s'), method.title)" @click="deleteMethod(method)" />
				</li>
			</ul>
		</Card>

		<SidePanel v-model:open="panelOpen" :title="editing ? sprintf(__('Edit %s'), editing.title) : ''">
			<form v-if="methodSchema" id="fd-method-form" class="fd:flex fd:flex-col fd:gap-5" novalidate @submit.prevent="saveMethod">
				<SettingsField
					v-for="field in methodSchema.groups[0].fields"
					:key="field.id"
					v-model="methodValues[field.id]"
					:field="field"
					:classic-url="settings.boot.classic_url"
				/>
			</form>
			<template #footer>
				<Button variant="outline" @click="editing = null">{{ __('Cancel') }}</Button>
				<Button type="submit" form="fd-method-form" :loading="methodBusy">{{ __('Save changes') }}</Button>
			</template>
		</SidePanel>

		<Modal v-model:open="adding" :title="__('Add a shipping method')">
			<FormField :label="__('Method')" group>
				<RadioGroup v-model="newMethod" :options="typeOptions" />
			</FormField>
			<template #footer>
				<Button variant="outline" @click="adding = false">{{ __('Cancel') }}</Button>
				<Button :disabled="!newMethod" :loading="methodBusy" @click="addMethod">{{ __('Add method') }}</Button>
			</template>
		</Modal>
	</div>
</template>
