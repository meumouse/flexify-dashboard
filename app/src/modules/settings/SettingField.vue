<script setup lang="ts">
import { computed } from 'vue';
import { bootData } from '@/core/boot';
import { __ } from '@/core/i18n';
import Checkbox from '@/ui/Checkbox.vue';
import FormField from '@/ui/FormField.vue';
import Input from '@/ui/Input.vue';
import Select from '@/ui/Select.vue';
import Switch from '@/ui/Switch.vue';
import Textarea from '@/ui/Textarea.vue';
import { useInstalledPlugins } from './api';
import { CUSTOM_RENDERS } from './custom';
import ImageField from './fields/ImageField.vue';
import UserPicker from '@/modules/users/UserPicker.vue';
import type { SettingDefinition, Settings } from './schema';

/**
 * One setting, drawn according to what the schema says it is. A setting the schema calls `custom`
 * is a small screen of its own, looked up by name in `custom/`.
 *
 * The row around it shows the name and the description; the control takes the name as its
 * accessible name.
 */
const props = defineProps<{
	setting: SettingDefinition;
	/** The whole draft: conditions and custom settings read other keys. */
	settings: Settings;
}>();

const emit = defineEmits<{ change: [patch: Settings] }>();

type InputType = 'text' | 'password' | 'number' | 'url' | 'email';

const options = computed(() => (props.setting.componentProps ?? {}) as { placeholder?: string; options?: { value: string; label: string }[]; min?: number; max?: number; type?: string });
const value = computed(() => props.settings[props.setting.id]);
const text = computed(() => (value.value === null || value.value === undefined ? '' : String(value.value)));
const list = computed(() => (Array.isArray(value.value) ? value.value.map(String) : []));
const custom = computed(() => (props.setting.customRender ? CUSTOM_RENDERS[props.setting.customRender] : undefined));
const inputType = computed<InputType>(() => (['password', 'number', 'url', 'email'].includes(options.value.type ?? '') ? (options.value.type as InputType) : 'text'));

// The schema gives most selects their options through `getOptions`; reading only `componentProps`
// left the submenu, global theme and analytics provider selects empty.
const selectOptions = computed(() => options.value.options ?? props.setting.getOptions?.() ?? []);

const set = (next: unknown) => emit('change', { [props.setting.id]: next });

const toggleIn = (item: string, checked: boolean) => set(checked ? [...list.value, item] : list.value.filter((entry) => entry !== item));

// The post types every admin page prints on `#fd-script`.
const postTypes = computed(() => Object.values((bootData().page.postTypes ?? {}) as Record<string, { name: string; labels?: { name?: string } }>));

const plugins = props.setting.type === 'plugin-select' ? useInstalledPlugins() : null;
</script>

<template>
	<template v-if="setting.type === 'custom'">
		<component :is="custom" v-if="custom" :setting="setting" :settings="settings" @change="(patch: Settings) => emit('change', patch)" />
		<p v-else class="fd:text-theme-xs fd:text-ui-muted">{{ __('This setting is not available on this screen.') }}</p>
	</template>

	<Switch v-else-if="setting.type === 'toggle'" :model-value="value === true" :label="setting.label" @update:model-value="set" />

	<Select v-else-if="setting.type === 'select'" :model-value="text" :options="selectOptions" :aria-label="setting.label" class="fd:w-full fd:sm:max-w-xs" @update:model-value="set" />

	<Input
		v-else-if="setting.type === 'number'"
		:model-value="text"
		type="number"
		:min="options.min"
		:max="options.max"
		:aria-label="setting.label"
		class="fd:w-full fd:sm:max-w-40"
		@update:model-value="(next) => set(Number(next))"
	/>

	<Input
		v-else-if="setting.type === 'password'"
		:model-value="text"
		type="password"
		:placeholder="options.placeholder"
		:aria-label="setting.label"
		autocomplete="new-password"
		class="fd:w-full fd:sm:max-w-md"
		@update:model-value="(next) => set(String(next))"
	/>

	<Textarea v-else-if="setting.type === 'text'" :model-value="text" :rows="4" :placeholder="options.placeholder" :aria-label="setting.label" @update:model-value="set" />

	<ImageField v-else-if="setting.type === 'image-select'" :model-value="text" :label="setting.label" :placeholder="options.placeholder" @update:model-value="set" />

	<UserPicker
		v-else-if="setting.type === 'user-role-select'"
		:model-value="Array.isArray(value) ? value.map(Number) : []"
		:label="setting.label"
		:placeholder="options.placeholder ?? __('Anyone')"
		class="fd:w-full fd:sm:max-w-md"
		@update:model-value="set"
	/>

	<FormField v-else-if="setting.type === 'post-type-select'" :label="setting.label" group class="fd:[&>legend]:sr-only">
		<div class="fd:flex fd:flex-wrap fd:gap-x-4 fd:gap-y-2">
			<Checkbox
				v-for="type in postTypes"
				:key="type.name"
				:model-value="list.includes(type.name)"
				:label="type.labels?.name ?? type.name"
				@update:model-value="(checked: boolean) => toggleIn(type.name, checked)"
			/>
		</div>
	</FormField>

	<FormField v-else-if="setting.type === 'plugin-select'" :label="setting.label" group class="fd:[&>legend]:sr-only">
		<div class="fd:flex fd:max-h-48 fd:flex-col fd:gap-2 fd:relative fd:overflow-y-auto fd:rounded-xl fd:border fd:border-ui-border fd:p-3">
			<Checkbox
				v-for="plugin in plugins?.data.value ?? []"
				:key="plugin.slug"
				:model-value="list.includes(plugin.slug)"
				:label="plugin.Name"
				@update:model-value="(checked: boolean) => toggleIn(plugin.slug, checked)"
			/>
		</div>
	</FormField>

	<Input
		v-else
		:model-value="text"
		:type="inputType"
		:placeholder="options.placeholder"
		:aria-label="setting.label"
		:autocomplete="inputType === 'password' ? 'new-password' : undefined"
		class="fd:w-full fd:sm:max-w-md"
		@update:model-value="(next) => set(String(next))"
	/>
</template>
