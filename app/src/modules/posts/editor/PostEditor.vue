<script setup lang="ts">
import { useQueryCache } from '@pinia/colada';
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useScreenLayout, type LayoutCard } from '@/composables/useScreenLayout';
import { useConfirm } from '@/composables/useConfirm';
import { useMediaPicker } from '@/composables/useMediaPicker';
import { useGoBack } from '@/composables/useRouteFilters';
import { useToasts } from '@/composables/useToasts';
import { useUnsavedChanges } from '@/composables/useUnsavedChanges';
import { errorMessage, isNotFound } from '@/core/errors';
import { __, sprintf } from '@/core/i18n';
import { AcfSections } from '@/modules/acf/lazy';
import { useAcfSection } from '@/modules/acf/useAcfSection';
import { SeoFields } from '@/modules/seo/lazy';
import { useSeoSection } from '@/modules/seo/useSeoSection';
import { refreshQueries } from '@/core/queries';
import { useSessionStore } from '@/stores/session';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import CardArranger from '@/ui/CardArranger.vue';
import CardColumns from '@/ui/CardColumns.vue';
import DatePicker from '@/ui/DatePicker.vue';
import Dropdown, { type DropdownItem } from '@/ui/Dropdown.vue';
import EmptyState from '@/ui/EmptyState.vue';
import FormField from '@/ui/FormField.vue';
import Icon from '@/ui/icons/Icon.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import RichText from '@/ui/RichText.vue';
import Select from '@/ui/Select.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import ChoiceList from '../ChoiceList.vue';
import { postKeys, useAuthors, useTerms } from '../queries';
import { usePostEditorApi } from './postEditorApi';
import { draftStatus, emptyPostForm, isLive, postPayload, postToForm, publishStatus, splitTags, unsupportedMarkup, validatePostForm, type EditablePost, type PostForm, type PostFormErrors, type PostImage } from './postForm';

/**
 * The editor of a blog post: title, formatted text, excerpt, publishing, featured image, categories,
 * tags and the SEO fields. `#/new` creates, `#/edit/<id>` edits.
 *
 * It writes plain HTML. A post written with blocks is not opened here — saving would flatten the
 * blocks — and the WordPress editor is one link away from every state of the screen.
 */

/** A literal `https://` attribute trips the template type checker; a binding does not. */
const URL_PLACEHOLDER = 'https://';

const session = useSessionStore();
const api = usePostEditorApi();
const route = useRoute();
const router = useRouter();
const goBack = useGoBack();
const confirm = useConfirm();
const toasts = useToasts();
const pickMedia = useMediaPicker();
const cache = useQueryCache();

const canPublish = session.can('publish_posts');
const canEditOthers = session.can('edit_others_posts');

const id = ref(0);
const isNew = computed(() => !id.value);
const loading = ref(false);
const notFound = ref(false);
/** The post was written with blocks: it is the block editor's to open. */
const hasBlocks = ref(false);
/** A load that failed for another reason than the post being gone: shown with another try. */
const loadError = ref<unknown>(null);
const saving = ref(false);
const post = ref<EditablePost | null>(null);
const form = reactive<PostForm>(emptyPostForm(session.user.id));
/** The form as the server last had it; `null` until the post exists. */
const saved = ref<PostForm | null>(null);
const savedSnapshot = ref(JSON.stringify(form));
const errors = ref<PostFormErrors>({});
const newCategory = ref('');

const categoriesQuery = useTerms('categories');
const authorsQuery = useAuthors(() => canEditOthers);

// The fields Advanced Custom Fields adds to this post. Its location rules look at what the form
// holds, not only at what is stored: a group located at a category shows as soon as it is ticked.
const acf = useAcfSection(() =>
	loading.value || notFound.value || hasBlocks.value || loadError.value
		? null
		: { object: 'post', id: id.value, context: { post_type: 'post', post_status: form.status, post_terms: { category: form.categories } } },
);
/** The groups by where ACF puts them on the editor: `acf_after_title` and `normal` in the main column, `side` beside it. */
const acfGroups = computed(() => ({
	afterTitle: acf.groups.value.filter((group) => group.position === 'acf_after_title'),
	normal: acf.groups.value.filter((group) => group.position !== 'acf_after_title' && group.position !== 'side'),
	side: acf.groups.value.filter((group) => group.position === 'side'),
}));
// What the site's SEO plugin stores for this post, when there is one: its fields take the place of
// the three the panel keeps by itself. The plugin's variables read the post as the form holds it;
// the start of the text is enough for the ones that quote it.
const seo = useSeoSection(
	() => (loading.value || notFound.value || hasBlocks.value || loadError.value ? null : { object: 'post', id: id.value, type: 'post' }),
	() => ({ title: form.title, excerpt: form.excerpt, content: form.content.slice(0, 2000), slug: form.slug }),
);

