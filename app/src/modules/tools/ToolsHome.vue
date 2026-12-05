<script setup lang="ts">
import { computed } from 'vue';
import { useFragments } from '@/composables/useFragments';
import { bootJson } from '@/core/boot';
import { __ } from '@/core/i18n';
import { SCREEN_SCRIPT_ID, parseScreen } from '@/shared/wp/screen';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import ExtensionFragment from '@/ui/ExtensionFragment.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import { toolsScreen } from './screen';

/** Tools → Available Tools: where each tool of WordPress is, for who may use it. */

const screen = toolsScreen();
const classicUrl = parseScreen(bootJson<unknown>(SCREEN_SCRIPT_ID, null)).classicUrl;

// What plugins print on `tool_box`, for reading: a tool that is a form is used on the classic screen.
const fragments = useFragments({ region: 'tools' }, { enabled: () => Boolean(screen.plugin_tools) });

const NAMES: Record<string, { title: string; description: string }> = {
	import: { title: __('Import'), description: __('Bring posts and comments from another system, or from another WordPress site.') },
	export: { title: __('Export'), description: __('Download the content of this site as a file another WordPress site can import.') },
	'site-health': { title: __('Site Health'), description: __('What WordPress checked about the site and the server, and what deserves attention.') },
	'export-data': { title: __('Export personal data'), description: __('Answer a request for a copy of the data the site holds about someone.') },
	'erase-data': { title: __('Erase personal data'), description: __('Answer a request to erase the data the site holds about someone.') },
};

const tools = computed(() =>
	[...screen.tabs.filter((tab) => tab.id !== 'tools').map((tab) => ({ id: tab.id, url: tab.url })), ...(screen.links ?? [])].filter((tool) => NAMES[tool.id]).map((tool) => ({ ...tool, ...NAMES[tool.id]! })),
);
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6" data-testid="tools-home">
		<Notice v-if="screen.plugin_tools" tone="info" :title="__('Added by plugins')">
			{{ __('Plugins add tools of their own to the classic screen.') }}
			<Link :href="classicUrl">{{ __('Open the classic screen') }}</Link>
		</Notice>

		<div class="fd:grid fd:gap-6 fd:@2xl:grid-cols-2">
			<Card v-for="tool in tools" :key="tool.id" :title="tool.title" :description="tool.description" :data-tool="tool.id">
				<Button variant="outline" icon="arrow-right" class="fd:max-sm:min-h-11" :href="tool.url">{{ __('Open') }}</Button>
			</Card>
		</div>

		<Card v-if="fragments.slot('tool_box')" :title="__('From plugins')" data-testid="tools-plugins">
			<ExtensionFragment name="tool_box" :html="fragments.slot('tool_box')" />
		</Card>
	</div>
</template>
