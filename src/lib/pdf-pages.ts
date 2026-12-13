/**
 * Draws the pages of a PDF into a list of slots, one element per page.
 *
 * Only pages near the viewport have a canvas. Canvases are by far the largest use of memory, and
 * mobile browsers silently stop drawing when there are too many, so they are released again once
 * the reader scrolls away. The invisible text layers are small and stay once created.
 */
import type { PDFDocumentProxy, PDFPageProxy, RenderTask, TextLayer } from 'pdfjs-dist';
import type { Pdfjs } from './pdfjs.ts';

const MAX_CANVASES = 12;
const RENDER_MARGIN = 800; // px above and below the viewport
const RELEASE_SCREENS = 3;
const MAX_PIXEL_RATIO = 2;
const MAX_CANVAS_SIDE = 4096;
const MAX_CANVAS_AREA = 16_777_216;
const RESIZE_DELAY = 150;

interface Slot {
	element: HTMLElement;
	number: number;
	page?: PDFPageProxy;
	canvas?: HTMLCanvasElement;
	/** The slot width and pixel ratio the canvas was drawn for. */
	drawnFor?: string;
	textLayer?: TextLayer;
	failed?: boolean;
}

/** How many canvas pixels to use per CSS pixel, within what every browser can draw. */
export function canvasScale(width: number, height: number, pixelRatio: number): number {
	return Math.min(
		pixelRatio,
		MAX_PIXEL_RATIO,
		MAX_CANVAS_SIDE / Math.max(width, height),
		Math.sqrt(MAX_CANVAS_AREA / (width * height))
	);
}

export class PdfPages {
	#pdfjs: Pdfjs;
	#document: PDFDocumentProxy;
	#onDraw: () => void;
	#slots: Slot[];
	#near = new Set<Slot>();
	/** Pages that should have a canvas, nearest to the viewport first. */
	#wanted: Slot[] = [];
	#current?: { slot: Slot; task?: RenderTask };
	#intersections: IntersectionObserver;
	#sizes: ResizeObserver;
	#resizeTimer?: ReturnType<typeof setTimeout>;
	#listeners = new AbortController();

