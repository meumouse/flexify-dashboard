<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { __ } from '@/core/i18n';
import { drawVignette } from '@/shared/image-editor/canvas.js';
import Button from '@/ui/Button.vue';
import Card from '@/ui/Card.vue';
import FormField from '@/ui/FormField.vue';
import IconButton from '@/ui/IconButton.vue';
import Input from '@/ui/Input.vue';
import Segmented from '@/ui/Segmented.vue';
import Slider from '@/ui/Slider.vue';
import Switch from '@/ui/Switch.vue';
import { createFilterRunner } from './filterRunner';
import { NO_EDITS, cropFromCanvas, filtersOf, fitWithin, hasEdits, keepRatio, needsPixelWork, rectBetween, type Edits, type FilterValues, type Rect } from './imageEdits';

/**
 * Editing an image: turning it, cropping it, resizing it and adjusting how it looks.
 *
 * The pixel work is the plugin's shared routines (`shared/image-editor`), run in a Web Worker by the
 * filter runner: the preview is drawn off screen and replaces the visible one only when it is ready,
 * so a slider being dragged never freezes the page, and a newer change makes the older one moot.
 */
const props = withDefaults(defineProps<{ image: HTMLImageElement; saving?: boolean }>(), { saving: false });

const emit = defineEmits<{ save: [blob: Blob]; cancel: [] }>();

const CANVAS_WIDTH = 900;
const CANVAS_HEIGHT = 600;

const SLIDERS: { key: keyof FilterValues; label: string; min: number; max: number; hint?: string }[] = [
	{ key: 'brightness', label: __('Brightness'), min: -100, max: 100 },
	{ key: 'contrast', label: __('Contrast'), min: -100, max: 100 },
	{ key: 'exposure', label: __('Exposure'), min: -100, max: 100 },
	{ key: 'highlights', label: __('Highlights'), min: -100, max: 100 },
	{ key: 'shadows', label: __('Shadows'), min: -100, max: 100 },
	{ key: 'saturation', label: __('Saturation'), min: -100, max: 100 },
	{ key: 'vibrance', label: __('Vibrance'), min: -100, max: 100 },
	{ key: 'hue', label: __('Hue'), min: -180, max: 180 },
	{ key: 'temperature', label: __('Temperature'), min: -100, max: 100, hint: __('Cool ← → Warm') },
	{ key: 'tint', label: __('Tint'), min: -100, max: 100, hint: __('Green ← → Magenta') },
	{ key: 'sharpness', label: __('Sharpness'), min: -100, max: 100, hint: __('Negative blurs, positive sharpens') },
	{ key: 'blur', label: __('Blur'), min: 0, max: 100 },
	{ key: 'grain', label: __('Grain'), min: 0, max: 100 },
	{ key: 'vignette', label: __('Vignette'), min: 0, max: 100 },
];

