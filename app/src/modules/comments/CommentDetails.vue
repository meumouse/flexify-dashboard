<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { __ } from '@/core/i18n';
import { AcfSections } from '@/modules/acf/lazy';
import { useAcfSection } from '@/modules/acf/useAcfSection';
import { useSessionStore } from '@/stores/session';
import { dateTimeText } from '@/core/tasks';
import { useGoBack } from '@/composables/useRouteFilters';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
import Avatar from '@/ui/Avatar.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Textarea from '@/ui/Textarea.vue';
import { STATUSES, changedFields, draftOf, postOf, postTitleOf, statusLabels, type CommentDraft } from './comments';
import { useComment, useCommentMutations } from './queries';

/**
 * One comment, open for moderation: who wrote it, what they wrote, what was decided, and a reply.
 * On a phone it is the second level of a stack: the bar's back returns to the list as it was left.
 */
const route = useRoute();
const confirm = useConfirm();
const goBack = useGoBack();
const labels = statusLabels();

const id = computed(() => Number(route.params.id) || 0);
const comment = useComment(id);
const { save, bulk, reply, remove } = useCommentMutations();
const toasts = useToasts();
const session = useSessionStore();

// The fields Advanced Custom Fields adds to the comments of this post type.
const acf = useAcfSection(() => (comment.data.value ? { object: 'comment', id: comment.data.value.id } : null));
const classicUrl = computed(() => `${session.urls.admin}comment.php?action=editcomment&c=${id.value}`);

const draft = ref<CommentDraft | null>(null);
const replyText = ref('');

const original = computed(() => (comment.data.value ? draftOf(comment.data.value) : null));
const changes = computed(() => (draft.value && original.value ? changedFields(draft.value, original.value) : {}));
const changed = computed(() => Object.keys(changes.value).length > 0);
const dirty = computed(() => changed.value || acf.dirty.value || replyText.value.trim() !== '');

watch(original, (value) => (draft.value = value ? { ...value } : null), { immediate: true });

useUnsavedChanges(dirty);

const inTrash = computed(() => comment.data.value?.status === 'trash');
const statusOptions = STATUSES.map((value) => ({ value, label: labels[value] }));
const title = computed(() => comment.data.value?.author_name || __('Anonymous'));

/** The comment first, then its custom fields; neither while one of the fields is refused. */
async function onSave(): Promise<void> {
	const current = comment.data.value;

	if (!current || !(await acf.validate())) {
		return;
	}

	const withComment = changed.value;

	if (withComment && !(await save.mutateAsync({ id: current.id, data: changes.value }).then(() => true, () => false))) {
		return;
	}

	// The comment's own save says it was updated; fields saved alone say so themselves.
	if (acf.dirty.value && (await acf.save(current.id)) && !withComment) {
		toasts.success(__('Comment updated'));
	}
}

async function sendReply(): Promise<void> {
	if (!comment.data.value || !replyText.value.trim()) {
		return;
	}

	await reply.mutateAsync({ parent: comment.data.value, content: replyText.value.trim() }).catch(() => undefined);

	if (!reply.error.value) {
		replyText.value = '';
	}
}

async function askThenRemove(): Promise<void> {
	const current = comment.data.value;

	if (!current) {
		return;
	}

	const trashed = inTrash.value;
	const confirmed = await confirm({
		title: trashed ? __('Delete permanently?') : __('Move to the trash?'),
		message: trashed ? __('This comment will be deleted for good. There is no undo.') : __('You can restore it from the trash later.'),
		confirmLabel: trashed ? __('Delete permanently') : __('Move to the trash'),
		danger: true,
	});

	if (confirmed) {
		// The draft is what is being thrown away: leaving must not ask about it again.
		draft.value = original.value ? { ...original.value } : null;
		replyText.value = '';
		await bulk.mutateAsync({ ids: [current.id], action: remove(trashed), message: trashed ? __('Comment deleted') : __('Comment moved to the trash') });
		goBack('/');
	}
}
</script>

