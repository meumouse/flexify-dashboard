<script setup lang="ts">
import { __ } from '@/core/i18n';
import Drawer from '@/ui/Drawer.vue';
import NotificationsList from './NotificationsList.vue';
import type { WpNotice } from './useNotices';

/**
 * Where the notifications open: a panel that slides in from the right, at every width. The `Drawer`
 * closes on Escape, on a click outside and on its X, and returns focus to the bell.
 */
const open = defineModel<boolean>('open', { default: false });

defineProps<{ wpNotices: WpNotice[] }>();
const emit = defineEmits<{ dismissWpNotice: [id: string] }>();
</script>

<template>
	<Drawer v-model:open="open" :title="__('Notifications')" side="right" width="min(28rem, 92vw)">
		<NotificationsList class="fd:p-4" :wp-notices="wpNotices" @dismiss-wp-notice="emit('dismissWpNotice', $event)" />
	</Drawer>
</template>
