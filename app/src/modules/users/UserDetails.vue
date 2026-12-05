<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { bootJson } from '@/core/boot';
import { htmlToText } from '@/core/html';
import { __, sprintf } from '@/core/i18n';
import { SCREEN_SCRIPT_ID, parseScreen } from '@/shared/wp/screen';
import { useSessionStore } from '@/stores/session';
import Avatar from '@/ui/Avatar.vue';
import Badge from '@/ui/Badge.vue';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import EmptyState from '@/ui/EmptyState.vue';
import ExtensionFieldsCard from '@/ui/ExtensionFieldsCard.vue';
import Link from '@/ui/Link.vue';
import Notice from '@/ui/Notice.vue';
import PageHeader from '@/ui/PageHeader.vue';
import ProfileHeader from '@/ui/ProfileHeader.vue';
import Skeleton from '@/ui/Skeleton.vue';
import Tabs from '@/ui/Tabs.vue';
import DeleteUsersModal from './DeleteUsersModal.vue';
import ProfileCompletion from './ProfileCompletion.vue';
import UserAddressCard from './UserAddressCard.vue';
import UserActivityPanel from './UserActivityPanel.vue';
import UserAppPasswords from './UserAppPasswords.vue';
import UserCommercePanel from './UserCommercePanel.vue';
import UserCustomFields from './UserCustomFields.vue';
import UserProfileForm from './UserProfileForm.vue';
import UserSecurity from './UserSecurity.vue';
import { useAcfForm } from '@/modules/acf/api';
import { drawnGroups } from '@/modules/acf/values';
import { useUserAddresses } from './addressesApi';
import { useRoles, useUser } from './api';
import { useUserFields } from './fieldsApi';
import { usersScreen } from './screen';
import { formatDate } from './users';

// The form of a field group brings a control per field type: loaded only for a user that has one.
const UserAcfGroup = defineAsyncComponent(() => import('./UserAcfGroup.vue'));

/**
 * One user's page: their profile, what they have been doing, and what they bought — each a tab,
 * the store one only when WooCommerce is active. On a phone it sits on top of the list, and the
 * back arrow of the top bar (or the back gesture) returns to the list as it was.
 */

const route = useRoute();
const router = useRouter();
const session = useSessionStore();
const id = computed(() => Number(route.params.id) || null);
const user = useUser(id);
const roles = useRoles();
// The fields the site adds to a profile, and how complete this one is.
const fields = useUserFields(id);
// The addresses are the store's: asked only where there is one, by who may manage it.
const hasStore = computed(() => session.isPluginActive('woocommerce/woocommerce.php') && session.can('manage_woocommerce'));
const addresses = useUserAddresses(id, hasStore);
// The field groups Advanced Custom Fields locates at this user; never asked without the plugin.
const acf = useAcfForm(() => (id.value ? { object: 'user', id: id.value } : null));
/** Fields of ACF the panel does not draw: they are still edited on the classic screen. */
const undrawn = computed(() => (acf.data.value?.undrawn ?? []).map((field) => field.label).join(', '));
const tab = ref('details');
const deleteOpen = ref(false);

const screen = usersScreen();
const classicUrl = parseScreen(bootJson<unknown>(SCREEN_SCRIPT_ID, null)).classicUrl;

/** Their own page: no one deletes or re-roles themself from it. */
const isSelf = computed(() => id.value === (screen.me || session.user.id));
/** What someone else did and bought is for who manages users, not for the user looking at themself. */
const canManage = computed(() => session.can('list_users'));

/** Which fields a profile has is decided on a screen of the users list, which `profile.php` does not have. */
const canManageFields = computed(() => !screen.profile && session.can('manage_options'));

const tabs = computed(() => [
	{ value: 'details', label: __('Details') },
	...(canManage.value ? [{ value: 'activity', label: __('Activity') }] : []),
	...(canManage.value && session.isPluginActive('woocommerce/woocommerce.php') ? [{ value: 'commerce', label: __('Commerce') }] : []),
]);

const name = computed(() => htmlToText(user.data.value?.name ?? ''));
const roleName = (slug: string) => roles.data.value?.find((role) => role.slug === slug)?.name ?? slug;
const meta = computed(() => {
	const data = user.data.value;

	if (!data) {
		return '';
	}

	return [`@${data.slug}`, data.registered_date ? sprintf(__('Member since %s'), formatDate(data.registered_date, 'long')) : ''].filter(Boolean).join(' · ');
});

watch(name, (value) => {
	if (value) {
		document.title = `${value} ‹ ${__('Users')}`;
	}
});

/** Back to the list the user came from, or to the first page when the profile was opened directly. */
function back(): void {
	if (window.history.state?.back) {
		router.back();
	} else {
		router.push('/');
	}
}
</script>