	constructor(
		pdfjs: Pdfjs,
		document: PDFDocumentProxy,
		elements: HTMLElement[],
		onDraw: () => void
	) {
		this.#pdfjs = pdfjs;
		this.#document = document;
		this.#onDraw = onDraw;
		this.#slots = elements.map((element, index) => ({ element, number: index + 1 }));

		const byElement = new Map(this.#slots.map((slot) => [slot.element, slot]));
		this.#intersections = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					const slot = byElement.get(entry.target as HTMLElement)!;
					if (entry.isIntersecting) this.#near.add(slot);
					else this.#near.delete(slot);
				}
				this.#update();
			},
			{ rootMargin: `${RENDER_MARGIN}px 0px` }
		);
		for (const slot of this.#slots) this.#intersections.observe(slot.element);

		const { signal } = this.#listeners;
		this.#sizes = new ResizeObserver(() => this.#resized());
		if (elements[0]) this.#sizes.observe(elements[0]);
		// Also covers zooming and moving to another screen, which change only the pixel ratio.
		window.addEventListener('resize', () => this.#resized(), { signal });

		// Keeps a drag selection from jumping to the end of the page, as in Firefox's own viewer.
		const stopSelecting = () => {
			for (const { element } of this.#slots) {
				element.querySelector('.textLayer')?.classList.remove('selecting');
			}
		};
		window.document.addEventListener('pointerup', stopSelecting, { signal });
		window.document.addEventListener('pointercancel', stopSelecting, { signal });
	}

	/** Stops all work and frees every canvas. The caller owns the pdf.js document. */
	destroy() {
		this.#listeners.abort();
		this.#intersections.disconnect();
		this.#sizes.disconnect();
		clearTimeout(this.#resizeTimer);
		this.#wanted = [];
		this.#current?.task?.cancel();
		for (const slot of this.#slots) {
			slot.textLayer?.cancel();
			this.#release(slot);
		}
	}

	get #destroyed() {
		return this.#listeners.signal.aborted;
	}

	#resized() {
		// The text follows the new width at once. Redrawing can wait until resizing stops, and
		// until then the browser stretches the existing canvas.
		for (const slot of this.#slots) this.#setScale(slot);
		clearTimeout(this.#resizeTimer);
		this.#resizeTimer = setTimeout(() => this.#update(), RESIZE_DELAY);
	}

	#update() {
		const distances = new Map<Slot, number>();
		for (const slot of this.#slots) {
			if (this.#near.has(slot) || slot.canvas) distances.set(slot, distanceFromViewport(slot));
		}
		const byDistance = (a: Slot, b: Slot) => distances.get(a)! - distances.get(b)!;
		this.#wanted = [...this.#near].sort(byDistance).slice(0, MAX_CANVASES);

		for (const [slot, distance] of distances) {
			const far = distance > RELEASE_SCREENS * window.innerHeight;
			if (slot.canvas && far && !this.#wanted.includes(slot)) this.#release(slot);
		}
		if (this.#current && !this.#wanted.includes(this.#current.slot)) this.#current.task?.cancel();
		void this.#drawWanted();
	}

	/** Draws one page at a time, always choosing the nearest one that still needs it. */
	async #drawWanted() {
		if (this.#current) return;
		let slot: Slot | undefined;
		while ((slot = this.#wanted.find((s) => !s.failed && s.drawnFor !== sizeKey(s)))) {
			this.#current = { slot };
			try {
				await this.#draw(slot);
			} catch (error) {
				// A cancelled page is simply drawn later, if it is needed again.
				if (!(error instanceof this.#pdfjs.RenderingCancelledException)) {
					slot.failed = true;
					if (!this.#destroyed) console.error(`Could not draw page ${slot.number}`, error);
				}
			}
		}
		this.#current = undefined;
	}

	async #draw(slot: Slot) {
		const page = (slot.page ??= await this.#document.getPage(slot.number));
		if (!this.#wanted.includes(slot)) return;

		const natural = page.getViewport({ scale: 1 });
		slot.element.style.aspectRatio = `${natural.width} / ${natural.height}`;
		this.#setScale(slot);

		const drawnFor = sizeKey(slot);
		const { width, height } = slot.element.getBoundingClientRect();
		const ratio = canvasScale(width, height, window.devicePixelRatio);
		const canvas = document.createElement('canvas');
		canvas.setAttribute('aria-hidden', 'true');
		canvas.width = Math.floor(width * ratio);
		canvas.height = Math.floor(height * ratio);

		const viewport = page.getViewport({ scale: canvas.width / natural.width });
		const task = page.render({ canvas, viewport });
		this.#current!.task = task;
		await task.promise;
		if (this.#destroyed) return;

		this.#release(slot);
		this.#makeRoom();
		slot.element.prepend(canvas);
		slot.canvas = canvas;
		slot.drawnFor = drawnFor;
		this.#addTextLayer(slot, page);
		this.#onDraw();
	}

	#addTextLayer(slot: Slot, page: PDFPageProxy) {
		if (slot.textLayer) return;
		const container = document.createElement('div');
		container.className = 'textLayer';
		slot.element.append(container);

		// The text is placed in CSS pixels, so the screen's pixel ratio must not be included here.
		const scale = widthOf(slot) / page.getViewport({ scale: 1 }).width;
		const textLayer = new this.#pdfjs.TextLayer({
			textContentSource: page.streamTextContent(),
			container,
			viewport: page.getViewport({ scale })
		});
		slot.textLayer = textLayer;
		textLayer.render().then(
			() => {
				const end = document.createElement('div');
				end.className = 'endOfContent';
				container.append(end);
				container.addEventListener('pointerdown', () => container.classList.add('selecting'));
			},
			(error) => {
				if (!this.#destroyed) console.error(`No selectable text on page ${slot.number}`, error);
			}
		);
	}

	/** pdf.js positions text with these CSS variables. Which ones it reads depends on its version. */
	#setScale(slot: Slot) {
		const { element, page } = slot;
		if (!page) return;
		const scale = widthOf(slot) / page.getViewport({ scale: 1 }).width;
		element.style.setProperty('--scale-factor', String(scale));
		element.style.setProperty('--user-unit', '1');
		element.style.setProperty('--total-scale-factor', String(scale * page.userUnit));
	}

	#makeRoom() {
		const drawn = this.#slots.filter((slot) => slot.canvas);
		if (drawn.length < MAX_CANVASES) return;
		drawn.sort((a, b) => distanceFromViewport(a) - distanceFromViewport(b));
		for (const slot of drawn.slice(MAX_CANVASES - 1)) this.#release(slot);
	}

	#release(slot: Slot) {
		if (!slot.canvas) return;
		// Safari frees the memory only when the size is set to zero.
		slot.canvas.width = 0;
		slot.canvas.height = 0;
		slot.canvas.remove();
		slot.canvas = undefined;
		slot.drawnFor = undefined;
		slot.page?.cleanup();
	}
}

function widthOf({ element }: Slot): number {
	return element.getBoundingClientRect().width;
}

function sizeKey(slot: Slot): string {
	return `${widthOf(slot)}@${window.devicePixelRatio}`;
}

function distanceFromViewport({ element }: Slot): number {
	const { top, bottom } = element.getBoundingClientRect();
	return Math.max(0, -bottom, top - window.innerHeight);
}
