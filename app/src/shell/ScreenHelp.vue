<script setup lang="ts">
import { ref } from 'vue';
import { safeHtml } from '@/core/html';
import { __ } from '@/core/i18n';
import type { ScreenInfo } from '@/shared/wp/screen';
import Drawer from '@/ui/Drawer.vue';
import Tabs from '@/ui/Tabs.vue';

/**
 * The contextual help of the screen that was replaced: the tabs WordPress and plugins registered
 * with `WP_Screen::add_help_tab()`, which the native screen showed behind "Help" and a replaced
 * screen would otherwise lose.
 */
const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{ help: ScreenInfo['help'] }>();

const current = ref(props.help.tabs[0]?.id ?? '');
const prose = 'fd:text-theme-sm fd:text-ui-text fd:[&_a]:text-ui-primary fd:[&_a]:underline fd:[&_li]:ms-5 fd:[&_li]:list-disc fd:[&_p]:mb-3';
</script>

<template>
	<Drawer v-model:open="open" :title="__('Help for this screen')" side="right" width="min(28rem, 92vw)">
		<div class="fd:flex fd:flex-col fd:gap-4 fd:p-4" data-testid="screen-help">
			<Tabs v-if="help.tabs.length > 1" v-model="current" :tabs="help.tabs.map((tab) => ({ value: tab.id, label: tab.title }))" :label="__('Help topics')" />
			<template v-for="tab in help.tabs" :key="tab.id">
				<!-- eslint-disable-next-line vue/no-v-html -- cleaned by safeHtml -->
				<div v-if="tab.id === current" :class="prose" v-html="safeHtml(tab.content)" />
			</template>
			<!-- eslint-disable-next-line vue/no-v-html -- cleaned by safeHtml -->
			<div v-if="help.sidebar" :class="['fd:border-t fd:border-ui-border fd:pt-4', prose]" v-html="safeHtml(help.sidebar)" />
		</div>
	</Drawer>
</template>
