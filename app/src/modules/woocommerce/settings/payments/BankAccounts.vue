<script setup lang="ts">
import { useQueryCache } from '@pinia/colada';
import { ref, watch } from 'vue';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import ActionBar from '@/ui/ActionBar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { useWooApi } from '../../api';
import { paymentKeys, useBankAccounts, type BankAccount } from './queries';

/** The accounts a direct bank transfer shows the customer after the order, one card each. */

const { fd } = useWooApi();
const cache = useQueryCache();
const toasts = useToasts();
const accounts = useBankAccounts(true);

const rows = ref<BankAccount[]>([]);
const saving = ref(false);

const stored = ref('[]');

// A refetch replaces the rows only when nothing was edited since the last time they were read.
watch(
	() => accounts.data.value,
	(value) => {
		if (JSON.stringify(rows.value) === stored.value) {
			rows.value = structuredClone(value ?? []);
		}

		stored.value = JSON.stringify(value ?? []);
	},
	{ immediate: true },
);

const FIELDS: { key: keyof BankAccount; label: string }[] = [
	{ key: 'account_name', label: __('Account name') },
	{ key: 'bank_name', label: __('Bank name') },
	{ key: 'account_number', label: __('Account number') },
	{ key: 'sort_code', label: __('Sort code / branch') },
	{ key: 'iban', label: __('IBAN') },
	{ key: 'bic', label: __('BIC / Swift') },
];

function add(): void {
	rows.value = [...rows.value, { account_name: '', account_number: '', bank_name: '', sort_code: '', iban: '', bic: '' }];
}

async function save(): Promise<void> {
	saving.value = true;

	try {
		await fd('PUT', 'payments/bacs-accounts', { accounts: rows.value });
		refreshQueries(cache, paymentKeys.bacs);
		toasts.success(__('Bank accounts saved'));
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}
</script>

<template>
	<Card :title="__('Bank accounts')" :description="__('Shown to the customer with the order, so they know where to pay.')">
		<template #actions>
			<Button size="sm" variant="outline" icon="plus" :disabled="accounts.isPending.value" @click="add">{{ __('Add account') }}</Button>
		</template>

		<Skeleton v-if="accounts.isPending.value" height="8rem" />
		<form v-else class="fd:flex fd:flex-col fd:gap-4" novalidate @submit.prevent="save">
			<p v-if="!rows.length" class="fd:text-theme-sm fd:text-ui-muted">{{ __('No bank account yet.') }}</p>
			<fieldset v-for="(row, index) in rows" :key="index" class="fd:rounded-xl fd:border fd:border-ui-border fd:p-4">
				<legend class="fd:px-1 fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ sprintf(__('Account %d'), index + 1) }}</legend>
				<div class="fd:grid fd:gap-4 fd:sm:grid-cols-2">
					<FormField v-for="field in FIELDS" :key="field.key" :label="field.label">
						<Input v-model="row[field.key]" />
					</FormField>
				</div>
				<div class="fd:mt-3 fd:flex fd:justify-end">
					<IconButton icon="trash" variant="ghost" :label="sprintf(__('Remove account %d'), index + 1)" @click="rows.splice(index, 1)" />
				</div>
			</fieldset>
			<ActionBar>
				<Button type="submit" :loading="saving">{{ __('Save bank accounts') }}</Button>
			</ActionBar>
		</form>
	</Card>
</template>