<template>
	<PageHeader :title="screen.profile ? __('Your profile') : __('User profile')" :back="!screen.profile" @back="back">
		<template v-if="user.data.value" #actions>
			<Button variant="outline" icon="eye" :href="user.data.value.link" target="_blank" class="fd:max-sm:h-11">{{ __('View profile') }}</Button>
		</template>
	</PageHeader>

	<div v-if="user.data.value" class="fd:mt-6 fd:flex fd:flex-col fd:gap-6">
		<ProfileHeader :name="name" :email="user.data.value.email" :meta="meta">
			<template #avatar>
				<Avatar :src="user.data.value.avatar_urls?.['96']" :name="name" :size="72" />
			</template>
			<template #aside>
				<!-- The ring arrives with its own request: its height is kept, so the tabs below do not jump. -->
				<div class="fd:flex fd:min-h-18 fd:flex-col fd:items-center fd:justify-center fd:gap-3 fd:@xl:items-end">
					<span v-if="user.data.value.roles.length" class="fd:flex fd:flex-wrap fd:justify-center fd:gap-2">
						<Badge v-for="role in user.data.value.roles" :key="role" tone="info">{{ roleName(role) }}</Badge>
					</span>
					<ProfileCompletion v-if="fields.data.value" :completion="fields.data.value.completion" :self="screen.profile" />
				</div>
			</template>
		</ProfileHeader>

		<Tabs v-model="tab" :tabs="tabs" :label="__('User sections')">
			<template #default="{ active }">
				<div v-if="active === 'details'" class="fd:flex fd:flex-col fd:gap-6">
					<Notice v-if="screen.plugin_fields" tone="info" :title="__('Added by plugins')" data-testid="plugin-fields">
						{{ __('Plugins add fields to this profile that are edited on the classic screen.') }}
						<Link :href="classicUrl">{{ __('Open the classic screen') }}</Link>
					</Notice>
					<Notice v-if="undrawn" tone="info" :title="__('Edited on the classic screen')" data-testid="acf-undrawn">
						{{ sprintf(/* translators: %s: list of field names */ __('These custom fields are not drawn here yet: %s.'), undrawn) }}
						<Link :href="classicUrl">{{ __('Open the classic screen') }}</Link>
					</Notice>
					<UserProfileForm :user="user.data.value" :self="isSelf" />
					<UserCustomFields v-if="fields.data.value && (fields.data.value.fields.length || canManageFields)" :user-id="user.data.value.id" :fields="fields.data.value.fields" :can-manage="canManageFields" />
					<UserAcfGroup v-for="group in drawnGroups(acf.data.value?.groups)" :key="group.key" :user-id="user.data.value.id" :group="group" :values="acf.data.value?.values ?? {}" :refs="acf.data.value?.refs" />
					<ExtensionFieldsCard :target="{ scope: 'user', id: user.data.value.id }" :classic-url="classicUrl" />
					<ExtensionFieldsCard v-if="hasStore" :target="{ scope: 'customer', id: user.data.value.id }" :title="__('Customer data from extensions')" :classic-url="classicUrl" />
					<div v-if="addresses.data.value?.length" class="fd:grid fd:gap-6 fd:lg:grid-cols-2" data-testid="user-addresses">
						<UserAddressCard v-for="address in addresses.data.value" :key="address.type" :user-id="user.data.value.id" :address="address" />
					</div>
					<div class="fd:grid fd:gap-6 fd:lg:grid-cols-3">
						<UserSecurity :user="user.data.value" :class="isSelf ? 'fd:lg:col-span-3' : 'fd:lg:col-span-2'" />
						<Card v-if="!isSelf" :title="__('Danger zone')" class="fd:border-ui-danger/40">
							<div class="fd:flex fd:flex-wrap fd:items-center fd:justify-between fd:gap-x-4 fd:gap-y-3">
								<div class="fd:min-w-0 fd:flex-1 fd:basis-56">
									<p class="fd:text-theme-sm fd:font-medium fd:text-ui-text">{{ __('Delete this user') }}</p>
									<p class="fd:text-theme-xs fd:text-ui-muted">{{ __('Their account goes. You choose who keeps what they wrote.') }}</p>
								</div>
								<Button variant="outline" size="sm" icon="trash" class="fd:text-ui-danger fd:max-sm:h-11" @click="deleteOpen = true">{{ __('Delete user') }}</Button>
							</div>
						</Card>
					</div>
					<UserAppPasswords v-if="screen.app_passwords" :user="user.data.value" />
				</div>
				<UserActivityPanel v-else-if="active === 'activity'" :user-id="user.data.value.id" />
				<UserCommercePanel v-else-if="active === 'commerce'" :user-id="user.data.value.id" />
			</template>
		</Tabs>

		<DeleteUsersModal v-model:open="deleteOpen" :ids="[user.data.value.id]" @done="router.push('/')" />
	</div>
	<Card v-else-if="user.error.value || !id" class="fd:mt-6">
		<EmptyState icon="user" :title="__('This user could not be loaded.')">
			<Button v-if="!screen.profile" variant="outline" @click="router.push('/')">{{ __('Back to users') }}</Button>
		</EmptyState>
	</Card>

	<div v-else class="fd:mt-6 fd:flex fd:flex-col fd:gap-4" role="status">
		<span class="fd:sr-only">{{ __('Loading') }}</span>
		<Skeleton height="7rem" rounded="card" />
		<Skeleton height="16rem" rounded="card" />
	</div>

</template>
