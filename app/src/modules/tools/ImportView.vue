<script setup lang="ts">
import { ref } from 'vue';
import { __, sprintf } from '@/core/i18n';
import { usePluginActions } from '@/modules/plugins/api';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import { toolsScreen, type Importer } from './screen';

/**
 * Tools → Import: the systems WordPress can bring content from. An importer is a plugin: the ones on
 * the site are run on their own screen, the popular ones are installed and activated from here.
 */

const screen = toolsScreen();
const importers = screen.importers ?? [];
const { installFromRepo, activate } = usePluginActions();

/** The importer a request is running for. */
const busy = ref('');

/** Install when the plugin is not on the site, then activate; the list is printed, so the page loads again. */
async function enable(importer: Importer): Promise<void> {
	busy.value = importer.id;

	try {
		if (!importer.installed) {
			await installFromRepo.mutateAsync(importer.plugin);
		}

		await activate.mutateAsync(importer.plugin);
		window.location.reload();
	} catch {
		// The action already said what went wrong.
		busy.value = '';
	}
}
</script>

<template>
	<Card v-if="!importers.length">
		<EmptyState icon="arrow-down" :title="__('No importers are available')" :description="__('An importer is a plugin; none is installed and the list of popular ones could not be read.')" />
	</Card>

	<Card v-else flush :title="__('Import from another system')" :description="__('Posts and comments in another system can be brought into this site. Choose where they are.')">
		<ul class="fd:flex fd:flex-col fd:divide-y fd:divide-ui-border" data-testid="importers">
			<li v-for="importer in importers" :key="importer.id" :data-importer="importer.id" class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-x-4 fd:gap-y-3 fd:p-4 fd:md:px-5">
				<div class="fd:min-w-0 fd:flex-1 fd:basis-64">
					<p class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:text-theme-sm fd:font-medium fd:text-ui-text">
						{{ importer.name }}
						<Badge v-if="importer.run_url" tone="success">{{ __('Ready') }}</Badge>
					</p>
					<p class="fd:text-theme-xs fd:text-ui-muted">{{ importer.description }}</p>
				</div>
				<Button v-if="importer.run_url" size="sm" variant="outline" icon="arrow-up-right" class="fd:max-sm:min-h-11" :href="importer.run_url">{{ __('Run importer') }}</Button>
				<Button v-else-if="importer.plugin" size="sm" variant="outline" icon="plus" class="fd:max-sm:min-h-11" :loading="busy === importer.id" :aria-label="sprintf(importer.installed ? __('Activate the %s importer') : __('Install the %s importer'), importer.name)" @click="enable(importer)">
					{{ importer.installed ? __('Activate') : __('Install') }}
				</Button>
			</li>
		</ul>
	</Card>
</template>