/** Whether a part of the editor is shown: a field group can ask to hide it, as on the native editor. */
const shows = (part: string) => !acf.hidden.value.has(part);

// The title with the content, and the publish box, are the post itself: they move but always show.
// What a field group hides is not offered: it is not on the screen to begin with.
const layout = useScreenLayout(
	'post',
	(): LayoutCard[] => [
		{ id: 'content', label: __('Title and content'), column: 'main', fixed: true },
		...acfGroups.value.afterTitle.map((group) => ({ id: `acf:${group.key}`, label: group.title, column: 'main' as const })),
		...(shows('excerpt') ? [{ id: 'excerpt', label: __('Excerpt'), column: 'main' as const }] : []),
		{ id: 'seo', label: __('Search engines'), column: 'main' },
		...acfGroups.value.normal.map((group) => ({ id: `acf:${group.key}`, label: group.title, column: 'main' as const })),
		{ id: 'publish', label: __('Publish'), column: 'side', fixed: true },
		...acfGroups.value.side.map((group) => ({ id: `acf:${group.key}`, label: group.title, column: 'side' as const })),
		...(shows('featured_image') ? [{ id: 'featured_image', label: __('Featured image'), column: 'side' as const }] : []),
		...(shows('categories') ? [{ id: 'categories', label: __('Categories'), column: 'side' as const }] : []),
		...(shows('tags') ? [{ id: 'tags', label: __('Tags'), column: 'side' as const }] : []),
	],
	{
		// While the fields have errors every group shows, whatever the user chose: the save failed on one
		// of them, and a hidden card would hide the field the message is about.
		reveal: () => (Object.keys(acf.errors.value).length ? acf.groups.value.map((group) => `acf:${group.key}`) : []),
	},
);

const snapshot = computed(() => JSON.stringify(form));
const isDirty = computed(() => snapshot.value !== savedSnapshot.value || acf.dirty.value || seo.dirty.value);
const live = computed(() => isLive(post.value?.status ?? ''));
/** What saving from here would drop from the post as it was written elsewhere. */
const dropped = computed(() => (post.value ? unsupportedMarkup(post.value.flexify_editor_content ?? post.value.content.raw) : []));
const classicUrl = computed(() => (isNew.value ? `${session.urls.admin}post-new.php?fd_classic=1` : `${session.urls.admin}post.php?post=${id.value}&action=edit&fd_classic=1`));

useUnsavedChanges(() => isDirty.value && !saving.value, { message: __('Your changes to this post have not been saved.') });

function fill(data: EditablePost, tagNames: string[], featured: PostImage | null): void {
	post.value = data;
	Object.assign(form, postToForm(data, tagNames, featured));
	saved.value = { ...form };
	savedSnapshot.value = JSON.stringify(form);
}

async function load(routeId: number): Promise<void> {
	id.value = routeId;
	notFound.value = false;
	hasBlocks.value = false;
	loadError.value = null;
	post.value = null;
	errors.value = {};

	if (!routeId) {
		Object.assign(form, emptyPostForm(session.user.id));
		saved.value = null;
		savedSnapshot.value = JSON.stringify(form);
		return;
	}

	loading.value = true;

	try {
		const data = await api.load(routeId);

		if ((data.content.block_version ?? 0) > 0) {
			hasBlocks.value = true;
			return;
		}

		const [tagNames, featured] = await Promise.all([api.tagNames(data.tags ?? []), api.image(data.featured_media)]);

		fill(data, tagNames, featured);
	} catch (error) {
		if (isNotFound(error)) {
			notFound.value = true;
		} else {
			loadError.value = error;
		}
	} finally {
		loading.value = false;
	}
}

watch(
	() => Number(route.params.id) || 0,
	(routeId) => {
		// Saving a new post replaces `#/new` with `#/edit/<id>`: the editor already holds it.
		if (routeId && routeId === id.value && post.value) {
			return;
		}

		void load(routeId);
	},
	{ immediate: true },
);

function savedMessage(status: string): string {
	if (status === 'future') {
		return __('Post scheduled');
	}

	if (status === 'pending') {
		return __('Post sent for review');
	}

	return isLive(status) ? (live.value ? __('Post updated') : __('Post published')) : __('Draft saved');
}

