import { expect, it } from 'vitest';
import { canvasScale } from '../../src/lib/pdf-pages.ts';

it('uses the pixel ratio of the screen, up to 2', () => {
	expect(canvasScale(820, 1160, 1)).toBe(1);
	expect(canvasScale(820, 1160, 1.5)).toBe(1.5);
	expect(canvasScale(820, 1160, 3)).toBe(2);
});

it('keeps canvases within what mobile browsers can draw', () => {
	expect(canvasScale(820, 5000, 2) * 5000).toBeLessThanOrEqual(4096);
	const scale = canvasScale(4000, 4000, 2);
	expect((4000 * scale) ** 2).toBeLessThanOrEqual(16_777_216);
});
