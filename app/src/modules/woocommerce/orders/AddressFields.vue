<script setup lang="ts">
import { computed } from 'vue';
import { __ } from '@/core/i18n';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Select from '@/ui/Select.vue';
import type { Address } from '@/shared/woo/types';
import { useCountries } from '../queries';

/** An address in the `wc/v3` shape, for billing (with the email) or shipping. */
const address = defineModel<Address>({ required: true });

withDefaults(defineProps<{ type?: 'billing' | 'shipping' }>(), { type: 'billing' });

const countriesQuery = useCountries();
const countryOptions = computed(() => (countriesQuery.data.value ?? []).map((country) => ({ value: country.code, label: country.name })));
const stateOptions = computed(() =>
	((countriesQuery.data.value ?? []).find((country) => country.code === address.value.country)?.states ?? []).map((state) => ({ value: state.code, label: state.name })),
);

function set(field: keyof Address, value: string | number): void {
	address.value = { ...address.value, [field]: String(value) };
}
</script>

<template>
	<div class="fd:grid fd:gap-4 fd:@container fd:sm:grid-cols-2">
		<FormField :label="__('First name')"><Input :model-value="address.first_name" autocomplete="off" @update:model-value="set('first_name', $event)" /></FormField>
		<FormField :label="__('Last name')"><Input :model-value="address.last_name" autocomplete="off" @update:model-value="set('last_name', $event)" /></FormField>
		<div class="fd:sm:col-span-2"><FormField :label="__('Company')"><Input :model-value="address.company" autocomplete="off" @update:model-value="set('company', $event)" /></FormField></div>
		<div class="fd:sm:col-span-2"><FormField :label="__('Address line 1')"><Input :model-value="address.address_1" autocomplete="off" @update:model-value="set('address_1', $event)" /></FormField></div>
		<div class="fd:sm:col-span-2"><FormField :label="__('Address line 2')"><Input :model-value="address.address_2" autocomplete="off" @update:model-value="set('address_2', $event)" /></FormField></div>
		<FormField :label="__('Country / Region')">
			<!-- The state is a list of the country, so another country empties it. -->
			<Select :model-value="address.country" :options="countryOptions" :placeholder="__('Select a country')" @update:model-value="address = { ...address, country: $event, state: '' }" />
		</FormField>
		<FormField :label="__('State / County')">
			<Select v-if="stateOptions.length" :model-value="address.state" :options="stateOptions" :placeholder="__('Select a state')" @update:model-value="set('state', $event)" />
			<Input v-else :model-value="address.state" autocomplete="off" @update:model-value="set('state', $event)" />
		</FormField>
		<FormField :label="__('City')"><Input :model-value="address.city" autocomplete="off" @update:model-value="set('city', $event)" /></FormField>
		<FormField :label="__('Postcode / ZIP')"><Input :model-value="address.postcode" autocomplete="off" @update:model-value="set('postcode', $event)" /></FormField>
		<FormField v-if="type === 'billing'" :label="__('Email address')"><Input :model-value="address.email ?? ''" type="email" autocomplete="off" @update:model-value="set('email', $event)" /></FormField>
		<FormField :label="__('Phone')"><Input :model-value="address.phone" type="tel" autocomplete="off" @update:model-value="set('phone', $event)" /></FormField>
	</div>
</template>
