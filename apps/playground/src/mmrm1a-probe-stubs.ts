// Side-effect stubs for the closed-model probe: canvas-dependent renderer
// packages need these globals defined before their module bodies run.
class StubCanvasRenderingContext2D {
  canvas = { width: 0, height: 0 };
}
class StubPath2D {}
class StubImageData {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  constructor(sw: number | Uint8ClampedArray, sh?: number) {
    if (typeof sw === 'number') {
      this.width = sw;
      this.height = sh ?? 0;
      this.data = new Uint8ClampedArray(sw * (sh ?? 0) * 4);
    } else {
      this.data = sw;
      this.width = sw.length;
      this.height = 0;
    }
  }
}

const g: Record<string, unknown> = globalThis as unknown as Record<string, unknown>;
if (typeof g.CanvasRenderingContext2D === 'undefined') {
  g.CanvasRenderingContext2D = StubCanvasRenderingContext2D;
}
if (typeof g.Path2D === 'undefined') {
  g.Path2D = StubPath2D;
}
if (typeof g.ImageData === 'undefined') {
  g.ImageData = StubImageData;
}
