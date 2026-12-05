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
 *
 * The writing area grows with the text and is resizable by its corner, vertically; `minHeight` is
 * the least it can be.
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
			class: 'fd-richtext-area fd:px-4 fd:py-3 fd:text-theme-sm fd:text-ui-text fd:outline-none',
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
		'fd:flex fd:size-8 fd:items-center fd:justify-center fd:rounded-lg fd:text-gray-500 fd:transition-colors fd:hover:bg-gray-100 fd:hover:text-gray-700 fd:focus-visible:outline-2 fd:focus-visible:outline-ui-primary fd:disabled:opacity-40 fd:dark:text-gray-400 fd:dark:hover:bg-white/[0.06] fd:dark:hover:text-gray-200',
		active ? 'fd:bg-brand-50 fd:text-brand-600 fd:dark:bg-brand-500/15 fd:dark:text-brand-400' : '',
	].join(' ');
</script>

<template>
	<div v-if="editor" class="fd:overflow-hidden fd:rounded-xl fd:border fd:border-gray-300 fd:focus-within:border-brand-300 fd:dark:border-gray-700" data-fd-component="rich-text" :style="{ '--fd-richtext-min': minHeight }">
		<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-0.5 fd:border-b fd:border-gray-200 fd:bg-gray-50 fd:p-1.5 fd:dark:border-gray-800 fd:dark:bg-white/[0.02]" role="toolbar" :aria-label="__('Formatting')">
			<Dropdown :items="headings" :label="__('Text style')" icon="heading" align="left" @select="setBlock" />
			<template v-for="(group, index) in groups" :key="index">
				<span class="fd:mx-1 fd:h-5 fd:w-px fd:bg-gray-200 fd:dark:bg-gray-700" aria-hidden="true" />
				<Tooltip v-for="tool in group" :key="tool.icon" :text="tool.label" :describe="false">
					<button type="button" :class="toolClass(tool.active?.() ?? false)" :aria-label="tool.label" :aria-pressed="tool.active ? tool.active() : undefined" :disabled="tool.disabled?.()" @click="tool.run">
						<Icon :icon="tool.icon" :size="18" />
					</button>
				</Tooltip>
			</template>
			<span class="fd:mx-1 fd:h-5 fd:w-px fd:bg-gray-200 fd:dark:bg-gray-700" aria-hidden="true" />
			<Popover :label="__('Text colour')" align="start">
				<template #trigger="{ toggle, attrs }">
					<button type="button" :class="toolClass(false)" v-bind="attrs" :aria-label="__('Text colour')" @click="toggle"><Icon icon="font-color" :size="18" /></button>
				</template>
				<template #default="{ close }">
					<div class="fd:flex fd:max-w-44 fd:flex-wrap fd:gap-1.5 fd:p-2">
						<button v-for="color in TEXT_COLORS" :key="color" type="button" class="fd:size-6 fd:rounded-full fd:border fd:border-gray-200 fd:dark:border-gray-700" :style="{ backgroundColor: color }" :aria-label="color" @click="chain().setColor(color).run(), close()" />
						<button type="button" class="fd:h-6 fd:rounded-full fd:border fd:border-gray-200 fd:px-2 fd:text-theme-xs fd:text-gray-500 fd:dark:border-gray-700" @click="chain().unsetColor().run(), close()">{{ __('Default') }}</button>
					</div>
				</template>
			</Popover>
			<Popover :label="__('Highlight')" align="start">
				<template #trigger="{ toggle, attrs }">
					<button type="button" :class="toolClass(false)" v-bind="attrs" :aria-label="__('Highlight')" @click="toggle"><Icon icon="highlight" :size="18" /></button>
				</template>
				<template #default="{ close }">
					<div class="fd:flex fd:max-w-44 fd:flex-wrap fd:gap-1.5 fd:p-2">
						<button v-for="color in HIGHLIGHTS" :key="color" type="button" class="fd:size-6 fd:rounded-full fd:border fd:border-gray-200 fd:dark:border-gray-700" :style="{ backgroundColor: color }" :aria-label="color" @click="chain().setMark('backgroundColor', { color }).run(), close()" />
						<button type="button" class="fd:h-6 fd:rounded-full fd:border fd:border-gray-200 fd:px-2 fd:text-theme-xs fd:text-gray-500 fd:dark:border-gray-700" @click="chain().unsetMark('backgroundColor').run(), close()">{{ __('None') }}</button>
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

