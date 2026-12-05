<script setup lang="ts">
import { useMutation, useQuery, useQueryCache } from '@pinia/colada';
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useConfirm } from '@/composables/useConfirm';
import { useGoBack } from '@/composables/useRouteFilters';
import { useToasts } from '@/composables/useToasts';
import { useApi } from '@/core/api';
import { query } from '@/core/api/client';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { refreshQueries } from '@/core/queries';
import { dateTimeText } from '@/core/tasks';
import { diffLines, hasChanges, type DiffLine } from '@/shared/wp/textDiff';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { postKeys, useAuthors } from './queries';
import { postsScreen } from './screen';

/**
 * The versions WordPress kept of one post: who saved each and when, what each one changed against
 * the one before it, and putting the post back to one of them.
 */

/** A revision as `wp/v2` answers it in the edit context. */
interface Revision {
	id: number;
	author: number;
	date: string;
	title: { raw?: string; rendered: string };
	content: { raw?: string; rendered: string };
	excerpt: { raw?: string; rendered: string };
}

const route = useRoute();
const goBack = useGoBack();
const confirm = useConfirm();
const toasts = useToasts();
const cache = useQueryCache();
const { wp, panel } = useApi();
const screen = postsScreen();

const postId = computed(() => Number(route.params.id) || 0);
const base = screen.postType.rest_base;

const post = useQuery({
	key: () => ['posts', 'revisions-of', base, postId.value],
	enabled: () => postId.value > 0,
	query: () => wp.request<{ id: number; title: { raw?: string; rendered: string }; link: string }>('GET', `${base}/${postId.value}${query({ context: 'edit', _fields: 'id,title,link' })}`),
});

const revisions = useQuery({
	key: () => ['posts', 'revisions', base, postId.value],
	enabled: () => postId.value > 0,
	// Newest first, as WordPress answers them.
	query: async () => (await wp.requestPage<Revision>(`${base}/${postId.value}/revisions${query({ context: 'edit', per_page: 100 })}`)).items,
});

const authors = useAuthors();
const authorName = (id: number) => authors.data.value?.find((author) => author.value === String(id))?.label ?? __('Unknown author');

const list = computed(() => revisions.data.value ?? []);
const selectedId = ref(0);

// The revision the address asks for (WordPress's own links name one), or the newest.
watch(
	list,
	(items) => {
		const asked = Number(route.query.revision) || 0;

		selectedId.value = items.some((item) => item.id === asked) ? asked : (items[0]?.id ?? 0);
	},
	{ immediate: true },
);

const selectedIndex = computed(() => list.value.findIndex((item) => item.id === selectedId.value));
const selected = computed(() => list.value[selectedIndex.value] ?? null);
/** The version saved before the selected one; the oldest is compared with nothing. */
const previous = computed(() => list.value[selectedIndex.value + 1] ?? null);

const raw = (field?: { raw?: string; rendered: string }) => field?.raw ?? field?.rendered ?? '';

const sections = computed<{ label: string; lines: DiffLine[] }[]>(() => {
	if (!selected.value) {
		return [];
	}

	return [
		{ label: __('Title'), lines: diffLines(raw(previous.value?.title), raw(selected.value.title)) },
		{ label: __('Content'), lines: diffLines(raw(previous.value?.content), raw(selected.value.content)) },
		{ label: __('Excerpt'), lines: diffLines(raw(previous.value?.excerpt), raw(selected.value.excerpt)) },
	].filter((section) => section.lines.length > 0);
});

const unchanged = computed(() => sections.value.every((section) => !hasChanges(section.lines)));
const title = computed(() => (post.data.value ? htmlToText(raw(post.data.value.title)) || __('(no title)') : ''));

const restore = useMutation({
	mutation: (revision: number) => panel.request('POST', `posts/${postId.value}/revisions/${revision}/restore`),
	onSuccess: () => {
		toasts.success(__('Revision restored'));
		refreshQueries(cache, postKeys.root);
		goBack('/');
	},
	onError: (error) => toasts.error(errorMessage(error)),
});

async function askThenRestore(): Promise<void> {
	if (!selected.value) {
		return;
	}

	const confirmed = await confirm({
		title: __('Restore this revision?'),
		message: sprintf(__('The content goes back to how it was on %s. What is there now is kept as a revision, so this can be undone.'), dateTimeText(selected.value.date)),
		confirmLabel: __('Restore'),
	});

	if (confirmed) {
		restore.mutate(selected.value.id);
	}
}

