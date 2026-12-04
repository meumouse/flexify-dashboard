<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import IconButton from '@/ui/IconButton.vue';
import Icon from '@/ui/icons/Icon.vue';
import { countChildren, titleOf } from './postsData';
import type { PostRow } from './types';

/**
 * The title of a row: the thumbnail, the title (a link to the editor, or to the post when it cannot
 * be edited), and for pages the children it holds and the control that shows them.
 */
const props = defineProps<{ post: PostRow; hierarchical: boolean; expanded: boolean }>();

defineEmits<{ toggle: [] }>();

const children = computed(() => countChildren(props.post));
const title = computed(() => titleOf(props.post));
</script>

<template>
	<div class="flex min-w-0 items-center gap-3 text-left" :style="{ paddingInlineStart: `${post.depth * 1.5}rem` }">
		<img v-if="post.title?.image_url" :src="post.title.image_url" alt="" class="size-9 shrink-0 rounded-lg object-cover" loading="lazy" />
		<span v-else class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-ui-surface-muted text-ui-muted" aria-hidden="true"><Icon icon="file-detail" :size="18" /></span>
		<span class="min-w-0">
			<a :href="post.is_editable ? post.edit_url : post.view_url" class="block truncate text-theme-sm font-semibold text-ui-text hover:text-ui-primary hover:underline">{{ title }}</a>
			<span v-if="children" class="block text-theme-xs text-ui-muted">{{ children === 1 ? __('1 child item') : sprintf(__('%s child items'), String(children)) }}</span>
		</span>
		<!-- After the title, and only on a row that has children: before it, the slot had to be kept on
		     every row to hold the titles in line, and that pushed them all away from the column header. -->
		<IconButton
			v-if="hierarchical && post.children?.length"
			:icon="expanded ? 'chevron-down' : 'chevron-right'"
			:label="sprintf(expanded ? __('Hide the children of %s') : __('Show the children of %s'), title)"
			size="sm"
			:tooltip="false"
			:aria-expanded="expanded"
			@click="$emit('toggle')"
		/>
	</div>
</template>
