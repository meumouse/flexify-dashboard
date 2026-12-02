<script setup lang="ts">
import Color from '@tiptap/extension-color';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import StarterKit from '@tiptap/starter-kit';
import { EditorContent, useEditor } from '@tiptap/vue-3';
import ImageResize from 'tiptap-extension-resize-image';
import { onBeforeUnmount, ref, watch } from 'vue';
import { useMediaPicker } from '@/composables/useMediaPicker';
import { __ } from '@/core/i18n';
import { BackgroundColor } from '@/shared/rich-text/tiptapColorExtensions.js';
import Button from './Button.vue';
import Dropdown from './Dropdown.vue';
import FormField from './FormField.vue';
import Input from './Input.vue';
import Modal from './Modal.vue';
import Popover from './Popover.vue';
import Tooltip from './Tooltip.vue';
import Icon from './icons/Icon.vue';
import { useFieldContext } from './form';

/**
 * Formatted text — product descriptions, announcements. Tiptap with the extensions the 2.0.0 editor
 * used, so content written before keeps the same HTML.
 *
 * Inside a FormField the writing area takes the field's label; alone, pass `ariaLabel`. Images come
 * from the media picker (`useMediaPicker`), never from a URL typed by hand.
 */
const model = defineModel<string>({ default: '' });

const props = withDefaults(defineProps<{ placeholder?: string; minHeight?: string; ariaLabel?: string }>(), { placeholder: '', minHeight: '12rem', ariaLabel: undefined });

const field = useFieldContext();
const pickMedia = useMediaPicker();

const TEXT_COLORS = ['#1d2939', '#475467', '#008aff', '#12b76a', '#f79009', '#f04438', '#7a5af8'];
const HIGHLIGHTS = ['#fef0c7', '#d1fadf', '#d1e9ff', '#fee4e2', '#eaecf0'];

const editor = useEditor({
	extensions: [
		StarterKit.configure({ link: false }),
		ImageResize,
		TextStyle,
		Color,
		BackgroundColor,
		Link,
		Image.configure({ HTMLAttributes: { class: 'editor-image' } }),
		TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right', 'justify'] }),
		Placeholder.configure({ placeholder: props.placeholder || __('Write something…') }),
	],
	content: model.value,
	editorProps: {
		attributes: {
			role: 'textbox',
			'aria-multiline': 'true',
			// A contenteditable area is not labelable by <label for>: it points at the label instead.
			...(field ? { 'aria-labelledby': `${field.id}-label` } : { 'aria-label': props.ariaLabel ?? __('Text') }),
			class: 'fd-richtext-area px-4 py-3 text-theme-sm text-ui-text outline-none',
		},
	},
	onUpdate: ({ editor: instance }) => (model.value = instance.getHTML()),
});

// A value changed from outside (a reset, another product loaded) replaces the content without an echo.
watch(model, (value) => {
	if (editor.value && !editor.value.isDestroyed && value !== editor.value.getHTML()) {
		editor.value.commands.setContent(value, { emitUpdate: false });
	}
});

onBeforeUnmount(() => editor.value?.destroy());

const chain = () => editor.value!.chain().focus();

const headings = [
	{ id: 'paragraph', label: __('Paragraph') },
	...[1, 2, 3, 4, 5, 6].map((level) => ({ id: `h${level}`, label: `${__('Heading')} ${level}` })),
];

function setBlock(id: string): void {
	if (id === 'paragraph') {
		chain().setParagraph().run();
	} else {
		chain()
			.toggleHeading({ level: Number(id.slice(1)) as 1 | 2 | 3 | 4 | 5 | 6 })
			.run();
	}
}

async function addImage(): Promise<void> {
	const [image] = await pickMedia({ title: __('Select image'), button: __('Use image') });

	if (image) {
		chain().setImage({ src: image.url, alt: image.alt }).run();
	}
}

const linkOpen = ref(false);
const linkUrl = ref('');

function openLink(): void {
	linkUrl.value = editor.value?.getAttributes('link').href ?? '';
	linkOpen.value = true;
}

function applyLink(): void {
	const href = linkUrl.value.trim();

	if (href) {
		chain().setLink({ href }).run();
	} else {
		chain().unsetLink().run();
	}

	linkOpen.value = false;
}

type Tool = { icon: string; label: string; active?: () => boolean; disabled?: () => boolean; run: () => void };