const LINE = { same: 'fd:text-ui-muted', added: 'fd:bg-(--fd-ui-notice-success-bg) fd:text-ui-text', removed: 'fd:bg-(--fd-ui-notice-error-bg) fd:text-ui-text fd:line-through fd:decoration-ui-danger/60' } as const;
const SIGN = { same: ' ', added: '+', removed: '−' } as const;
</script>

<template>
	<PageHeader :title="title ? sprintf(__('Revisions of “%s”'), title) : __('Revisions')" :description="list.length ? sprintf(__('%s version(s) kept'), String(list.length)) : ''" back @back="goBack('/')">
		<template v-if="selected" #actions>
			<Button icon="history" class="fd:max-sm:min-h-11" :loading="restore.isLoading.value" :disabled="selectedIndex === 0" @click="askThenRestore">{{ __('Restore this revision') }}</Button>
		</template>
	</PageHeader>

	<Notice v-if="revisions.error.value" tone="error" class="fd:mt-6">{{ errorMessage(revisions.error.value) }}</Notice>

	<div v-else-if="revisions.isPending.value" class="fd:mt-6 fd:flex fd:flex-col fd:gap-3">
		<Skeleton v-for="index in 4" :key="index" height="3.5rem" rounded="card" />
	</div>

	<Card v-else-if="!list.length" class="fd:mt-6">
		<EmptyState icon="history" :title="__('No revisions')" :description="__('WordPress keeps a version each time this content is saved with changes. There is none yet.')" />
	</Card>

	<div v-else class="fd:mt-6 fd:grid fd:gap-6 fd:@container fd:lg:grid-cols-[20rem_minmax(0,1fr)]">
		<Card flush :title="__('Versions')">
			<ol class="fd:flex fd:max-h-[32rem] fd:flex-col fd:gap-1 fd:relative fd:overflow-y-auto fd:p-2" data-testid="revision-list">
				<li v-for="(revision, index) in list" :key="revision.id">
					<button
						type="button"
						:aria-current="revision.id === selectedId ? 'true' : undefined"
						:class="['fd:flex fd:min-h-11 fd:w-full fd:flex-col fd:items-start fd:gap-0.5 fd:rounded-lg fd:px-3 fd:py-2 fd:text-left fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary', revision.id === selectedId ? 'fd:bg-ui-primary/10' : 'fd:hover:bg-ui-surface-muted']"
						@click="selectedId = revision.id"
					>
						<span class="fd:flex fd:items-center fd:gap-2 fd:text-theme-sm fd:font-medium fd:text-ui-text">
							{{ dateTimeText(revision.date) }}
							<Badge v-if="index === 0" tone="info">{{ __('Current') }}</Badge>
						</span>
						<!-- On the tinted background of the selected row the muted tone falls under 4.5:1. -->
						<span :class="['fd:text-theme-xs', revision.id === selectedId ? 'fd:text-ui-text' : 'fd:text-ui-muted']">{{ authorName(revision.author) }}</span>
					</button>
				</li>
			</ol>
		</Card>

		<Card :title="previous ? __('What this version changed') : __('The first version kept')" :description="previous ? sprintf(__('Compared with the version of %s.'), dateTimeText(previous.date)) : ''">
			<p v-if="unchanged && previous" class="fd:text-theme-sm fd:text-ui-muted">{{ __('Nothing in the title, content or excerpt changed in this version.') }}</p>
			<div v-else class="fd:flex fd:flex-col fd:gap-5" data-testid="revision-diff">
				<section v-for="section in sections" :key="section.label">
					<h3 class="fd:mb-2 fd:font-medium fd:text-ui-text">{{ section.label }}</h3>
					<div class="fd:relative fd:overflow-x-auto fd:rounded-xl fd:border fd:border-ui-border">
						<p v-for="(line, index) in section.lines" :key="index" :class="['fd:flex fd:gap-2 fd:px-3 fd:py-1 fd:font-mono fd:text-theme-xs', LINE[line.type]]">
							<span class="fd:shrink-0 fd:select-none" aria-hidden="true">{{ SIGN[line.type] }}</span>
							<span class="fd:sr-only">{{ line.type === 'added' ? __('Added:') : line.type === 'removed' ? __('Removed:') : '' }}</span>
							<span class="fd:whitespace-pre-wrap fd:break-words">{{ line.text || ' ' }}</span>
						</p>
					</div>
				</section>
			</div>
		</Card>
	</div>
</template>
