<script setup lang="ts">
import { computed, ref } from 'vue';
import ChartArea from '@/charts/ChartArea.vue';
import ChartBar from '@/charts/ChartBar.vue';
import ChartDonut from '@/charts/ChartDonut.vue';
import Sparkline from '@/charts/Sparkline.vue';
import type { ChartPoint } from '@/charts/scale';
import { useQuery } from '@pinia/colada';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { useApi } from '@/core/api';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { useSessionStore } from '@/stores/session';
import { __, sprintf } from '@/core/i18n';
import PageShell from '@/shell/PageShell.vue';
import Accordion from '@/ui/Accordion.vue';
import Avatar from '@/ui/Avatar.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import ColorPicker from '@/ui/ColorPicker.vue';
import DatePicker from '@/ui/DatePicker.vue';
import DateRangePicker from '@/ui/DateRangePicker.vue';
import Drawer from '@/ui/Drawer.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FileUpload from '@/ui/FileUpload.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import MetricCard from '@/ui/MetricCard.vue';
import Modal from '@/ui/Modal.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Pagination from '@/ui/Pagination.vue';
import NavigationProgress from '@/ui/NavigationProgress.vue';
import Progress from '@/ui/Progress.vue';
import RadioGroup from '@/ui/RadioGroup.vue';
import Section from '@/ui/Section.vue';
import Segmented from '@/ui/Segmented.vue';
import Select, { type SelectOption } from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Slider from '@/ui/Slider.vue';
import Switch from '@/ui/Switch.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
import Tabs from '@/ui/Tabs.vue';
import Textarea from '@/ui/Textarea.vue';
import Timeline from '@/ui/Timeline.vue';
import Tooltip from '@/ui/Tooltip.vue';

/**
 * The kit on one page: every component in its states, in both colour schemes and at every width.
 *
 * It is where a component is checked before a screen uses it, and what the end-to-end test of the
 * kit opens (e2e/design-system.e2e.ts). Only available on local and development environments (DesignSystemPage.php).
 */

const toasts = useToasts();
const confirm = useConfirm();
const session = useSessionStore();
const { wp } = useApi();

/*
 * The data layer on the page: the user comes from the boot data (no request), the posts from a cached
 * query that only runs when asked for. Opening it twice inside thirty seconds hits the cache.
 */
const postsWanted = ref(false);
const navigating = ref(false);
const posts = useQuery({
	key: ['design-system', 'posts'],
	query: () => wp.requestPage<{ id: number; title: { rendered: string } }>('posts?per_page=3&_fields=id,title'),
	enabled: () => postsWanted.value,
});

async function deleteOrder(): Promise<void> {
	const confirmed = await confirm({
		title: __('Delete this order?'),
		message: __('The order and its notes are deleted for good.'),
		confirmLabel: __('Delete'),
		danger: true,
	});

	if (confirmed) {
		toasts.success(__('Order deleted.'));
	}
}

function showActionToast(): void {
	toasts.success(__('The order and its notes are deleted for good.'), {
		title: __('Order deleted.'),
		actions: [
			{ label: __('Undo'), onClick: () => toasts.info(__('Your changes are live.')) },
			{ label: __('View order'), onClick: () => undefined, primary: true },
		],
	});
}

const name = ref('Camiseta Básica');
const day = ref('2026-11-28');
const dateRange = ref({ from: '2026-11-05', to: '2026-12-04' });
const status = ref('processing');
const notes = ref('');
const color = ref('#008aff');
const discount = ref(15);
const notify = ref(true);
const featured = ref(false);
const shipping = ref('standard');
const period = ref('7d');
const tab = ref('overview');
const page = ref(1);
const accordion = ref(false);

const modalOpen = ref(false);
const drawerOpen = ref(false);

const statuses: SelectOption[] = [
	{ value: 'pending', label: __('Pending payment') },
	{ value: 'processing', label: __('Processing') },
	{ value: 'completed', label: __('Completed') },
	{ value: 'cancelled', label: __('Cancelled'), disabled: true },
];

const actions: DropdownItem[] = [
	{ id: 'edit', label: __('Edit'), icon: 'edit' },
	{ id: 'duplicate', label: __('Duplicate'), icon: 'copy' },
	{ id: 'separator', label: '', separator: true },
	{ id: 'delete', label: __('Delete'), icon: 'trash', danger: true },
];

const columns: TableColumn[] = [
	{ key: 'number', label: __('Order') },
	{ key: 'customer', label: __('Customer') },
	{ key: 'status', label: __('Status') },
	{ key: 'total', label: __('Total'), align: 'right' },
];

