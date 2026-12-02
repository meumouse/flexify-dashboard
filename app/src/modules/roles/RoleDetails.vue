<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { __, sprintf } from '@/core/i18n';
import SearchBox from '@/ui/SearchBox.vue';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import DescriptionList from '@/ui/DescriptionList.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { useCapabilities, useRole, useRoleMutations } from './api';
import { filterGroups, toggleAll } from './roles';

/**
 * What one role is allowed to do: its capabilities in the groups the endpoint sorted them into, with
 * a search, and its name. Both are saved with one button.
 */

const route = useRoute();
const router = useRouter();
const slug = computed(() => String(route.params.slug ?? '') || null);
const role = useRole(slug);
const capabilities = useCapabilities();
const { saveCapabilities, rename } = useRoleMutations();

const chosen = ref<string[]>([]);
const name = ref('');
const search = ref('');

watch(
	() => role.data.value,
	(data) => {
		if (data) {
			chosen.value = [...data.capabilities];
			name.value = data.name;
		}
	},
	{ immediate: true },
);

const capabilitiesChanged = computed(() => Boolean(role.data.value && chosen.value.join() !== role.data.value.capabilities.join()));
const dirty = computed(() => Boolean(role.data.value && (capabilitiesChanged.value || name.value !== role.data.value.name)));

useUnsavedChanges(dirty, { confirmRouteLeave: false });

const groups = computed(() => filterGroups(capabilities.data.value?.grouped ?? {}, search.value));
const saving = computed(() => saveCapabilities.isLoading.value || rename.isLoading.value);

const facts = computed(() => [
	{ label: __('Slug'), value: role.data.value?.slug },
	{ label: __('People'), value: role.data.value?.user_count ?? 0 },
	{ label: __('Capabilities'), value: chosen.value.length },
]);

function toggle(capability: string, checked: boolean): void {
	chosen.value = checked ? [...chosen.value, capability] : chosen.value.filter((item) => item !== capability);
}

function save(): void {
	const data = role.data.value;

	if (!data) {
		return;
	}

	if (name.value !== data.name) {
		rename.mutate({ slug: data.slug, name: name.value });
	}

	if (capabilitiesChanged.value) {
		saveCapabilities.mutate({ slug: data.slug, capabilities: chosen.value });
	}
}

function back(): void {
	if (window.history.state?.back) {
		router.back();
	} else {
		router.push('/');
	}
}
</script>

<template>
	<PageHeader :title="role.data.value?.name ?? __('Role')" back @back="back">
		<template v-if="role.data.value" #actions>
			<Button icon="save" :loading="saving" :disabled="!dirty" class="max-sm:h-11" @click="save">{{ __('Save changes') }}</Button>
		</template>
	</PageHeader>

	<div v-if="role.data.value && capabilities.data.value" class="mt-6 flex flex-col gap-6">
		<Notice v-if="role.data.value.slug === 'administrator'" tone="warning" :title="__('This is the administrator role.')">
			{{ __('Taking capabilities away from it can lock everyone out of parts of the site, including this screen.') }}
		</Notice>

		<div class="grid gap-6 lg:grid-cols-4">
			<Card :title="__('Role')" class="self-start">
				<FormField :label="__('Name')">
					<Input v-model="name" />
				</FormField>
				<DescriptionList :items="facts" class="mt-4" />
			</Card>

			<Card flush class="lg:col-span-3">
				<div class="flex flex-col gap-3 border-b border-ui-border p-4 sm:flex-row sm:items-center">
					<SearchBox v-model="search" :label="__('Search capabilities')" :delay="0" class="w-full sm:w-72" />
					<span class="text-theme-sm text-ui-muted" aria-live="polite">{{ sprintf(__('%1$s of %2$s'), String(chosen.length), String(capabilities.data.value.all.length)) }}</span>
				</div>

				<!-- Its own scroll only beside the role card; on a phone the page scrolls, not a box inside it. -->
				<div class="p-4 lg:max-h-[36rem] lg:overflow-y-auto">
					<EmptyState v-if="!groups.length" icon="search" :title="__('No capability matches that.')" />
					<div v-else class="flex flex-col gap-6">
						<section v-for="group in groups" :key="group.key" :aria-labelledby="`fd-capabilities-${group.key}`">
							<div class="mb-2 flex items-center justify-between gap-3 border-b border-ui-border pb-2">
								<h4 :id="`fd-capabilities-${group.key}`" class="text-theme-sm font-semibold text-ui-text">{{ group.label }}</h4>
								<Checkbox
									:model-value="group.list.every((capability) => chosen.includes(capability))"
									@update:model-value="(checked: boolean) => (chosen = toggleAll(chosen, group.list, checked))"
								>
									{{ __('All') }}<span class="sr-only"> {{ group.label }}</span>
								</Checkbox>
							</div>
							<div class="grid gap-x-4 gap-y-1 sm:grid-cols-2 xl:grid-cols-3">
								<Checkbox
									v-for="capability in group.list"
									:key="capability"
									:model-value="chosen.includes(capability)"
									:label="capability"
									class="break-all py-2.5 sm:py-1"
									@update:model-value="(checked: boolean) => toggle(capability, checked)"
								/>
							</div>
						</section>
					</div>
				</div>
			</Card>
		</div>
	</div>

	<Card v-else-if="role.error.value || capabilities.error.value || !slug" class="mt-6">
		<EmptyState icon="shield" :title="__('This role could not be loaded.')">
			<Button variant="outline" @click="router.push('/')">{{ __('Back to roles') }}</Button>
		</EmptyState>
	</Card>

	<div v-else class="mt-6 flex flex-col gap-4" role="status">
		<span class="sr-only">{{ __('Loading') }}</span>
		<Skeleton height="3rem" />
		<Skeleton height="24rem" rounded="card" />
	</div>
</template>