const groups: Tool[][] = [
	[
		{ icon: 'bold', label: __('Bold'), active: () => editor.value!.isActive('bold'), run: () => chain().toggleBold().run() },
		{ icon: 'italic', label: __('Italic'), active: () => editor.value!.isActive('italic'), run: () => chain().toggleItalic().run() },
		{ icon: 'strikethrough', label: __('Strikethrough'), active: () => editor.value!.isActive('strike'), run: () => chain().toggleStrike().run() },
		{ icon: 'code', label: __('Inline code'), active: () => editor.value!.isActive('code'), run: () => chain().toggleCode().run() },
	],
	[
		{ icon: 'list-ul', label: __('Bullet list'), active: () => editor.value!.isActive('bulletList'), run: () => chain().toggleBulletList().run() },
		{ icon: 'list-ol', label: __('Numbered list'), active: () => editor.value!.isActive('orderedList'), run: () => chain().toggleOrderedList().run() },
		{ icon: 'blockquote', label: __('Quote'), active: () => editor.value!.isActive('blockquote'), run: () => chain().toggleBlockquote().run() },
	],
	[
		{ icon: 'align-left', label: __('Align left'), active: () => editor.value!.isActive({ textAlign: 'left' }), run: () => chain().setTextAlign('left').run() },
		{ icon: 'align-center', label: __('Align center'), active: () => editor.value!.isActive({ textAlign: 'center' }), run: () => chain().setTextAlign('center').run() },
		{ icon: 'align-right', label: __('Align right'), active: () => editor.value!.isActive({ textAlign: 'right' }), run: () => chain().setTextAlign('right').run() },
		{ icon: 'align-justify', label: __('Justify'), active: () => editor.value!.isActive({ textAlign: 'justify' }), run: () => chain().setTextAlign('justify').run() },
	],
	[
		{ icon: 'link', label: __('Link'), active: () => editor.value!.isActive('link'), run: openLink },
		{ icon: 'image', label: __('Insert image'), run: addImage },
	],
	[
		{ icon: 'undo', label: __('Undo'), disabled: () => !editor.value!.can().undo(), run: () => chain().undo().run() },
		{ icon: 'redo', label: __('Redo'), disabled: () => !editor.value!.can().redo(), run: () => chain().redo().run() },
	],
];

const toolClass = (active: boolean) =>
	[
		'flex size-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-2 focus-visible:outline-ui-primary disabled:opacity-40 dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-gray-200',
		active ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400' : '',
	].join(' ');
</script>

<template>
	<div v-if="editor" class="overflow-hidden rounded-xl border border-gray-300 focus-within:border-brand-300 dark:border-gray-700" data-fd-component="rich-text" :style="{ '--fd-richtext-min': minHeight }">
		<div class="flex flex-wrap items-center gap-0.5 border-b border-gray-200 bg-gray-50 p-1.5 dark:border-gray-800 dark:bg-white/[0.02]" role="toolbar" :aria-label="__('Formatting')">
			<Dropdown :items="headings" :label="__('Text style')" icon="heading" align="left" @select="setBlock" />
			<template v-for="(group, index) in groups" :key="index">
				<span class="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-700" aria-hidden="true" />
				<Tooltip v-for="tool in group" :key="tool.icon" :text="tool.label" :describe="false">
					<button type="button" :class="toolClass(tool.active?.() ?? false)" :aria-label="tool.label" :aria-pressed="tool.active ? tool.active() : undefined" :disabled="tool.disabled?.()" @click="tool.run">
						<Icon :icon="tool.icon" :size="18" />
					</button>
				</Tooltip>
			</template>
			<span class="mx-1 h-5 w-px bg-gray-200 dark:bg-gray-700" aria-hidden="true" />
			<Popover :label="__('Text colour')" align="start">
				<template #trigger="{ toggle, attrs }">
					<button type="button" :class="toolClass(false)" v-bind="attrs" :aria-label="__('Text colour')" @click="toggle"><Icon icon="font-color" :size="18" /></button>
				</template>
				<template #default="{ close }">
					<div class="flex max-w-44 flex-wrap gap-1.5 p-2">
						<button v-for="color in TEXT_COLORS" :key="color" type="button" class="size-6 rounded-full border border-gray-200 dark:border-gray-700" :style="{ backgroundColor: color }" :aria-label="color" @click="chain().setColor(color).run(), close()" />
						<button type="button" class="h-6 rounded-full border border-gray-200 px-2 text-theme-xs text-gray-500 dark:border-gray-700" @click="chain().unsetColor().run(), close()">{{ __('Default') }}</button>
					</div>
				</template>
			</Popover>
			<Popover :label="__('Highlight')" align="start">
				<template #trigger="{ toggle, attrs }">
					<button type="button" :class="toolClass(false)" v-bind="attrs" :aria-label="__('Highlight')" @click="toggle"><Icon icon="highlight" :size="18" /></button>
				</template>
				<template #default="{ close }">
					<div class="flex max-w-44 flex-wrap gap-1.5 p-2">
						<button v-for="color in HIGHLIGHTS" :key="color" type="button" class="size-6 rounded-full border border-gray-200 dark:border-gray-700" :style="{ backgroundColor: color }" :aria-label="color" @click="chain().setMark('backgroundColor', { color }).run(), close()" />
						<button type="button" class="h-6 rounded-full border border-gray-200 px-2 text-theme-xs text-gray-500 dark:border-gray-700" @click="chain().unsetMark('backgroundColor').run(), close()">{{ __('None') }}</button>
					</div>
				</template>
			</Popover>
		</div>

		<EditorContent :editor="editor" class="fd-richtext" />

		<Modal v-model:open="linkOpen" :title="__('Link')" size="sm">
			<FormField :label="__('Address')">
				<Input v-model="linkUrl" type="url" placeholder="https://" autofocus />
			</FormField>
			<template #footer>
				<Button variant="outline" @click="linkOpen = false">{{ __('Cancel') }}</Button>
				<Button @click="applyLink">{{ __('Apply') }}</Button>
			</template>
		</Modal>
	</div>
</template>