const RATIOS: Record<string, number | null> = { free: null, '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '3:2': 3 / 2 };
const ratioOptions = Object.keys(RATIOS).map((value) => ({ value, label: value === 'free' ? __('Free') : value }));

const canvas = ref<HTMLCanvasElement | null>(null);
const source = shallowRef<HTMLImageElement | HTMLCanvasElement>(props.image);
const edits = reactive<Edits>({ ...NO_EDITS });
const cropping = ref(false);
const ratio = ref('free');
const selection = ref<Rect | null>(null);
const comparing = ref(false);
const size = reactive({ width: props.image.naturalWidth, height: props.image.naturalHeight });
const lockRatio = ref(true);
const exporting = ref(false);

const runner = createFilterRunner();

onBeforeUnmount(() => runner.dispose());

const quarterTurn = () => Math.abs(edits.rotation) % 180 === 90;
/** Pixel size of an image or canvas; an image's `width` is its layout size, `naturalWidth` its pixels. */
const pixelSize = (image: HTMLImageElement | HTMLCanvasElement) =>
	image instanceof HTMLImageElement ? { width: image.naturalWidth, height: image.naturalHeight } : { width: image.width, height: image.height };
const sourceSize = () => pixelSize(source.value);

/**
 * Draw the image as it will come out, turned and flipped, fitted in `target`. While cropping it is
 * drawn as it is, so a rectangle on the canvas maps straight onto the image's pixels.
 */
function place(context: CanvasRenderingContext2D, image: HTMLImageElement | HTMLCanvasElement, target: { width: number; height: number }, transform: boolean): void {
	const turned = transform && quarterTurn();
	const pixels = pixelSize(image);
	const bounds = turned ? { width: pixels.height, height: pixels.width } : pixels;
	const placed = fitWithin(bounds, target);
	const width = turned ? placed.height : placed.width;
	const height = turned ? placed.width : placed.height;

	context.save();
	context.translate(target.width / 2, target.height / 2);

	if (transform) {
		context.rotate((edits.rotation * Math.PI) / 180);
		context.scale(edits.flipHorizontal ? -1 : 1, edits.flipVertical ? -1 : 1);
	}

	context.drawImage(image, -width / 2, -height / 2, width, height);
	context.restore();
}

/** Adjust the pixels of a canvas in the worker, then lay the vignette on top. */
async function adjust(target: HTMLCanvasElement, context: CanvasRenderingContext2D): Promise<void> {
	const values = filtersOf(edits);

	if (needsPixelWork(values)) {
		const pixels = context.getImageData(0, 0, target.width, target.height);

		context.putImageData(await runner.apply(pixels, values), 0, 0);
	}

	if (values.vignette > 0) {
		drawVignette(context, target, values.vignette);
	}
}

async function paint(): Promise<void> {
	const element = canvas.value;
	const visible = element?.getContext('2d');

	if (!element || !visible) {
		return;
	}

	const scratch = document.createElement('canvas');

	scratch.width = CANVAS_WIDTH;
	scratch.height = CANVAS_HEIGHT;

	const context = scratch.getContext('2d', { willReadFrequently: true });

	if (!context) {
		return;
	}

	if (comparing.value) {
		place(context, props.image, scratch, false);
	} else {
		place(context, source.value, scratch, !cropping.value);

		if (!cropping.value) {
			await adjust(scratch, context);
		}
	}

	visible.clearRect(0, 0, element.width, element.height);
	visible.drawImage(scratch, 0, 0);

	if (cropping.value && selection.value) {
		const { x, y, width, height } = selection.value;

		visible.save();
		visible.fillStyle = 'rgba(0, 0, 0, 0.5)';
		visible.beginPath();
		visible.rect(0, 0, element.width, element.height);
		visible.rect(x, y, width, height);
		visible.fill('evenodd');
		visible.strokeStyle = '#008aff';
		visible.lineWidth = 2;
		visible.strokeRect(x, y, width, height);
		visible.restore();
	}
}

// One paint at a time; changes made while one runs are folded into a single next paint.
let painting = false;
let again = false;

async function render(): Promise<void> {
	if (painting) {
		again = true;

		return;
	}

	painting = true;

	try {
		do {
			again = false;
			await paint();
		} while (again);
	} catch {
		// A disposed runner rejects what was pending: the editor is gone, nothing to draw.
	} finally {
		painting = false;
	}
}

watch([edits, source, cropping, selection, comparing], () => void render(), { deep: true });
onMounted(() => void render());

// Cropping: a rectangle dragged on the canvas, in canvas pixels.
let dragFrom: { x: number; y: number } | null = null;

function pointAt(event: PointerEvent): { x: number; y: number } {
	const bounds = (event.currentTarget as HTMLCanvasElement).getBoundingClientRect();

	return { x: ((event.clientX - bounds.left) / bounds.width) * CANVAS_WIDTH, y: ((event.clientY - bounds.top) / bounds.height) * CANVAS_HEIGHT };
}

function onPointerDown(event: PointerEvent): void {
	if (cropping.value) {
		(event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
		dragFrom = pointAt(event);
		selection.value = null;
	}
}

function onPointerMove(event: PointerEvent): void {
	if (!cropping.value || !dragFrom) {
		return;
	}

	const rect = rectBetween(dragFrom, pointAt(event));
	const shape = RATIOS[ratio.value];

	selection.value = shape ? { ...rect, height: rect.width / shape } : rect;
}

function stopCropping(): void {
	cropping.value = false;
	selection.value = null;
	dragFrom = null;
}

function applyCrop(): void {
	const rect = selection.value ? cropFromCanvas(selection.value, sourceSize(), { width: CANVAS_WIDTH, height: CANVAS_HEIGHT }) : null;

	if (rect) {
		const cropped = document.createElement('canvas');

		cropped.width = rect.width;
		cropped.height = rect.height;
		cropped.getContext('2d')?.drawImage(source.value, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height);
		source.value = cropped;
		Object.assign(size, { width: rect.width, height: rect.height });
	}

	stopCropping();
}

function rotate(step: -90 | 90): void {
	edits.rotation = (edits.rotation + step) % 360;
}

const width = computed({
	get: () => size.width,
	set: (value: string | number) => {
		size.width = Math.max(1, Number(value) || 1);

		if (lockRatio.value) {
			size.height = keepRatio(size.width, sourceSize(), 'width');
		}
	},
});

const height = computed({
	get: () => size.height,
	set: (value: string | number) => {
		size.height = Math.max(1, Number(value) || 1);

		if (lockRatio.value) {
			size.width = keepRatio(size.height, sourceSize(), 'height');
		}
	},
});

const changed = computed(() => hasEdits(edits) || source.value !== props.image || size.width !== props.image.naturalWidth || size.height !== props.image.naturalHeight);

function reset(): void {
	Object.assign(edits, NO_EDITS);
	source.value = props.image;
	Object.assign(size, { width: props.image.naturalWidth, height: props.image.naturalHeight });
	stopCropping();
}

/** Build the file at the size it is meant to be, not the size it was being looked at. */
async function save(): Promise<void> {
	const output = document.createElement('canvas');
	const turned = quarterTurn();

	output.width = turned ? size.height : size.width;
	output.height = turned ? size.width : size.height;

	const context = output.getContext('2d', { willReadFrequently: true });

	if (!context) {
		return;
	}

	exporting.value = true;

	try {
		context.imageSmoothingEnabled = true;
		context.imageSmoothingQuality = 'high';
		context.save();
		context.translate(output.width / 2, output.height / 2);
		context.rotate((edits.rotation * Math.PI) / 180);
		context.scale(edits.flipHorizontal ? -1 : 1, edits.flipVertical ? -1 : 1);
		context.drawImage(source.value, -size.width / 2, -size.height / 2, size.width, size.height);
		context.restore();

		await adjust(output, context);

		const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, 'image/jpeg', 0.92));

		if (blob) {
			emit('save', blob);
		}
	} finally {
		exporting.value = false;
	}
}
</script>