<template>
	<PageHeader :title="title" back @back="goBack('/')">
		<template #actions>
			<Button v-if="comment.data.value" variant="outline" icon="trash" class="fd:max-sm:min-h-11" @click="askThenRemove">{{ inTrash ? __('Delete permanently') : __('Move to the trash') }}</Button>
			<Button v-if="draft" icon="save" class="fd:max-sm:min-h-11" :loading="save.isLoading.value || acf.busy.value" :disabled="!changed && !acf.dirty.value" @click="onSave">{{ __('Save changes') }}</Button>
		</template>
	</PageHeader>

	<div v-if="comment.isPending.value && !comment.error.value" class="fd:mt-6 fd:grid fd:gap-6">
		<Skeleton height="2.5rem" width="16rem" />
		<Skeleton height="16rem" rounded="card" />
	</div>

	<Notice v-else-if="comment.error.value || !comment.data.value || !draft" tone="error" class="fd:mt-6">{{ __('This comment could not be loaded.') }}</Notice>

	<div v-else class="fd:mt-6 fd:grid fd:gap-6 fd:lg:grid-cols-3">
		<div class="fd:flex fd:flex-col fd:gap-6 fd:lg:col-span-2">
			<Card>
				<FormField :label="__('Comment')">
					<Textarea v-model="draft.content" :rows="8" />
				</FormField>
			</Card>

			<Card v-if="acf.groups.value.length || acf.undrawn.value.length" :title="__('Custom fields')" data-testid="comment-acf">
				<div class="fd:flex fd:flex-col fd:gap-4">
					<AcfSections v-model="acf.draft.value" :groups="acf.groups.value" :errors="acf.errors.value" :undrawn="acf.undrawn.value" :classic-url="classicUrl" />
				</div>
			</Card>

			<Card :title="__('Reply')">
				<form class="fd:flex fd:flex-col fd:gap-3" @submit.prevent="sendReply">
					<FormField :label="__('Your reply')" :hint="__('It is published under your name, as an approved comment.')">
						<Textarea v-model="replyText" :rows="4" />
					</FormField>
					<div class="fd:flex fd:justify-end">
						<Button type="submit" icon="message" class="fd:max-sm:min-h-11" :loading="reply.isLoading.value" :disabled="!replyText.trim()">{{ __('Send reply') }}</Button>
					</div>
				</form>
			</Card>
		</div>

		<div class="fd:flex fd:flex-col fd:gap-6">
			<Card :title="__('Author')">
				<div class="fd:mb-4 fd:flex fd:items-center fd:gap-3">
					<Avatar :src="comment.data.value.author_avatar_urls?.['96']" :name="comment.data.value.author_name" />
					<div class="fd:min-w-0">
						<p class="fd:truncate fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ title }}</p>
						<p v-if="comment.data.value.author_ip" class="fd:truncate fd:text-theme-xs fd:text-ui-muted">{{ comment.data.value.author_ip }}</p>
					</div>
				</div>

				<div class="fd:flex fd:flex-col fd:gap-4">
					<FormField :label="__('Name')"><Input v-model="draft.author_name" autocomplete="off" /></FormField>
					<FormField :label="__('Email')"><Input v-model="draft.author_email" type="email" autocomplete="off" /></FormField>
					<FormField :label="__('Website')"><Input v-model="draft.author_url" type="url" autocomplete="off" /></FormField>
				</div>
			</Card>

			<Card :title="__('Moderation')">
				<div class="fd:flex fd:flex-col fd:gap-4">
					<FormField :label="__('Status')"><Select v-model="draft.status" :options="statusOptions" /></FormField>

					<div>
						<p class="fd:mb-1 fd:text-theme-xs fd:font-semibold fd:uppercase fd:tracking-wide fd:text-ui-muted">{{ __('In reply to') }}</p>
						<a v-if="postOf(comment.data.value)" :href="postOf(comment.data.value)?.link" target="_blank" rel="noopener" class="fd:text-theme-sm fd:text-ui-primary fd:hover:underline">
							{{ postTitleOf(comment.data.value) }}
						</a>
						<p v-else class="fd:text-theme-sm fd:text-ui-muted">—</p>
					</div>

					<div>
						<p class="fd:mb-1 fd:text-theme-xs fd:font-semibold fd:uppercase fd:tracking-wide fd:text-ui-muted">{{ __('Date') }}</p>
						<p class="fd:text-theme-sm fd:text-ui-text">{{ dateTimeText(comment.data.value.date) }}</p>
					</div>

					<Button :href="comment.data.value.link" target="_blank" variant="outline" icon="eye" block>{{ __('View on the site') }}</Button>
				</div>
			</Card>
		</div>
	</div>
</template>
