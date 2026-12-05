<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { ApiError } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { dateTimeText } from '@/core/tasks';
import PageShell from '@/shell/PageShell.vue';
import Badge, { type BadgeTone } from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import NavMenu, { type NavMenuItem } from '@/ui/NavMenu.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Pagination from '@/ui/Pagination.vue';
import Progress from '@/ui/Progress.vue';
import SearchBox from '@/ui/SearchBox.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Tabs from '@/ui/Tabs.vue';
import { toIconRef } from '@/ui/icons/registry';
import { runRequestJob, useRequestActions, useRequests } from './api';
import { privacyScreen, type PrivacyRequest } from './screen';

/**
 * Tools → Export Personal Data and Erase Personal Data: the requests people made about the data the
 * site holds on them. A request is opened by e-mail or username, confirmed by the person (or taken
 * as confirmed), and then answered: the export is built into a file, or the data is erased.
 */

const screen = privacyScreen();
const exporting = screen.type === 'export';
const confirm = useConfirm();
const toasts = useToasts();

const filters = reactive({ status: '', search: '', page: 1 });
const requests = useRequests(() => ({ ...filters }));
const { create, resend, complete, remove, refresh } = useRequestActions();

const rows = computed(() => requests.data.value?.items ?? []);

const tabs = computed<NavMenuItem[]>(() =>
	screen.tabs.map((tab) => ({ id: tab.id, label: tab.id === 'export' ? __('Export personal data') : __('Erase personal data'), href: tab.url, icon: toIconRef(tab.id === 'export' ? 'arrow-down' : 'trash') })),
);

const status = computed({
	get: () => filters.status || 'all',
	set: (value: string) => Object.assign(filters, { status: value === 'all' ? '' : value, page: 1 }),
});
const statusTabs = computed(() => [{ value: 'all', label: __('All') }, ...screen.statuses]);
const search = computed({ get: () => filters.search, set: (value: string) => Object.assign(filters, { search: value, page: 1 }) });

const TONES: Record<string, BadgeTone> = { pending: 'warning', confirmed: 'info', failed: 'danger', completed: 'success' };
const statusLabel = (value: string) => screen.statuses.find((entry) => entry.value === value)?.label ?? value;

const columns: TableColumn[] = [
	{ key: 'email', label: __('Requester') },
	{ key: 'status', label: __('Status') },
	{ key: 'requested', label: __('Requested'), hideOnMobile: true },
	{ key: 'next', label: __('Next step') },
	{ key: 'actions', label: __('Actions'), srOnly: true, align: 'right' },
];

/* A new request */

const identifier = ref('');
const sendConfirmation = ref(true);
const identifierError = ref('');

async function add(): Promise<void> {
	identifierError.value = '';

	try {
		await create.mutateAsync({ identifier: identifier.value.trim(), confirm: sendConfirmation.value });
		identifier.value = '';
	} catch (error) {
		identifierError.value = (error instanceof ApiError && error.fields.identifier) || errorMessage(error);
	}
}

/* The job of one request */

const job = reactive({ id: 0, share: 0 });

async function run(request: PrivacyRequest, sendAsEmail = false): Promise<void> {
	if (!exporting) {
		const agreed = await confirm({
			title: sprintf(__('Erase the personal data of %s?'), request.email),
			message: __('What the site and its plugins hold about this person is erased or made anonymous. It cannot be undone.'),
			confirmLabel: __('Erase personal data'),
			danger: true,
		});

		if (!agreed) {
			return;
		}
	}

	Object.assign(job, { id: request.id, share: 0 });

	try {
		const result = await runRequestJob(request, sendAsEmail, (share) => (job.share = share));

		if (exporting && sendAsEmail) {
			toasts.success(__('Export link sent to the person'));
		} else if (exporting && result.url) {
			// The file is ready on the site: the browser saves it.
			window.location.assign(result.url);
		} else if (exporting) {
			toasts.success(__('Export built'));
		} else if (result.retained) {
			toasts.success(result.messages[0] ?? __('Personal data erased, except what the site must keep.'), { title: __('Some data was kept') });
		} else {
			toasts.success(result.removed ? __('Personal data erased') : __('No personal data was found for this person.'));
		}
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		job.id = 0;
		refresh();
	}
}

function menuOf(request: PrivacyRequest): DropdownItem[] {
	const ready = request.status === 'confirmed' || request.status === 'completed';

	return [
		...(request.status === 'pending' || request.status === 'failed' ? [{ id: 'resend', label: __('Send the confirmation again'), icon: 'envelope' }] : []),
		...(exporting && ready && screen.can_run ? [{ id: 'email', label: __('Send the export link by e-mail'), icon: 'envelope' }] : []),
		...(request.status !== 'completed' ? [{ id: 'complete', label: __('Mark as completed'), icon: 'check-circle' }] : []),
		{ id: 'separator', label: '', separator: true },
		{ id: 'delete', label: __('Delete the request'), icon: 'trash', danger: true },
	];
}

