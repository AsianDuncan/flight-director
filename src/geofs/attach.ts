import type { GeofsPage, Renderer } from "./geofs";

type Draw = (g: CanvasRenderingContext2D) => void;

/**
 * Draws on top of a GeoFS cockpit display once GeoFS has loaded. `loadedKey` marks the page, because
 * running a script twice would draw everything twice.
 */
export function addToDisplay(page: GeofsPage, display: "PFDAirbus" | "PFDBoeing", loadedKey: string, draw: Draw) {
  const marks = page as Record<string, unknown>;
  if (marks[loadedKey]) return;
  marks[loadedKey] = true;

  const wait = setInterval(() => {
    const renderers = page.instruments?.renderers;
    const drawDisplay = renderers?.[display];
    if (!drawDisplay || !page.geofs?.aircraft?.instance) return;
    clearInterval(wait);
    renderers[display] = function (renderer: Renderer) {
      drawDisplay.call(this, renderer);
      try {
        draw(renderer.canvasAPI.context);
      } catch (error) {
        // Never let the add-on take the cockpit display down with it.
        console.error("[flight director]", error);
      }
    };
  }, 500);
}