const rows = [
	{ id: 1, number: '#1042', customer: 'Ana Souza', status: 'processing', total: 'R$ 189,90' },
	{ id: 2, number: '#1041', customer: 'Bruno Lima', status: 'pending', total: 'R$ 59,00' },
	{ id: 3, number: '#1040', customer: 'Carla Dias', status: 'completed', total: 'R$ 412,30' },
];

const tones: Record<string, 'info' | 'warning' | 'success'> = { processing: 'info', pending: 'warning', completed: 'success' };

const revenue: ChartPoint[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, index) => ({
	label,
	value: [1200, 1850, 1400, 2300, 2100, 2900, 2450][index] ?? 0,
}));

const channels = [
	{ label: __('Online store'), value: 62 },
	{ label: 'Instagram', value: 24 },
	{ label: 'WhatsApp', value: 14 },
];

const percent = computed(() => (value: number) => `${value}%`);
</script>

<template>
	<PageShell>
		<PageHeader :title="__('Design System')" :description="__('Every component of the kit, in each of its states.')">
			<template #actions>
				<Button variant="outline" icon="bell" @click="toasts.success(__('Your changes are live.'))">{{ __('Show a toast') }}</Button>
			</template>
		</PageHeader>

		<div class="fd:mt-6 fd:grid fd:gap-6">
			<Section :title="__('Session and data')">
				<Card>
					<div class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-4">
						<p class="fd:text-theme-sm" data-testid="session-user">
							{{ __('Signed in as') }} <strong>{{ session.user.name }}</strong>
							<span class="fd:text-ui-muted"> · {{ session.can('manage_options') ? __('can manage the site') : __('cannot manage the site') }}</span>
						</p>
						<Button variant="outline" icon="refresh-cw" :loading="posts.isLoading.value" @click="postsWanted ? posts.refetch() : (postsWanted = true)">
							{{ __('Load the latest posts') }}
						</Button>
					</div>
					<Notice v-if="posts.error.value" tone="error" class="fd:mt-4">{{ errorMessage(posts.error.value) }}</Notice>
					<ul v-else-if="posts.data.value" class="fd:mt-4 fd:grid fd:gap-1 fd:text-theme-sm" data-testid="latest-posts">
						<li v-for="post in posts.data.value.items" :key="post.id">{{ htmlToText(post.title.rendered) }}</li>
						<li class="fd:text-ui-muted">{{ sprintf(__('%d posts in total'), posts.data.value.total) }}</li>
					</ul>
				</Card>
			</Section>

			<Section :title="__('Buttons')">
				<Card>
					<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
						<Button>{{ __('Primary') }}</Button>
						<Button variant="secondary">{{ __('Secondary') }}</Button>
						<Button variant="outline">{{ __('Outline') }}</Button>
						<Button variant="ghost">{{ __('Ghost') }}</Button>
						<Button variant="danger" icon="trash">{{ __('Delete') }}</Button>
						<Button loading>{{ __('Saving') }}</Button>
						<Button disabled>{{ __('Disabled') }}</Button>
						<Button size="sm">{{ __('Small') }}</Button>
						<Button size="lg" icon-end="chevron-right">{{ __('Large') }}</Button>
						<Tooltip :text="__('Settings')" :describe="false">
							<IconButton icon="cog" :label="__('Settings')" variant="outline" />
						</Tooltip>
					</div>
				</Card>
			</Section>

			<Section :title="__('Status and feedback')">
				<div class="fd:grid fd:gap-6 fd:lg:grid-cols-2">
					<Card :title="__('Badges')">
						<div class="fd:flex fd:flex-wrap fd:gap-2">
							<Badge>{{ __('Neutral') }}</Badge>
							<Badge tone="info">{{ __('Processing') }}</Badge>
							<Badge tone="success" icon="check">{{ __('Completed') }}</Badge>
							<Badge tone="warning">{{ __('Pending payment') }}</Badge>
							<Badge tone="danger">{{ __('Failed') }}</Badge>
						</div>
					</Card>
					<Card :title="__('Notices')">
						<div class="fd:grid fd:gap-3">
							<Notice tone="success" :title="__('Saved')">{{ __('Your changes are live.') }}</Notice>
							<Notice tone="warning" :title="__('Check the stock')" dismissible>{{ __('Two products are running low.') }}</Notice>
							<Notice tone="error" :title="__('Payment failed')">{{ __('The card was declined.') }}</Notice>
						</div>
					</Card>
					<Card :title="__('Toasts')" class="fd:lg:col-span-2">
						<div class="fd:flex fd:flex-wrap fd:gap-3">
							<Button variant="outline" @click="toasts.success(__('Your changes are live.'), { title: __('Saved') })">{{ __('Success') }}</Button>
							<Button variant="outline" @click="toasts.error(__('The card was declined.'), { title: __('Payment failed') })">{{ __('Error') }}</Button>
							<Button variant="outline" @click="toasts.warning(__('Two products are running low.'), { title: __('Check the stock') })">{{ __('Warning') }}</Button>
							<Button variant="outline" @click="toasts.info(__('Pending payment'), { title: __('Processing') })">{{ __('Information') }}</Button>
							<Button variant="outline" @click="showActionToast">{{ __('With actions') }}</Button>
						</div>
					</Card>
				</div>
			</Section>

			<Section :title="__('Metrics')">
				<div class="fd:grid fd:gap-4 fd:sm:grid-cols-2 fd:xl:grid-cols-4">
					<MetricCard :label="__('Revenue')" value="R$ 14.230" icon="dollar" :trend="12.4" :sparkline="[3, 5, 4, 6, 8, 7, 9]" />
					<MetricCard :label="__('Orders')" value="318" icon="cart" :trend="-3.1" />
					<MetricCard :label="__('Customers')" value="1.204" icon="user" :trend="5" :hint="__('Last 7 days')" />
					<MetricCard :label="__('Average order')" value="R$ 44,75" icon="package" :trend="null" />
				</div>
			</Section>

			<Section :title="__('Charts')">
				<div class="fd:grid fd:gap-6 fd:lg:grid-cols-3">
					<Card :title="__('Revenue')" class="fd:lg:col-span-2">
						<ChartArea :data="revenue" :label="__('Revenue in the last 7 days')" />
					</Card>
					<Card :title="__('Sales by channel')">
						<ChartDonut :segments="channels" :label="__('Sales by channel')" :total-label="__('Orders')" />
					</Card>
					<Card :title="__('Orders per day')" class="fd:lg:col-span-2">
						<ChartBar :data="revenue" :label="__('Orders per day')" />
					</Card>
					<Card :title="__('Trend')">
						<Sparkline :values="[3, 5, 4, 6, 8, 7, 9]" :width="240" :height="48" />
					</Card>
				</div>
			</Section>

			<Section :title="__('Form controls')">
				<Card>
					<div class="fd:grid fd:gap-5 fd:md:grid-cols-2">
						<FormField :label="__('Product name')" required>
							<Input v-model="name" />
						</FormField>
						<FormField :label="__('Order status')" :hint="__('Cancelled orders cannot be chosen here.')">
							<Select v-model="status" :options="statuses" />
						</FormField>
						<FormField :label="__('Search')">
							<Input type="search" icon="search" :placeholder="__('Search orders…')" />
						</FormField>
						<FormField :label="__('Price')" :error="__('Enter a price greater than zero.')">
							<Input type="number" :model-value="0" />
						</FormField>
						<FormField :label="__('Expiry date')">
							<DatePicker v-model="day" />
						</FormField>
						<FormField :label="__('Period')">
							<DateRangePicker v-model="dateRange" clearable />
						</FormField>
						<FormField :label="__('Internal note')" class="fd:md:col-span-2">
							<Textarea v-model="notes" :rows="3" />
						</FormField>
						<FormField :label="__('Accent colour')">
							<ColorPicker v-model="color" />
						</FormField>
						<FormField :label="__('Discount')">
							<Slider v-model="discount" :max="50" :format="percent" />
						</FormField>
						<FormField :label="__('Shipping')" group>
							<RadioGroup
								v-model="shipping"
								:options="[
									{ value: 'standard', label: __('Standard'), description: __('5 to 8 business days') },
									{ value: 'express', label: __('Express'), description: __('1 to 2 business days') },
								]"
							/>
						</FormField>
						<div class="fd:grid fd:content-start fd:gap-4">
							<Switch v-model="notify" :label="__('Email the customer')" />
							<Checkbox v-model="featured" :label="__('Featured product')" :description="__('Shown first in the catalogue.')" />
							<Segmented
								v-model="period"
								:label="__('Period')"
								:options="[
									{ value: '7d', label: __('7 days') },
									{ value: '30d', label: __('30 days') },
									{ value: '12m', label: __('12 months') },
								]"
							/>
						</div>
					</div>
				</Card>
			</Section>

			<Section :title="__('Upload and progress')">
				<div class="fd:grid fd:gap-6 fd:lg:grid-cols-2">
					<Card>
						<FileUpload accept=".csv,text/csv" :label="__('Choose a CSV file')" :hint="__('The first row has to be the column headings.')" />
					</Card>
					<Card :title="__('Progress')">
						<div class="fd:grid fd:gap-4">
							<Progress :value="72" :label="__('Storage used')" />
							<Progress :value="35" :label="__('Import')" tone="warning" />
							<Progress :value="90" :label="__('Goal')" variant="ring" tone="success" />
							<div>
								<Button variant="secondary" data-testid="navigation-progress-toggle" @click="navigating = !navigating">{{ navigating ? __('Finish the navigation') : __('Start a navigation') }}</Button>
								<NavigationProgress :active="navigating" :label="__('Loading the screen')" />
							</div>
						</div>
					</Card>
				</div>
			</Section>

			<Section :title="__('Navigation')">
				<Card>
					<Tabs
						v-model="tab"
						:label="__('Order sections')"
						:tabs="[
							{ value: 'overview', label: __('Overview') },
							{ value: 'items', label: __('Items'), badge: 3 },
							{ value: 'notes', label: __('Notes') },
						]"
					/>
					<div class="fd:mt-4 fd:grid fd:gap-4">
						<Accordion v-model:open="accordion" :title="__('Shipping address')" :description="__('Rua das Flores, 120 — São Paulo')">
							<p class="fd:text-theme-sm fd:text-ui-muted">{{ __('Delivered to the front desk.') }}</p>
						</Accordion>
						<Timeline
							:items="[
								{ id: 1, title: __('Order placed'), date: '01/12 09:14' },
								{ id: 2, title: __('Payment approved'), date: '01/12 09:16', highlight: true },
								{ id: 3, title: __('Shipped'), text: __('Tracking code BR123456789') },
							]"
						/>
					</div>
				</Card>
			</Section>

			<Section :title="__('Overlays')">
				<Card>
					<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-3">
						<Button variant="outline" @click="modalOpen = true">{{ __('Open modal') }}</Button>
						<Button variant="outline" @click="drawerOpen = true">{{ __('Open drawer') }}</Button>
						<Button variant="danger" @click="deleteOrder">{{ __('Delete order') }}</Button>
						<Dropdown :items="actions" :label="__('Actions')" icon="dots-vertical" sheet @select="(id) => toasts.info(id)" />
						<Tooltip :text="__('Shown on hover and keyboard focus')">
							<Button variant="ghost">{{ __('Hover me') }}</Button>
						</Tooltip>
					</div>
				</Card>
			</Section>

			<Section :title="__('Data table')">
				<Card flush>
					<Table :columns="columns" :rows="rows" row-key="id" :caption="__('Latest orders')">
						<template #cell-customer="{ row }">
							<span class="fd:flex fd:items-center fd:gap-3"><Avatar :name="String(row.customer)" :size="32" />{{ row.customer }}</span>
						</template>
						<template #cell-status="{ value }">
							<Badge :tone="tones[String(value)]">{{ statuses.find((option) => option.value === value)?.label }}</Badge>
						</template>
					</Table>
					<template #footer>
						<Pagination v-model="page" :total-pages="12" />
					</template>
				</Card>
			</Section>

			<Section :title="__('Empty and loading states')">
				<div class="fd:grid fd:gap-6 fd:lg:grid-cols-2">
					<Card>
						<EmptyState icon="package" :title="__('No orders yet')" :description="__('Orders show up here as soon as a customer checks out.')">
							<Button size="sm">{{ __('Create an order') }}</Button>
						</EmptyState>
					</Card>
					<Card :title="__('Skeletons')">
						<div class="fd:grid fd:gap-3">
							<Skeleton height="2.5rem" rounded="control" />
							<Skeleton :lines="3" />
						</div>
					</Card>
				</div>
			</Section>
		</div>

		<Modal v-model:open="modalOpen" :title="__('Quick edit')" :description="__('Camiseta Básica')">
			<div class="fd:grid fd:gap-4">
				<FormField :label="__('Product name')">
					<Input v-model="name" autofocus />
				</FormField>
				<FormField :label="__('Order status')">
					<Select v-model="status" :options="statuses" />
				</FormField>
			</div>
			<template #footer>
				<Button variant="outline" @click="modalOpen = false">{{ __('Cancel') }}</Button>
				<Button @click="modalOpen = false">{{ __('Save') }}</Button>
			</template>
		</Modal>

		<Drawer v-model:open="drawerOpen" :title="__('Filters')" side="right">
			<div class="fd:grid fd:gap-4 fd:p-4">
				<FormField :label="__('Order status')">
					<Select v-model="status" :options="statuses" />
				</FormField>
				<Switch v-model="notify" :label="__('Only paid orders')" />
			</div>
		</Drawer>


	</PageShell>
</template>
