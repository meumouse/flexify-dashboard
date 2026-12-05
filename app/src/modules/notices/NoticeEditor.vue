<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { __ } from '@/core/i18n';
import { useConfirm } from '@/composables/useConfirm';
import { useRoles } from '@/modules/users/api';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Checkbox from '@/ui/Checkbox.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import RadioGroup from '@/ui/RadioGroup.vue';
import RichText from '@/ui/RichText.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Switch from '@/ui/Switch.vue';
import { useNotice, useNoticeMutations } from './api';
import { draftOf, EMPTY_DRAFT, noticePayload, noticeTypes, toneOf, type Draft } from './notices';

/**
 * Writing a notice: what it says, how loudly, who sees it, whether it can be dismissed and whether it
 * also runs as a bar across every screen. The preview shows it the way wp-admin will.
 */

const route = useRoute();
const router = useRouter();
const confirm = useConfirm();
const isNew = computed(() => route.params.id === 'new');
const id = computed(() => (isNew.value ? null : Number(route.params.id) || null));
const notice = useNotice(id);
const roles = useRoles();
const { save, remove } = useNoticeMutations();

const draft = ref<Draft>({ ...EMPTY_DRAFT });

watch(
	[() => notice.data.value, isNew],
	([data, fresh]) => {
		if (fresh) {
			draft.value = { ...EMPTY_DRAFT, roles: [] };
		} else if (data) {
			draft.value = draftOf(data);
		}
	},
	{ immediate: true },
);

const original = computed(() => (notice.data.value && !isNew.value ? draftOf(notice.data.value) : EMPTY_DRAFT));
const dirty = computed(() => JSON.stringify(draft.value) !== JSON.stringify(original.value));
const ready = computed(() => isNew.value || Boolean(notice.data.value));

useUnsavedChanges(dirty, { confirmRouteLeave: false });

const typeOptions = noticeTypes().map((type) => ({ value: type.value, label: type.label }));
const title = computed(() => (isNew.value ? __('New notice') : draft.value.title || __('(No title)')));

function toggleRole(slug: string, checked: boolean): void {
	draft.value.roles = checked ? [...draft.value.roles, slug] : draft.value.roles.filter((role) => role !== slug);
}

async function submit(): Promise<void> {
	const saved = await save.mutateAsync({ id: id.value ?? undefined, data: noticePayload(draft.value, notice.data.value?.meta?.roles) }).catch(() => null);

	// A new notice gets its address, so a reload opens what was just saved.
	if (saved && isNew.value) {
		router.replace(`/notice/${saved.id}`);
	}
}

async function askThenDelete(): Promise<void> {
	const confirmed = await confirm({ title: __('Delete this notice?'), message: __('It stops being shown and cannot be brought back.'), confirmLabel: __('Delete'), danger: true });

	if (confirmed && id.value) {
		await remove.mutateAsync(id.value).catch(() => null);
		router.push('/');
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
	<PageHeader :title="title" back @back="back">
		<template v-if="ready" #actions>
			<Button v-if="!isNew" variant="outline" icon="trash" class="fd:text-ui-danger fd:max-sm:h-11" :loading="remove.isLoading.value" @click="askThenDelete">{{ __('Delete') }}</Button>
			<Button icon="save" class="fd:max-sm:h-11" :loading="save.isLoading.value" :disabled="!dirty || !draft.title.trim()" @click="submit">{{ __('Save') }}</Button>
		</template>
	</PageHeader>

	<div v-if="ready" class="fd:mt-6 fd:grid fd:gap-6 fd:lg:grid-cols-3">
		<div class="fd:flex fd:min-w-0 fd:flex-col fd:gap-6 fd:lg:col-span-2">
			<Card>
				<div class="fd:flex fd:flex-col fd:gap-4">
					<FormField :label="__('Title')" required>
						<Input v-model="draft.title" />
					</FormField>
					<FormField :label="__('Message')">
						<RichText v-model="draft.content" />
					</FormField>
				</div>
			</Card>

			<Card :title="__('How it will look')">
				<!-- The message is what was written here, shown the way wp-admin will show it. -->
				<Notice :tone="toneOf(draft.notice_type)" :title="draft.title || __('(No title)')">
					<div class="fd-notice-preview" v-html="draft.content" />
				</Notice>
			</Card>
		</div>

		<div class="fd:flex fd:flex-col fd:gap-6">
			<Card :title="__('Kind')">
				<FormField :label="__('Kind')" group class="fd:[&>legend]:sr-only">
					<RadioGroup v-model="draft.notice_type" :options="typeOptions" />
				</FormField>
			</Card>

			<Card :title="__('Who sees it')" :description="__('With nothing chosen, everyone sees it.')">
				<Skeleton v-if="roles.isPending.value" :lines="4" />
				<div v-else class="fd:flex fd:flex-col fd:gap-3" role="group" :aria-label="__('Who sees it')">
					<Checkbox
						v-for="role in roles.data.value ?? []"
						:key="role.slug"
						:model-value="draft.roles.includes(role.slug)"
						:label="role.name"
						@update:model-value="(checked: boolean) => toggleRole(role.slug, checked)"
					/>
				</div>
			</Card>

			<Card :title="__('Behaviour')">
				<div class="fd:flex fd:flex-col fd:gap-4">
					<FormField :label="__('Show this notice')" inline>
						<Switch v-model="draft.active" />
					</FormField>
					<div>
						<FormField :label="__('Can be dismissed')" inline>
							<Switch v-model="draft.dismissible" />
						</FormField>
						<p class="fd:mt-1 fd:text-theme-xs fd:text-ui-muted">{{ __('Once dismissed, that person does not see it again.') }}</p>
					</div>
					<div>
						<FormField :label="__('Show as a bar on every screen')" inline>
							<Switch v-model="draft.bar" />
						</FormField>
						<p class="fd:mt-1 fd:text-theme-xs fd:text-ui-muted">{{ __('Besides the notifications panel, it runs across the top of the admin until it is dismissed. For what nobody should miss.') }}</p>
					</div>
				</div>
			</Card>

			<Card v-if="!isNew && notice.data.value?.meta?.seen_by?.length" :title="__('Seen by')">
				<p class="fd:text-theme-sm fd:text-ui-text">{{ notice.data.value.meta.seen_by.length }}</p>
			</Card>
		</div>
	</div>

	<Card v-else-if="notice.error.value || !id" class="fd:mt-6">
		<EmptyState icon="megaphone" :title="__('This notice could not be loaded.')">
			<Button variant="outline" @click="router.push('/')">{{ __('Back to notices') }}</Button>
		</EmptyState>
	</Card>

	<div v-else class="fd:mt-6 fd:flex fd:flex-col fd:gap-4" role="status">
		<span class="fd:sr-only">{{ __('Loading') }}</span>
		<Skeleton height="20rem" rounded="card" />
	</div>
</template>

<style scoped>
/* The preview holds what the editor wrote: paragraphs and lists need their spacing back. */
.fd-notice-preview :deep(:is(p, ul, ol)) {
	margin-block: 0.25rem;
}

.fd-notice-preview :deep(ul) {
	list-style: disc;
	padding-inline-start: 1.25rem;
}

.fd-notice-preview :deep(ol) {
	list-style: decimal;
	padding-inline-start: 1.25rem;
}

.fd-notice-preview :deep(a) {
	text-decoration: underline;
}
</style>
