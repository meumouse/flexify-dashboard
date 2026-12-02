<script setup lang="ts">
import { useQuery } from '@pinia/colada';
import { reactive } from 'vue';
import { useConfirm } from '@/composables/useConfirm';
import { useToasts } from '@/composables/useToasts';
import { errorMessage } from '@/core/errors';
import { htmlToText } from '@/core/html';
import { __ } from '@/core/i18n';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import Notice from '@/ui/Notice.vue';
import Skeleton from '@/ui/Skeleton.vue';
import { useWooApi } from '../api';

/** WooCommerce's maintenance tools (clear transients, regenerate tables…), each run after a confirmation. */

interface Tool {
	id: string;
	name: string;
	action: string;
	description: string;
}

const { wc } = useWooApi();
const confirm = useConfirm();
const toasts = useToasts();
const tools = useQuery<Tool[]>({ key: ['woo', 'status-tools'], query: () => wc.request('GET', 'system_status/tools') });
const running = reactive<Record<string, boolean>>({});

async function run(tool: Tool): Promise<void> {
	const confirmed = await confirm({ title: htmlToText(tool.name), message: htmlToText(tool.description), confirmLabel: htmlToText(tool.action) });

	if (!confirmed) {
		return;
	}

	running[tool.id] = true;

	try {
		const result = await wc.request<{ success: boolean; message: string }>('PUT', `system_status/tools/${tool.id}`, { confirm: true });

		if (result.success) {
			toasts.success(htmlToText(result.message) || __('Done'));
		} else {
			toasts.error(htmlToText(result.message) || __('The tool could not run.'));
		}
	} catch (error) {
		toasts.error(errorMessage(error));
	} finally {
		running[tool.id] = false;
	}
}
</script>

<template>
	<Notice v-if="tools.error.value" tone="error">{{ errorMessage(tools.error.value) }}</Notice>
	<Skeleton v-else-if="tools.isPending.value" height="24rem" rounded="card" />
	<Card v-else>
		<ul class="divide-y divide-ui-border" :aria-label="__('Tools')">
			<li v-for="tool in tools.data.value" :key="tool.id" class="flex flex-wrap items-center gap-3 py-3">
				<div class="min-w-0 flex-1">
					<p class="font-medium text-ui-text">{{ htmlToText(tool.name) }}</p>
					<p class="text-theme-xs text-ui-muted">{{ htmlToText(tool.description) }}</p>
				</div>
				<Button size="sm" variant="outline" :loading="running[tool.id]" @click="run(tool)">{{ htmlToText(tool.action) }}</Button>
			</li>
		</ul>
	</Card>
</template>
