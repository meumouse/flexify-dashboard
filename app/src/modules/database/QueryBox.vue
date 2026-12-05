<script setup lang="ts">
import { computed, ref } from 'vue';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import FormField from '@/ui/FormField.vue';
import Notice from '@/ui/Notice.vue';
import Textarea from '@/ui/Textarea.vue';
import ResultTable from './ResultTable.vue';
import { useRunQuery } from './api';
import { isReadOnly } from './database';

/** A box for running a read-only query against the database, starting on the table on screen. */

const props = defineProps<{ table: string }>();

const run = useRunQuery();
const sql = ref(`SELECT * FROM ${props.table} LIMIT 10`);

const readOnly = computed(() => isReadOnly(sql.value));
const blocked = computed(() => !readOnly.value && sql.value.trim() !== '');
</script>

<template>
	<Card>
		<form class="fd:flex fd:flex-col fd:gap-3" @submit.prevent="readOnly && run.mutate(sql)">
			<FormField :label="__('Query')" :hint="__('Only SELECT runs here, and the server caps how many rows come back.')" :error="blocked ? __('Only SELECT is allowed.') : ''">
				<Textarea v-model="sql" :rows="5" monospace />
			</FormField>
			<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
				<Button type="submit" icon="play" class="fd:max-sm:h-11" :loading="run.isLoading.value" :disabled="!readOnly || !sql.trim()">{{ __('Run') }}</Button>
				<span v-if="run.data.value" class="fd:text-theme-xs fd:text-ui-muted" aria-live="polite">{{ sprintf(__('%s row(s)'), String(run.data.value.rows_affected)) }}</span>
			</div>
		</form>

		<Notice v-if="run.error.value" tone="error" :title="errorMessage(run.error.value)" class="fd:mt-4" />

		<div v-if="run.data.value" class="fd:mt-4 fd:rounded-xl fd:border fd:border-ui-border">
			<ResultTable :rows="run.data.value.data ?? []" :caption="__('Query result')" />
		</div>
	</Card>
</template>
