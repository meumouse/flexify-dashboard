<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { computed } from 'vue';
import { useNamespace } from '@/core/api';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { useSessionStore } from '@/stores/session';
import Icon from '@/ui/icons/Icon.vue';
import Progress from '@/ui/Progress.vue';
import CardState from './CardState.vue';

/**
 * What is left to set the store up, from WooCommerce's own task list: the progress and the tasks
 * still open, each a link to where it is done. It says so and stays quiet once the list is done.
 */

interface Task {
	id: string;
	title: string;
	isComplete: boolean;
	actionUrl?: string | null;
}

interface TaskList {
	id: string;
	isHidden: boolean;
	tasks: Task[];
}

const admin = useNamespace('wc-admin');
const session = useSessionStore();

/** Where a task is done: its own link, or the task inside WooCommerce's app. */
const taskUrl = (task: Task) => task.actionUrl || `${session.urls.admin}admin.php?page=wc-admin&task=${encodeURIComponent(task.id)}`;
const lists = useQuery<TaskList[]>({ key: ['woo', 'setup-tasks'], query: () => admin.request('GET', 'onboarding/tasks') });

const setup = computed(() => (lists.data.value ?? []).find((list) => list.id === 'setup') ?? null);
const done = computed(() => setup.value?.tasks.filter((task) => task.isComplete).length ?? 0);
const total = computed(() => setup.value?.tasks.length ?? 0);
const open = computed(() => (setup.value?.tasks ?? []).filter((task) => !task.isComplete));
</script>

<template>
	<CardState v-if="lists.isPending.value" state="loading" :rows="3" />
	<CardState v-else-if="lists.error.value" state="error" />
	<CardState v-else-if="!setup || setup.isHidden || !open.length" state="empty" icon="check-circle" :message="__('The store is set up.')" />
	<div v-else class="fd:flex fd:flex-col fd:gap-4">
		<Progress :value="total ? Math.round((done / total) * 100) : 0" :label="sprintf(__('%1$d of %2$d tasks done'), done, total)" />
		<ul class="fd:flex fd:flex-col fd:gap-1" :aria-label="__('Tasks left')">
			<li v-for="task in open" :key="task.id">
				<a :href="taskUrl(task)" class="fd:flex fd:min-h-11 fd:items-center fd:gap-2 fd:rounded-lg fd:px-2 fd:text-theme-sm fd:text-ui-text fd:hover:bg-ui-surface-muted fd:hover:text-ui-primary">
					<Icon icon="chevron-right" :size="16" />
					{{ htmlToText(task.title) }}
				</a>
			</li>
		</ul>
	</div>
</template>