async function save(status: string): Promise<void> {
	errors.value = validatePostForm(form);

	if (Object.keys(errors.value).length) {
		toasts.error(__('Please review the highlighted fields'));
		return;
	}

	// The post is not saved while one of its custom fields is refused.
	if (!(await acf.validate())) {
		return;
	}

	saving.value = true;

	try {
		const names = splitTags(form.tags);
		const tags = await api.tagsByName(names);
		const created = isNew.value;
		const data = await api.save(id.value, postPayload(form, { status, tags, saved: saved.value }));
		const message = savedMessage(data.status);

		// The custom fields go after the post, which has an id by now. A failure there is toasted
		// by the section; the post itself is saved.
		await acf.save(data.id);
		// So do the SEO plugin's fields.
		await seo.save(data.id);

		fill(data, names, form.featured);
		id.value = data.id;
		refreshQueries(cache, postKeys.root);
		toasts.success(message);

		if (created) {
			await router.replace(`/edit/${data.id}`);
		}
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		saving.value = false;
	}
}

async function chooseFeatured(): Promise<void> {
	const [image] = await pickMedia({ title: __('Featured image'), button: __('Set featured image'), type: 'image' });

	if (image) {
		form.featured = { id: image.id, src: image.url || image.src, alt: image.alt };
	}
}

