// Real-time 3D → ASCII renderer.
// Three.js renders the scene into a tiny render target (one pixel per character
// cell). The pixels are read back, their brightness is mapped onto a character
// ramp, and the characters are drawn onto a 2D canvas. Depth-based brightness
// comes from scene fog, so far geometry turns into `.` and `:` while near
// geometry becomes `#`, `%` and `@`.
import * as THREE from "three";

export const RAMP = " .:-=+*#%@";

export interface FrameInput {
  t: number;
  dt: number;
  /** pointer in normalised device coords (-1..1), null when outside */
  mouse: { x: number; y: number } | null;
  reduced: boolean;
}

export interface Label {
  pos: THREE.Vector3; // world space
  text: string;
  strength: number; // 0..1
  marker?: string;
}

export interface AsciiScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(f: FrameInput): void;
  labels?(): Label[];
  dispose?(): void;
}

export interface EngineOptions {
  cell: number; // character height in CSS px
  reduced: boolean;
  color?: string; // overrides --accent
}

export class AsciiEngine {
  private renderer: THREE.WebGLRenderer;
  private target: THREE.WebGLRenderTarget;
  private ctx: CanvasRenderingContext2D;
  private buf = new Uint8Array(4);
  private cols = 0;
  private rows = 0;
  private cellW = 6;
  private cellH = 11;
  private dpr = 1;
  private raf = 0;
  private running = false;
  private visible = true;
  private last = 0;
  private t0 = performance.now();
  private mouse: { x: number; y: number } | null = null;
  private io: IntersectionObserver;
  private ro: ResizeObserver;
  private font = "monospace";
  private color = "#3dff8f";
  private v = new THREE.Vector3();

