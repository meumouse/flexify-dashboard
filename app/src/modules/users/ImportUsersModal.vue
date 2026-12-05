<script setup lang="ts">
import { computed, ref } from 'vue';
import { useApi } from '@/core/api';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { useToasts } from '@/composables/useToasts';
import { parseCSV } from '@/shared/csv.js';
import Button from '@/ui/Button.vue';
import FileUpload from '@/ui/FileUpload.vue';
import FormField from '@/ui/FormField.vue';
import Modal from '@/ui/Modal.vue';
import Notice from '@/ui/Notice.vue';
import Select from '@/ui/Select.vue';
import Switch from '@/ui/Switch.vue';
import type { Role } from './api';
import { guessMapping, importFields, rowToUser } from './users';

/**
 * Bring people in from a spreadsheet.
 *
 * The columns of the file are whatever the other system called them, so the import says which
 * column means what, guessing from the headings and letting the guess be corrected.
 */

const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ roles: Role[] }>();

const emit = defineEmits<{ done: [] }>();

interface Parsed {
	headers: string[];
	rows: Record<string, string>[];
}

const { wp } = useApi();
const toasts = useToasts();
const parsed = ref<Parsed | null>(null);
const mapping = ref<Record<string, string>>({});
const role = ref('subscriber');
const useFileRoles = ref(false);
const running = ref(false);
const result = ref<{ created: number; failed: string[] } | null>(null);

const ready = computed(() => Object.values(mapping.value).includes('username') && Object.values(mapping.value).includes('email'));
const fieldOptions = computed(() => importFields().map((field) => ({ value: field.value, label: field.label })));
const roleOptions = computed(() => props.roles.map((item) => ({ value: item.slug, label: item.name })));

async function read(file: File): Promise<void> {
	try {
		const data = parseCSV(await file.text(), { delimiter: ',', hasHeaders: true }) as Parsed;

		parsed.value = data;
		mapping.value = guessMapping(data.headers);
		result.value = null;
	} catch {
		toasts.error(__('That file could not be read.'));
	}
}

/** One request per row, in sequence: the point is to know which row failed and why. */
async function run(): Promise<void> {
	if (!parsed.value) {
		return;
	}

	running.value = true;

	let created = 0;
	const failed: string[] = [];

	for (const [index, row] of parsed.value.rows.entries()) {
		try {
			await wp.request('POST', 'users', rowToUser(row, mapping.value, { role: role.value, useFileRoles: useFileRoles.value }));
			created += 1;
		} catch (error) {
			// Row 1 of the file is the headings.
			failed.push(sprintf(__('Row %1$s: %2$s'), String(index + 2), errorMessage(error)));
		}
	}

	running.value = false;
	result.value = { created, failed };
	emit('done');

	if (created) {
		toasts.success(sprintf(__('%d user(s) imported'), created));
	}
}

function setField(header: string, field: string): void {
	mapping.value = { ...mapping.value, [header]: field };
}

// Closing forgets the file: the next import starts from the drop zone.
function onOpenChange(value: boolean): void {
	open.value = value;

	if (!value) {
		parsed.value = null;
		mapping.value = {};
		result.value = null;
	}
}
</script>

<template>
	<Modal :open="open" :title="__('Import users')" size="lg" :persistent="running" @update:open="onOpenChange">
		<FileUpload v-if="!parsed" accept=".csv,text/csv" :hint="__('The first row has to be the column headings.')" @select="read" @error="(message: string) => toasts.error(message)">
			{{ __('Choose a CSV file') }}
		</FileUpload>

		<div v-else-if="result" class="fd:flex fd:flex-col fd:gap-4">
			<Notice :tone="result.failed.length ? 'warning' : 'success'" :title="sprintf(__('%d user(s) imported'), result.created)" />
			<div v-if="result.failed.length">
				<p class="fd:mb-2 fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ sprintf(__('%d row(s) were not imported'), result.failed.length) }}</p>
				<ul class="fd:max-h-48 fd:space-y-1 fd:relative fd:overflow-y-auto fd:text-theme-xs fd:text-ui-muted">
					<li v-for="line in result.failed" :key="line">{{ line }}</li>
				</ul>
			</div>
		</div>

		<div v-else class="fd:flex fd:flex-col fd:gap-4">
			<p class="fd:text-theme-sm fd:text-ui-muted">{{ sprintf(__('%1$s columns, %2$s rows.'), String(parsed.headers.length), String(parsed.rows.length)) }}</p>

			<ul class="fd:flex fd:flex-col fd:divide-y fd:divide-ui-border fd:rounded-xl fd:border fd:border-ui-border">
				<li v-for="header in parsed.headers" :key="header" class="fd:flex fd:flex-col fd:gap-2 fd:p-3 fd:sm:flex-row fd:sm:items-center fd:sm:justify-between">
					<span class="fd:min-w-0">
						<span class="fd:block fd:truncate fd:text-theme-sm fd:text-ui-text">{{ header }}</span>
						<span class="fd:block fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ parsed.rows[0]?.[header] }}</span>
					</span>
					<Select
						:model-value="mapping[header] ?? ''"
						:options="fieldOptions"
						:placeholder="__('Ignore')"
						:aria-label="sprintf(__('What %s means'), header)"
						size="sm"
						class="fd:w-full fd:sm:w-52"
						@update:model-value="(field: string) => setField(header, field)"
					/>
				</li>
			</ul>

			<Notice v-if="!ready" tone="warning" :title="__('A username column and an email column are needed.')" />

			<FormField :label="__('Use the roles in the file')" inline>
				<Switch v-model="useFileRoles" />
			</FormField>
			<FormField v-if="!useFileRoles" :label="__('Role for everyone imported')">
				<Select v-model="role" :options="roleOptions" />
			</FormField>
		</div>

		<template #footer>
			<Button variant="outline" :disabled="running" @click="onOpenChange(false)">{{ result ? __('Close') : __('Cancel') }}</Button>
			<Button :loading="running" :disabled="!parsed || !ready || Boolean(result)" @click="run">
				{{ parsed ? sprintf(__('Import %d row(s)'), parsed.rows.length) : __('Import') }}
			</Button>
		</template>
	</Modal>
</template>