<template>
	<div class="fd:grid fd:gap-6 fd:lg:grid-cols-[minmax(0,1fr)_20rem]" data-fd-component="image-editor">
		<Card flush class="fd:min-w-0">
			<div class="fd:flex fd:flex-col fd:gap-4 fd:p-4">
				<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-2" role="toolbar" :aria-label="__('Image tools')">
					<IconButton icon="rotate-ccw" :label="__('Rotate left')" variant="outline" :disabled="cropping" @click="rotate(-90)" />
					<IconButton icon="rotate-cw" :label="__('Rotate right')" variant="outline" :disabled="cropping" @click="rotate(90)" />
					<IconButton icon="reflect-horizontal" :label="__('Flip horizontally')" variant="outline" :disabled="cropping" @click="edits.flipHorizontal = !edits.flipHorizontal" />
					<IconButton icon="reflect-vertical" :label="__('Flip vertically')" variant="outline" :disabled="cropping" @click="edits.flipVertical = !edits.flipVertical" />

					<template v-if="cropping">
						<Segmented v-model="ratio" :options="ratioOptions" :label="__('Crop shape')" />
						<Button size="sm" icon="crop" class="fd:max-sm:min-h-11" :disabled="!selection" @click="applyCrop">{{ __('Apply crop') }}</Button>
						<Button variant="ghost" size="sm" class="fd:max-sm:min-h-11" @click="stopCropping">{{ __('Cancel') }}</Button>
					</template>
					<Button v-else variant="outline" size="sm" icon="crop" class="fd:max-sm:min-h-11" @click="cropping = true">{{ __('Crop') }}</Button>

					<Button variant="ghost" size="sm" icon="compare" class="fd:ms-auto fd:max-sm:min-h-11" :aria-pressed="comparing" @click="comparing = !comparing">{{ __('Compare') }}</Button>
				</div>

				<p v-if="cropping" class="fd:text-theme-xs fd:text-ui-muted">{{ __('Drag over the image to choose what stays.') }}</p>

				<div class="fd:flex fd:items-center fd:justify-center fd:overflow-hidden fd:rounded-xl fd:bg-ui-surface-muted">
					<canvas
						ref="canvas"
						:width="CANVAS_WIDTH"
						:height="CANVAS_HEIGHT"
						role="img"
						:aria-label="comparing ? __('The original image') : __('Preview of the edited image')"
						:class="['fd:h-auto fd:max-w-full', cropping ? 'fd:cursor-crosshair fd:touch-none' : '']"
						@pointerdown="onPointerDown"
						@pointermove="onPointerMove"
						@pointerup="dragFrom = null"
					/>
				</div>
			</div>
		</Card>

		<div class="fd:flex fd:min-w-0 fd:flex-col fd:gap-4">
			<Card :title="__('Size')">
				<div class="fd:grid fd:grid-cols-2 fd:gap-3">
					<FormField :label="__('Width')"><Input v-model="width" type="number" size="sm" :min="1" /></FormField>
					<FormField :label="__('Height')"><Input v-model="height" type="number" size="sm" :min="1" /></FormField>
				</div>
				<FormField inline :label="__('Lock aspect ratio')" class="fd:mt-3"><Switch v-model="lockRatio" /></FormField>
			</Card>

			<Card :title="__('Adjustments')">
				<div class="fd:flex fd:max-h-[30rem] fd:flex-col fd:gap-4 fd:relative fd:overflow-y-auto fd:pe-1">
					<FormField v-for="slider in SLIDERS" :key="slider.key" :label="slider.label" :hint="slider.hint">
						<Slider v-model="edits[slider.key]" :min="slider.min" :max="slider.max" />
					</FormField>
				</div>
			</Card>

			<div class="fd:flex fd:flex-wrap fd:items-center fd:gap-2">
				<Button variant="outline" size="sm" icon="refresh-cw" class="fd:max-sm:min-h-11" :disabled="!changed" @click="reset">{{ __('Reset') }}</Button>
				<Button variant="ghost" size="sm" class="fd:max-sm:min-h-11" @click="emit('cancel')">{{ __('Cancel') }}</Button>
				<Button size="sm" icon="save" class="fd:ms-auto fd:max-sm:min-h-11" :loading="saving || exporting" :disabled="!changed" @click="save">{{ __('Save') }}</Button>
			</div>
		</div>
	</div>
</template>
