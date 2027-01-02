/** True inside the photo worker, where there is no page. */
export const offPage = typeof document === 'undefined';
/** A drawing surface that works on the page and in the photo worker. Both kinds draw the same way, so they share one type. */
export function newCanvas(w: number, h: number): HTMLCanvasElement {
  if (offPage) return new OffscreenCanvas(w, h) as unknown as HTMLCanvasElement;
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
/** Give a canvas's memory back now. Phones cap it, and 30 photos reach the cap long before the browser tidies up by itself. */
export const free = (...cs: (HTMLCanvasElement | null | undefined)[]) => { for (const c of cs) if (c) { c.width = 0; c.height = 0; } };