  constructor(private canvas: HTMLCanvasElement, private s: AsciiScene, private opts: EngineOptions) {
    const gl = document.createElement("canvas");
    this.renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, alpha: false, powerPreference: "low-power" });
    this.renderer.setPixelRatio(1);
    this.target = new THREE.WebGLRenderTarget(8, 8, { depthBuffer: true });
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;

    this.font = getComputedStyle(canvas).fontFamily || "monospace";
    this.readColor();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.kick(); });
    this.io.observe(canvas);

    window.addEventListener("pointermove", this.onMove, { passive: true });
    document.addEventListener("visibilitychange", this.kick);
    this.resize();
  }

  readColor() {
    this.color = this.opts.color || getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#3dff8f";
  }

  setOptions(o: Partial<EngineOptions>) {
    this.opts = { ...this.opts, ...o };
    this.readColor();
    this.resize();
    if (this.opts.reduced) { cancelAnimationFrame(this.raf); this.raf = 0; }
    this.kick();
  }

  private onMove = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1;
    const y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    this.mouse = Math.abs(x) <= 1.3 && Math.abs(y) <= 1.3 ? { x, y } : null;
    if (this.opts.reduced) return; // no motion: ignore pointer
  };

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    this.cellH = this.opts.cell;
    this.ctx.font = `${this.cellH}px ${this.font}`;
    this.cellW = this.ctx.measureText("M").width || this.cellH * 0.6;
    this.cols = Math.max(8, Math.floor(r.width / this.cellW));
    this.rows = Math.max(6, Math.floor(r.height / this.cellH));
    this.target.setSize(this.cols, this.rows);
    this.renderer.setSize(this.cols, this.rows, false);
    this.buf = new Uint8Array(this.cols * this.rows * 4);
    this.s.camera.aspect = (this.cols * this.cellW) / (this.rows * this.cellH);
    this.s.camera.updateProjectionMatrix();
    this.frame(performance.now(), true);
  }

  start() {
    this.running = true;
    this.kick();
  }

  private kick = () => {
    if (!this.running || this.raf) return;
    if (this.opts.reduced) { this.frame(performance.now(), true); return; }
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = 0;
      if (!this.running || !this.visible || document.hidden) return;
      this.frame(now, false);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  };

  private frame(now: number, still: boolean) {
    if (!this.cols) return;
    const dt = still ? 0 : Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    // With reduced motion, render a single representative still frame.
    const t = this.opts.reduced ? 4.2 : (now - this.t0) / 1000;
    this.s.update({ t, dt, mouse: this.opts.reduced ? null : this.mouse, reduced: this.opts.reduced });

    this.renderer.setRenderTarget(this.target);
    this.renderer.render(this.s.scene, this.s.camera);
    this.renderer.readRenderTargetPixels(this.target, 0, 0, this.cols, this.rows, this.buf);
    this.renderer.setRenderTarget(null);
    this.draw();
  }

  private draw() {
    const { ctx, cols, rows, buf, cellW, cellH, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.font = `${cellH}px ${this.font}`;
    ctx.textBaseline = "top";
    ctx.fillStyle = this.color;

    // Bucket cells by brightness so we change globalAlpha only a few times.
    const buckets: number[][] = Array.from({ length: RAMP.length }, () => []);
    for (let y = 0; y < rows; y++) {
      const srcRow = rows - 1 - y; // GL rows are bottom-up
      for (let x = 0; x < cols; x++) {
        const i = (srcRow * cols + x) * 4;
        const l = Math.max(buf[i], buf[i + 1], buf[i + 2]) / 255;
        if (l < 0.045) continue;
        const k = Math.min(RAMP.length - 1, 1 + Math.floor(l * (RAMP.length - 1)));
        buckets[k].push(x, y);
      }
    }
    for (let k = 1; k < RAMP.length; k++) {
      const b = buckets[k];
      if (!b.length) continue;
      ctx.globalAlpha = 0.22 + (0.78 * k) / (RAMP.length - 1);
      const ch = RAMP[k];
      for (let j = 0; j < b.length; j += 2) ctx.fillText(ch, b[j] * cellW, b[j + 1] * cellH);
    }

    // Overlay labels (usernames, readouts) on the character grid.
    const labels = this.s.labels?.() || [];
    for (const lb of labels) {
      if (lb.strength <= 0.02) continue;
      this.v.copy(lb.pos).project(this.s.camera);
      if (this.v.z > 1) continue;
      const cx = Math.round(((this.v.x + 1) / 2) * cols);
      const cy = Math.round(((1 - this.v.y) / 2) * rows);
      if (cy < 0 || cy >= rows) continue;
      const text = (lb.marker ?? "◆") + " " + lb.text;
      const w = text.length * cellW;
      const px = Math.min(Math.max(0, cx * cellW), cols * cellW - w);
      ctx.globalAlpha = 0.85 * lb.strength;
      ctx.fillStyle = "#08090b";
      ctx.fillRect(px - 2, cy * cellH, w + 4, cellH);
      ctx.globalAlpha = Math.min(1, 0.25 + lb.strength);
      ctx.fillStyle = lb.strength > 0.85 ? "#ffffff" : this.color;
      ctx.fillText(text, px, cy * cellH);
      ctx.fillStyle = this.color;
    }
    ctx.globalAlpha = 1;
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    window.removeEventListener("pointermove", this.onMove);
    document.removeEventListener("visibilitychange", this.kick);
    this.s.dispose?.();
    this.s.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose?.();
    });
    this.target.dispose();
    this.renderer.dispose();
  }
}

// ── geometry helpers ───────────────────────────────────────────────
// "max" blending: a cell takes the brightest geometry inside it instead of the
// sum, so dense wireframes keep their depth shading instead of saturating to @.
const MAX_BLEND = {
  blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  transparent: true, depthWrite: false, depthTest: false,
} as const;
export function lineMaterial() {
  return new THREE.LineBasicMaterial({ vertexColors: true, ...MAX_BLEND, fog: true });
}
export function pointMaterial(size = 1) {
  return new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, ...MAX_BLEND, fog: true });
}
/** circle as line segments, in the XZ plane unless rotated by caller */
export function ringSegments(out: number[], col: number[], r: number, y: number, seg: number, bright: number) {
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
    out.push(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(b) * r, y, Math.sin(b) * r);
    col.push(bright, bright, bright, bright, bright, bright);
  }
}
export function lineGeometry(pos: number[], col: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}