async function onMenu(request: PrivacyRequest, id: string): Promise<void> {
	if (id === 'resend') {
		resend.mutate(request.id);
	} else if (id === 'email') {
		await run(request, true);
	} else if (id === 'complete') {
		complete.mutate(request.id);
	} else if (id === 'delete' && (await confirm({ title: __('Delete this request?'), message: __('Only the request goes. The data it was about is not touched.'), confirmLabel: __('Delete'), danger: true }))) {
		remove.mutate(request.id);
	}
}
</script>

<template>
	<PageShell>
		<div class="fd:flex fd:flex-col fd:gap-6 fd:@container">
			<PageHeader
				:title="exporting ? __('Export personal data') : __('Erase personal data')"
				:description="exporting ? __('Requests for a copy of what the site holds about someone.') : __('Requests to erase what the site holds about someone.')"
			/>

			<Card v-if="tabs.length > 1" flush>
				<div class="fd:p-2">
					<NavMenu :items="tabs" :active-id="screen.type" orientation="horizontal" variant="pills" :label="__('Personal data tools')" />
				</div>
			</Card>

			<Card :title="__('Add a request')" data-testid="privacy-add">
				<form class="fd:flex fd:flex-col fd:gap-4" novalidate @submit.prevent="identifier.trim() && add()">
					<FormField :label="__('Username or e-mail address')" :error="identifierError">
						<Input v-model="identifier" autocomplete="off" :spellcheck="false" autocapitalize="none" />
					</FormField>
					<Checkbox v-model="sendConfirmation" :label="__('Send a confirmation e-mail')" :description="__('The person follows a link to confirm it is them asking. Without it, the request starts as confirmed.')" />
					<div>
						<Button type="submit" icon="plus" class="fd:w-full fd:sm:w-auto fd:max-sm:min-h-11" :loading="create.isLoading.value" :disabled="!identifier.trim()">{{ __('Add request') }}</Button>
					</div>
				</form>
			</Card>

			<Card flush>
				<div class="fd:flex fd:flex-col fd:gap-4 fd:p-4 fd:md:p-5">
					<Tabs v-model="status" :tabs="statusTabs" :label="__('Request status')">
						<div class="fd:flex fd:flex-col fd:gap-3">
							<SearchBox v-model="search" :label="__('Search requests')" class="fd:w-full fd:sm:w-72" />

							<Table :columns="columns" :rows="rows" row-key="id" :loading="requests.isPending.value" :error="requests.error.value" :caption="__('Personal data requests')">
								<template #cell-email="{ row }">
									<span class="fd:break-all fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ row.email }}</span>
								</template>
								<template #cell-status="{ row }">
									<Badge :tone="TONES[row.status] ?? 'neutral'">{{ statusLabel(row.status) }}</Badge>
								</template>
								<template #cell-requested="{ row }">
									<span class="fd:whitespace-nowrap fd:text-theme-sm">{{ row.requested ? dateTimeText(row.requested) : '—' }}</span>
								</template>
								<template #cell-next="{ row }">
									<div v-if="job.id === row.id" class="fd:w-40">
										<Progress :value="Math.round(job.share * 100)" :label="exporting ? __('Building the export') : __('Erasing personal data')" />
									</div>
									<span v-else-if="row.status === 'pending'" class="fd:text-theme-sm fd:text-ui-muted">{{ __('Waiting for confirmation') }}</span>
									<span v-else-if="row.status === 'failed'" class="fd:text-theme-sm fd:text-ui-muted">{{ __('Confirmation failed') }}</span>
									<span v-else-if="row.status === 'completed' && !exporting" class="fd:text-theme-sm fd:text-ui-muted">{{ row.completed ? dateTimeText(row.completed) : '—' }}</span>
									<Button v-else-if="screen.can_run" size="sm" variant="outline" :icon="exporting ? 'arrow-down' : 'trash'" class="fd:max-sm:min-h-11" :disabled="job.id !== 0" @click="run(row)">
										{{ exporting ? __('Download personal data') : __('Erase personal data') }}
									</Button>
								</template>
								<template #cell-actions="{ row }">
									<Dropdown :items="menuOf(row)" :label="sprintf(__('Actions for the request of %s'), row.email)" sheet @select="(id: string) => onMenu(row, id)">
										<template #trigger="{ toggle, attrs }">
											<IconButton icon="dots-vertical" :label="sprintf(__('Actions for the request of %s'), row.email)" size="sm" class="fd:max-sm:size-11" v-bind="attrs" @click="toggle" />
										</template>
									</Dropdown>
								</template>
								<template #empty>
									<EmptyState icon="shield" :title="__('No requests')" :description="__('When someone asks about their personal data, add the request above.')" />
								</template>
							</Table>

							<Pagination v-model="filters.page" :total-pages="requests.data.value?.totalPages ?? 1" />
						</div>
					</Tabs>
				</div>
			</Card>
		</div>
	</PageShell>
</template>
