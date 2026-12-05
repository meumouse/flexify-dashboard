<script setup lang="ts">
import { useQuery, useQueryCache } from '@pinia/colada';
import { computed, ref, watch } from 'vue';
import { useApi } from '@/core/api';
import { useToasts } from '@/composables/useToasts';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import ActionBar from '@/ui/ActionBar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import { useCountries } from '../../queries';
import { useWooStore } from '../../store';

/**
 * Local pickup of the block checkout: on or off, what the customer reads, its cost, and the places
 * to pick up from. WooCommerce draws this section with a React app over two options it registers in
 * the REST settings (`pickup_location_settings`, `pickup_locations`); this view saves the same ones.
 */

interface PickupSettings {
	enabled: string;
	title: string;
	tax_status: string;
	cost: string;
}

interface PickupPlace {
	name: string;
	address: { address_1: string; city: string; state: string; postcode: string; country: string };
	details: string;
	enabled: boolean;
}

interface Stored {
	pickup_location_settings: Partial<PickupSettings> | null;
	pickup_locations: PickupPlace[] | null;
}

const woo = useWooStore();
const { wp } = useApi();
const cache = useQueryCache();
const toasts = useToasts();
const countries = useCountries();
const KEY = ['woo', 'pickup'];

const stored = useQuery<Stored>({ key: KEY, query: () => wp.request('GET', 'settings?_fields=pickup_location_settings,pickup_locations') });

const settings = ref<PickupSettings>({ enabled: 'no', title: '', tax_status: 'taxable', cost: '' });
const places = ref<PickupPlace[]>([]);
const start = ref('');
const saving = ref(false);

watch(
	() => stored.data.value,
	(value) => {
		if (!value) {
			return;
		}

		settings.value = { enabled: 'no', title: __('Pickup'), tax_status: 'taxable', cost: '', ...(value.pickup_location_settings ?? {}) };
		places.value = structuredClone(value.pickup_locations ?? []);
		start.value = JSON.stringify([settings.value, places.value]);
	},
	{ immediate: true },
);

const dirty = computed(() => start.value !== '' && JSON.stringify([settings.value, places.value]) !== start.value);

useUnsavedChanges(() => dirty.value, { message: __('The changes made to local pickup will be lost.') });

const enabled = computed({ get: () => settings.value.enabled === 'yes', set: (value: boolean) => (settings.value.enabled = value ? 'yes' : 'no') });
const countryOptions = computed(() => (countries.data.value ?? []).map((country) => ({ value: country.code, label: country.name })));
const taxOptions = [
	{ value: 'taxable', label: __('Taxable') },
	{ value: 'none', label: __('None') },
];

function addPlace(): void {
	places.value = [...places.value, { name: '', address: { address_1: '', city: '', state: '', postcode: '', country: '' }, details: '', enabled: true }];
}

async function save(): Promise<void> {
	saving.value = true;

	try {
		await wp.request('POST', 'settings', { pickup_location_settings: settings.value, pickup_locations: places.value.filter((place) => place.name.trim()) });
		refreshQueries(cache, KEY);
		toasts.success(__('Local pickup saved'));
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}
</script>

<template>
	<Skeleton v-if="stored.isPending.value" height="20rem" rounded="card" />
	<Notice v-else-if="stored.error.value" tone="error">{{ errorMessage(stored.error.value) }}</Notice>
	<form v-else class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="save">
		<Card :title="__('Local pickup')" :description="__('Customers of the block checkout choose a place to pick the order up.')">
			<div class="fd:flex fd:flex-col fd:gap-5">
				<FormField :label="__('Offer local pickup at checkout')" inline><Switch v-model="enabled" /></FormField>
				<FormField :label="__('Title')" :hint="__('What the customer sees at checkout.')"><Input v-model="settings.title" /></FormField>
				<div class="fd:grid fd:gap-4 fd:@xl:grid-cols-2">
					<FormField :label="sprintf(__('Cost (%s)'), woo.currency.symbol)" :hint="__('Leave empty for free pickup.')"><Input v-model="settings.cost" inputmode="decimal" /></FormField>
					<FormField :label="__('Tax status')"><Select v-model="settings.tax_status" :options="taxOptions" /></FormField>
				</div>
			</div>
		</Card>

		<Card :title="__('Pickup locations')">
			<template #actions>
				<Button size="sm" variant="outline" icon="plus" @click="addPlace">{{ __('Add location') }}</Button>
			</template>
			<p v-if="!places.length" class="fd:text-theme-sm fd:text-ui-muted">{{ __('No pickup location yet.') }}</p>
			<ol v-else class="fd:flex fd:flex-col fd:gap-4" :aria-label="__('Pickup locations')">
				<li v-for="(place, index) in places" :key="index" class="fd:rounded-xl fd:border fd:border-ui-border fd:p-4">
					<fieldset class="fd:grid fd:gap-4 fd:@xl:grid-cols-2">
						<legend class="fd:sr-only">{{ place.name || sprintf(__('Location %d'), index + 1) }}</legend>
						<FormField :label="__('Location name')"><Input v-model="place.name" /></FormField>
						<FormField :label="__('Address line 1')"><Input v-model="place.address.address_1" /></FormField>
						<FormField :label="__('City')"><Input v-model="place.address.city" /></FormField>
						<FormField :label="__('Postcode / ZIP')"><Input v-model="place.address.postcode" /></FormField>
						<FormField :label="__('Country / Region')"><Select v-model="place.address.country" :options="countryOptions" :placeholder="__('Select a country')" /></FormField>
						<FormField :label="__('State / County')"><Input v-model="place.address.state" /></FormField>
						<FormField :label="__('Pickup details')" :hint="__('Opening hours, where to go, what to bring.')" class="fd:@xl:col-span-2"><Textarea v-model="place.details" :rows="2" /></FormField>
						<div class="fd:flex fd:items-center fd:justify-between fd:gap-3 fd:@xl:col-span-2">
							<FormField :label="__('Available at checkout')" inline><Switch v-model="place.enabled" /></FormField>
							<IconButton icon="trash" variant="ghost" :label="sprintf(__('Remove %s'), place.name || sprintf(__('Location %d'), index + 1))" @click="places.splice(index, 1)" />
						</div>
					</fieldset>
				</li>
			</ol>
		</Card>

		<Card>
			<ActionBar>
				<Button type="submit" :loading="saving" :disabled="!dirty">{{ __('Save changes') }}</Button>
			</ActionBar>
		</Card>
	</form>
</template>
