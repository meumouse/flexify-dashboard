<script setup lang="ts">
import { computed } from 'vue';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Icon from '@/ui/icons/Icon.vue';
import Link from '@/ui/Link.vue';
import Switch from '@/ui/Switch.vue';
import { useInstallExtension, usePluginActions } from './api';
import { initialsOf, MEUMOUSE_STORE_URL, siteHost, type Extension } from './plugins';

/**
 * One MeuMouse.com extension from the MDS catalog, as a card like the installed ones. What its foot
 * offers depends on where it stands on this site: installed (switch it on or off), free with a
 * package (install it here), or licensed (get it on MeuMouse.com, where the licence is bought).
 */

const props = defineProps<{ extension: Extension }>();

const install = useInstallExtension();
const { activate, deactivate } = usePluginActions();

const page = computed(() => props.extension.purchase_url || props.extension.homepage || MEUMOUSE_STORE_URL);
const switching = computed(() => activate.isLoading.value || deactivate.isLoading.value);

function setActive(active: boolean): void {
	(active ? activate : deactivate).mutate(props.extension.file);
}
</script>

<template>
	<li class="fd:flex fd:min-w-0 fd:flex-col fd:rounded-2xl fd:border fd:border-ui-border fd:bg-ui-surface" :data-fd-extension="extension.slug">
		<div class="fd:flex fd:flex-1 fd:flex-col fd:gap-3 fd:p-5">
			<div class="fd:flex fd:items-start fd:justify-between fd:gap-3">
				<img v-if="extension.logo_url" :src="extension.logo_url" alt="" class="fd:size-12 fd:shrink-0 fd:rounded-xl fd:object-cover" width="48" height="48" loading="lazy" />
				<span v-else class="fd:flex fd:size-12 fd:shrink-0 fd:items-center fd:justify-center fd:rounded-xl fd:bg-ui-primary/10 fd:text-theme-sm fd:font-semibold fd:text-ui-primary-hover" aria-hidden="true">
					{{ initialsOf(extension.name) }}
				</span>
				<Link :href="page" target="_blank" muted class="fd:inline-flex fd:min-w-0 fd:items-center fd:gap-1 fd:text-theme-xs">
					<span class="fd:truncate">{{ siteHost(page) }}</span>
					<Icon icon="arrow-up-right" :size="14" />
				</Link>
			</div>

			<div class="fd:min-w-0">
				<h3 class="fd:text-theme-sm fd:font-semibold fd:text-ui-text">{{ extension.name }}</h3>
				<p class="fd:mt-1 fd:flex fd:flex-wrap fd:items-center fd:gap-2">
					<Badge v-if="extension.category" tone="neutral">{{ extension.category }}</Badge>
					<Badge :tone="extension.distribution === 'free' ? 'success' : 'info'">{{ extension.distribution === 'free' ? __('Free') : __('Licensed') }}</Badge>
					<span v-if="extension.version" class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('Version %s'), extension.version) }}</span>
				</p>
			</div>

			<p v-if="extension.description" class="fd:line-clamp-3 fd:text-theme-sm fd:text-ui-muted">{{ extension.description }}</p>
			<p v-else-if="extension.requires || extension.requires_php" class="fd:text-theme-xs fd:text-ui-muted">
				{{ sprintf(__('Requires WordPress %1$s and PHP %2$s'), extension.requires || '—', extension.requires_php || '—') }}
			</p>
		</div>

		<div class="fd:flex fd:min-h-14 fd:items-center fd:justify-between fd:gap-3 fd:border-t fd:border-ui-border fd:px-5 fd:py-3">
			<template v-if="extension.installed">
				<span class="fd:text-theme-xs fd:text-ui-muted">{{ sprintf(__('Installed, version %s'), extension.installed_version || '—') }}</span>
				<span class="fd:flex fd:items-center fd:gap-2">
					<span class="fd:text-theme-xs fd:text-ui-muted" aria-hidden="true">{{ extension.active ? __('Active') : __('Inactive') }}</span>
					<Switch :model-value="extension.active" :label="sprintf(__('%s is active'), extension.name)" :disabled="switching" @update:model-value="setActive" />
				</span>
			</template>
			<template v-else-if="extension.installable">
				<span class="fd:text-theme-xs fd:text-ui-muted">{{ __('Not installed') }}</span>
				<Button size="sm" icon="plus" class="fd:max-sm:h-11" :loading="install.isLoading.value" :aria-label="sprintf(__('Install %s'), extension.name)" @click="install.mutate(extension.slug)">{{ __('Install') }}</Button>
			</template>
			<template v-else>
				<span class="fd:text-theme-xs fd:text-ui-muted">{{ __('Not installed') }}</span>
				<Button size="sm" variant="outline" icon="arrow-up-right" :href="page" target="_blank" class="fd:max-sm:h-11" :aria-label="sprintf(__('Get it: %s on MeuMouse.com'), extension.name)">{{ __('Get it') }}</Button>
			</template>
		</div>
	</li>
</template>
