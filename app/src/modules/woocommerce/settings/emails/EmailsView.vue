<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import SchemaView from '../SchemaView.vue';
import { useStoreSettings } from '../store';
import { useEmailsBoot } from './emails';

/**
 * The store's e-mails: each notification with who gets it and whether it goes out, then the sender
 * and template options from WooCommerce's schema.
 */

const settings = useStoreSettings();
const router = useRouter();
const boot = useEmailsBoot();

const groups = computed(() => [
	{ id: 'store', title: __('Sent to the store'), items: boot.value.emails.filter((email) => !email.customer) },
	{ id: 'customer', title: __('Sent to customers'), items: boot.value.emails.filter((email) => email.customer) },
]);

// WooCommerce links to an e-mail with `section=wc_email_…`; open it here as it would.
onMounted(() => {
	if (settings.boot.email) {
		void router.replace(`/email/${settings.boot.email}`);
	}
});
</script>

<template>
	<div class="fd:flex fd:flex-col fd:gap-6">
		<Card v-for="group in groups" :key="group.id" :title="group.title">
			<ul class="fd:divide-y fd:divide-ui-border" :aria-label="group.title">
				<li v-for="email in group.items" :key="email.id" class="fd:flex fd:flex-wrap fd:items-center fd:gap-3 fd:py-3">
					<div class="fd:min-w-0 fd:flex-1">
						<p class="fd:flex fd:flex-wrap fd:items-center fd:gap-2 fd:font-medium fd:text-ui-text">
							<span>{{ htmlToText(email.title) }}</span>
							<Badge v-if="email.manual" tone="neutral">{{ __('Manual') }}</Badge>
							<Badge v-else :tone="email.enabled ? 'success' : 'neutral'">{{ email.enabled ? __('On') : __('Off') }}</Badge>
						</p>
						<p class="fd:line-clamp-2 fd:text-theme-xs fd:text-ui-muted">{{ email.customer ? htmlToText(email.description) : email.recipient }}</p>
					</div>
					<Button size="sm" variant="outline" :to="`/email/${email.id}`" :aria-label="sprintf(__('Manage %s'), htmlToText(email.title))">{{ __('Manage') }}</Button>
				</li>
			</ul>
		</Card>

		<SchemaView />
	</div>
</template>