async function createCategory(): Promise<void> {
	const name = newCategory.value.trim();

	if (!name) {
		return;
	}

	try {
		const created = await api.createCategory(name);

		cache.setQueryData(postKeys.terms('categories'), [...(categoriesQuery.data.value ?? []), { value: String(created.id), label: created.name }]);
		form.categories = [...form.categories, created.id];
		newCategory.value = '';
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

async function trashPost(): Promise<void> {
	if (!(await confirm({ title: __('Move to trash?'), message: form.title, confirmLabel: __('Move to trash'), danger: true }))) {
		return;
	}

	try {
		await api.trash(id.value);
		savedSnapshot.value = snapshot.value;
		toasts.success(__('Post moved to the trash'));
		refreshQueries(cache, postKeys.root);
		await router.push('/');
	} catch (error) {
		toasts.error(errorMessage(error));
	}
}

const title = computed(() => (isNew.value ? __('Add post') : form.title || __('(No title)')));

const statusOptions = computed(() => [
	{ value: 'draft', label: __('Draft') },
	{ value: 'pending', label: __('Pending review') },
	...(canPublish ? [{ value: 'publish', label: __('Published') }, { value: 'private', label: __('Private') }] : []),
	// Scheduled is not chosen: it is what a published post with a date ahead becomes.
	...(form.status === 'future' ? [{ value: 'future', label: __('Scheduled') }] : []),
]);

const primaryLabel = computed(() => {
	if (!canPublish) {
		return __('Submit for review');
	}

	return live.value ? __('Update') : __('Publish');
});

/** The link of a post nobody can see yet only opens with `preview`. */
const viewUrl = computed(() => {
	if (!post.value?.link) {
		return '';
	}

	return post.value.status === 'publish' ? post.value.link : `${post.value.link}${post.value.link.includes('?') ? '&' : '?'}preview=true`;
});

const moreActions = computed<DropdownItem[]>(() => [
	...(viewUrl.value ? [{ id: 'view', label: post.value?.status === 'publish' ? __('View post') : __('Preview'), icon: 'arrow-up-right', href: viewUrl.value, newTab: true }] : []),
	...(isNew.value ? [] : [{ id: 'revisions', label: __('Revisions'), icon: 'rotate-ccw', to: `/revisions/${id.value}` }]),
	{ id: 'classic', label: __('Open in the WordPress editor'), icon: 'edit', href: classicUrl.value },
	...(isNew.value ? [] : [{ id: 'sep', label: '', separator: true }, { id: 'trash', label: __('Move to trash'), icon: 'trash', danger: true }]),
]);

const lastModified = computed(() => (post.value?.modified ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(post.value.modified)) : ''));
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6 fd:@container" data-fd-component="post-editor">
		<template v-if="loading">
			<Skeleton width="18rem" height="2rem" />
			<div class="fd:grid fd:gap-6 fd:@5xl:grid-cols-3">
				<div class="fd:flex fd:flex-col fd:gap-6 fd:@5xl:col-span-2"><Skeleton height="24rem" rounded="card" /><Skeleton height="10rem" rounded="card" /></div>
				<div class="fd:flex fd:flex-col fd:gap-6"><Skeleton height="14rem" rounded="card" /><Skeleton height="14rem" rounded="card" /></div>
			</div>
		</template>

		<template v-else-if="loadError">
			<PageHeader :title="__('Post')" back @back="goBack('/')" />
			<Notice tone="error" :title="__('The post could not be loaded.')">
				{{ errorMessage(loadError) }}
				<Button variant="outline" size="sm" icon="refresh-cw" class="fd:mt-3" @click="load(id)">{{ __('Try again') }}</Button>
			</Notice>
		</template>

		<template v-else-if="notFound">
			<PageHeader :title="__('Post not found')" back @back="goBack('/')" />
			<Card>
				<EmptyState icon="search" :title="__('Post not found')" :description="__('The post may have been deleted or you do not have permission to edit it.')">
					<Button icon="arrow-left" variant="outline" to="/">{{ __('Back to posts') }}</Button>
				</EmptyState>
			</Card>
		</template>

		<template v-else-if="hasBlocks">
			<PageHeader :title="__('Post')" back @back="goBack('/')" />
			<Card>
				<EmptyState icon="edit" :title="__('This post was written with blocks')" :description="__('This editor writes plain formatted text, and saving here would flatten the blocks. Edit the post in the WordPress editor.')">
					<Button icon="edit" :href="classicUrl">{{ __('Open in the WordPress editor') }}</Button>
				</EmptyState>
			</Card>
		</template>

		<form v-else class="fd:flex fd:flex-col fd:gap-6" novalidate @submit.prevent="save(publishStatus(form.status, canPublish))">
			<PageHeader :title="title" back @back="goBack('/')">
				<template #actions>
					<Badge v-if="isDirty" tone="warning">{{ __('Unsaved changes') }}</Badge>
					<CardArranger :cards="layout.arranger.value" @toggle="layout.toggle" @step="layout.step" @reset="layout.reset" />
					<Dropdown :items="moreActions" :label="__('More actions')" sheet @select="$event === 'trash' && trashPost()">
						<template #trigger="{ toggle, attrs }">
							<IconButton icon="dots-horizontal" :label="__('More actions')" variant="outline" v-bind="attrs" @click="toggle" />
						</template>
					</Dropdown>
					<Button v-if="!live" variant="outline" class="fd:max-sm:min-h-11" :disabled="saving" @click="save(draftStatus(form.status))">{{ __('Save draft') }}</Button>
					<Button icon="check" class="fd:max-sm:min-h-11" :loading="saving" @click="save(publishStatus(form.status, canPublish))">{{ primaryLabel }}</Button>
				</template>
			</PageHeader>

			<Notice v-if="dropped.length" tone="warning" :title="__('Part of this post would be lost if saved here')">
				<p>{{ sprintf(__('It has markup this editor does not keep: %s.'), dropped.join(', ')) }}</p>
				<Button class="fd:mt-2" size="sm" variant="outline" icon="edit" :href="classicUrl">{{ __('Open in the WordPress editor') }}</Button>
			</Notice>

			<CardColumns :columns="layout.columns.value" :labels="layout.labels.value" :hidden="layout.hidden.value" @arrange="layout.arrange">
				<template #content>
					<Card>
						<div class="fd:flex fd:flex-col fd:gap-5">
							<FormField :label="__('Title')" :error="errors.title"><Input v-model="form.title" :placeholder="__('Add title')" :autofocus="isNew" /></FormField>
							<FormField v-if="shows('the_content')" :label="__('Content')">
								<RichText v-model="form.content" :placeholder="__('Start writing…')" min-height="24rem" />
							</FormField>
						</div>
					</Card>
				</template>
				<template v-for="group in acf.groups.value" :key="group.key" #[`acf:${group.key}`]>
					<Card :title="group.title" data-testid="post-acf">
						<div class="fd:flex fd:flex-col fd:gap-4">
							<AcfSections v-model="acf.draft.value" :groups="[group]" :errors="acf.errors.value" :titles="false" />
						</div>
					</Card>
				</template>
				<template #excerpt>
					<Card v-if="shows('excerpt')" :title="__('Excerpt')">
						<FormField :label="__('Excerpt')" :hint="__('A short summary, shown in lists and search results. Left empty, WordPress takes the start of the post.')">
							<Textarea v-model="form.excerpt" :rows="3" />
						</FormField>
					</Card>
				</template>
				<template #seo>
					<Card :title="__('Search engines')" data-testid="post-seo">
						<SeoFields v-if="seo.state.value !== 'none'" :seo="seo" :classic-url="classicUrl" />
						<div v-else class="fd:flex fd:flex-col fd:gap-5">
							<FormField :label="__('SEO title')" :hint="__('The title search engines show. Left empty, the post title is used.')"><Input v-model="form.seoTitle" /></FormField>
							<FormField :label="__('Meta description')"><Textarea v-model="form.seoDescription" :rows="2" /></FormField>
							<FormField :label="__('Canonical URL')" :hint="__('Only when this post is a copy of a page at another address.')">
								<Input v-model="form.canonical" type="url" :placeholder="URL_PLACEHOLDER" />
							</FormField>
						</div>
					</Card>
				</template>
				<template #publish>
					<Card :title="__('Publish')">
						<div class="fd:flex fd:flex-col fd:gap-4">
							<FormField :label="__('Status')"><Select v-model="form.status" :options="statusOptions" /></FormField>
							<FormField :label="__('Publish on')" :hint="__('Empty publishes right away; a date ahead schedules the post.')">
								<DatePicker v-model="form.date" time />
							</FormField>
							<FormField v-if="canEditOthers && shows('author')" :label="__('Author')">
								<Select v-model="form.author" :options="authorsQuery.data.value ?? []" :placeholder="authorsQuery.isPending.value ? __('Loading…') : __('Unknown author')" />
							</FormField>
							<FormField v-if="!isNew && shows('slug')" :label="__('Slug')" :hint="__('The part of the address that names this item.')">
								<Input v-model="form.slug" :spellcheck="false" autocapitalize="off" />
							</FormField>
							<FormField v-if="canPublish && canEditOthers" :label="__('Stick to the top of the blog')" inline><Switch v-model="form.sticky" /></FormField>
							<FormField v-if="!isNew && shows('discussion')" :label="__('Allow comments')" inline><Switch v-model="form.comments" /></FormField>
							<p v-if="lastModified" class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('Last modified: %s'), lastModified) }}</p>
						</div>
					</Card>
				</template>
				<template #featured_image>
					<Card v-if="shows('featured_image')" :title="__('Featured image')">
						<button
							v-if="!form.featured"
							type="button"
							class="fd:flex fd:aspect-video fd:w-full fd:flex-col fd:items-center fd:justify-center fd:gap-2 fd:rounded-xl fd:border fd:border-dashed fd:border-ui-border fd:bg-ui-surface-muted fd:text-theme-sm fd:text-ui-muted fd:transition-colors fd:hover:border-ui-primary fd:hover:text-ui-primary"
							@click="chooseFeatured"
						>
							<Icon icon="image" :size="32" />
							{{ __('Set featured image') }}
						</button>
						<div v-else class="fd:flex fd:flex-col fd:gap-2">
							<img :src="form.featured.src" :alt="form.featured.alt" class="fd:aspect-video fd:w-full fd:rounded-xl fd:border fd:border-ui-border fd:object-cover" />
							<div class="fd:flex fd:justify-end fd:gap-2">
								<Button size="sm" variant="outline" @click="chooseFeatured">{{ __('Replace') }}</Button>
								<IconButton icon="trash" :label="__('Remove featured image')" @click="form.featured = null" />
							</div>
						</div>
					</Card>
				</template>
				<template #categories>
					<Card v-if="shows('categories')" :title="__('Categories')">
						<FormField group :label="__('Categories')">
							<ChoiceList v-model="form.categories" :options="categoriesQuery.data.value ?? []" :loading="categoriesQuery.isPending.value" :empty="__('No categories yet.')" />
						</FormField>
						<div class="fd:mt-3 fd:flex fd:gap-2">
							<div class="fd:min-w-0 fd:flex-1">
								<Input v-model="newCategory" :placeholder="__('New category')" :aria-label="__('New category')" @keydown.enter.prevent="createCategory" />
							</div>
							<IconButton icon="plus" :label="__('Add category')" variant="outline" @click="createCategory" />
						</div>
					</Card>
				</template>
				<template #tags>
					<Card v-if="shows('tags')" :title="__('Tags')">
						<FormField :label="__('Tags')" :hint="__('Separate tags with commas.')"><Input v-model="form.tags" /></FormField>
					</Card>
				</template>
				<!-- The fields of a type the panel does not draw: named, with the way to the editor that has them. -->
				<template #main-end>
					<AcfSections v-if="acf.undrawn.value.length" v-model="acf.draft.value" :groups="[]" :undrawn="acf.undrawn.value" :classic-url="classicUrl" />
				</template>
			</CardColumns>
		</form>
	</div>
</template>
