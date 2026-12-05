<script setup lang="ts">
import { computed, ref } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import { useGoBack } from '@/composables/useRouteFilters';
import { useSessionStore } from '@/stores/session';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import IconButton from '@/ui/IconButton.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import ProfileFieldModal from './ProfileFieldModal.vue';
import { useFieldDefinitions, useSaveFieldDefinitions } from './fieldsApi';
import { moveField, type ProfileField } from './profileFields';

/**
 * Which fields the site adds to its users' profiles. Every change (a field added, changed, moved
 * or removed) saves the whole list at once: it is short, and its order is part of what is saved.
 */

const session = useSessionStore();
const goBack = useGoBack();
const confirm = useConfirm();
const definitions = useFieldDefinitions();
const save = useSaveFieldDefinitions();

const fields = computed(() => definitions.data.value ?? []);
const modalOpen = ref(false);
/** Index of the field in the dialog, or `null` when it is adding one. */
const editing = ref<number | null>(null);

const editedField = computed(() => (editing.value === null ? null : (fields.value[editing.value] ?? null)));
const takenKeys = computed(() => fields.value.filter((_field, index) => index !== editing.value).map((field) => field.key));

const typeNames = computed<Record<string, string>>(() => ({
	text: __('Text'),
	textarea: __('Long text'),
	number: __('Number'),
	email: __('Email'),
	tel: __('Phone'),
	url: __('Web address'),
	date: __('Date'),
	select: __('List of options'),
	toggle: __('On or off'),
}));

function openModal(index: number | null): void {
	editing.value = index;
	modalOpen.value = true;
}

async function store(field: ProfileField): Promise<void> {
	const index = editing.value;
	const next = index === null ? [...fields.value, field] : fields.value.map((current, position) => (position === index ? field : current));

	await save.mutateAsync({ fields: next, message: index === null ? __('Field added') : __('Field updated') }).then(
		() => (modalOpen.value = false),
		// The mutation already said why; the dialog stays open with what was typed.
		() => undefined,
	);
}

function move(index: number, step: -1 | 1): void {
	save.mutate({ fields: moveField(fields.value, index, step), message: __('Order saved') });
}

async function remove(index: number): Promise<void> {
	const field = fields.value[index]!;
	const confirmed = await confirm({
		title: sprintf(__('Remove “%s”?'), field.label),
		message: __('The field leaves every profile. What users already filled in stays stored, and comes back if a field with the same key is added again.'),
		confirmLabel: __('Remove'),
		danger: true,
	});

	if (confirmed) {
		save.mutate({ fields: fields.value.filter((_current, position) => position !== index), message: __('Field removed') });
	}
}
</script>

<template>
	<PageHeader :title="__('Profile fields')" :description="__('Fields added to every user’s profile, in the order they are shown.')" back @back="goBack('/')">
		<template v-if="session.can('manage_options')" #actions>
			<Button icon="plus" class="fd:max-sm:h-11" @click="openModal(null)">{{ __('Add field') }}</Button>
		</template>
	</PageHeader>

	<Card v-if="!session.can('manage_options')" class="fd:mt-6">
		<EmptyState icon="list" :title="__('You are not allowed to change the profile fields.')" />
	</Card>

	<Card v-else-if="definitions.isPending.value" class="fd:mt-6">
		<Skeleton :lines="4" />
	</Card>

	<Card v-else-if="!fields.length" class="fd:mt-6">
		<EmptyState icon="list" :title="__('No profile fields yet')" :description="__('Add what the site needs to know about its users: a document number, a birth date, a company.')">
			<Button icon="plus" @click="openModal(null)">{{ __('Add field') }}</Button>
		</EmptyState>
	</Card>

	<Card v-else flush class="fd:mt-6">
		<ul class="fd:divide-y fd:divide-ui-border" data-testid="profile-fields">
			<li v-for="(field, index) in fields" :key="field.key" class="fd:flex fd:flex-wrap fd:items-center fd:gap-x-4 fd:gap-y-2 fd:p-4">
				<div class="fd:min-w-0 fd:flex-1 fd:basis-48">
					<p class="fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ field.label }}</p>
					<p class="fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ typeNames[field.type] }} · {{ field.key }}</p>
				</div>
				<span class="fd:flex fd:flex-wrap fd:gap-2">
					<Badge v-if="field.required" tone="warning">{{ __('Required') }}</Badge>
					<Badge :tone="field.customer ? 'info' : 'neutral'">{{ field.customer ? __('Filled in by the user') : __('Staff only') }}</Badge>
				</span>
				<span class="fd:flex fd:items-center fd:gap-1">
					<IconButton icon="arrow-up" size="sm" :label="sprintf(__('Move “%s” up'), field.label)" :disabled="index === 0 || save.isLoading.value" @click="move(index, -1)" />
					<IconButton icon="arrow-down" size="sm" :label="sprintf(__('Move “%s” down'), field.label)" :disabled="index === fields.length - 1 || save.isLoading.value" @click="move(index, 1)" />
					<IconButton icon="edit" size="sm" :label="sprintf(__('Edit “%s”'), field.label)" @click="openModal(index)" />
					<IconButton icon="trash" size="sm" :label="sprintf(__('Remove “%s”'), field.label)" @click="remove(index)" />
				</span>
			</li>
		</ul>
	</Card>

	<ProfileFieldModal v-model:open="modalOpen" :field="editedField" :taken-keys="takenKeys" :saving="save.isLoading.value" @save="store" />
</template>
