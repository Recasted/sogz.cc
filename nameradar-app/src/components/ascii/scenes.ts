// The three ASCII objects: radar sphere (hero), cube ↔ logo morph, and the
// flat mini radar used in the dashboard.
import * as THREE from "three";
import { AsciiScene, Label, lineGeometry, lineMaterial, pointMaterial, ringSegments } from "./engine";

const TAU = Math.PI * 2;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const angDiff = (a: number, b: number) => { let d = (a - b) % TAU; if (d < 0) d += TAU; return d; };

// ── Radar sphere ───────────────────────────────────────────────────
export interface RadarOptions { names: string[]; onDetect?: (name: string) => void; }

export function radarSphere({ names, onDetect }: RadarOptions): AsciiScene {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 2, 0.1, 50);
  camera.position.set(0, 0.4, 6.6);
  camera.lookAt(0, 0, 0);
  scene.fog = new THREE.Fog(0x000000, 5.3, 8.4); // depth → brightness

  const world = new THREE.Group();
  scene.add(world);
  const globe = new THREE.Group();
  world.add(globe);
  const R = 1.45;

  // wireframe sphere: latitudes + meridians
  const pos: number[] = [], col: number[] = [];
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = Math.sin((lat * Math.PI) / 180) * R, r = Math.cos((lat * Math.PI) / 180) * R;
    ringSegments(pos, col, r, y, 64, lat === 0 ? 0.95 : 0.5);
  }
  for (let m = 0; m < 12; m++) {
    const a = (m / 12) * TAU;
    for (let i = 0; i < 32; i++) {
      const p = (i / 32) * Math.PI - Math.PI / 2, q = ((i + 1) / 32) * Math.PI - Math.PI / 2;
      pos.push(Math.cos(p) * Math.cos(a) * R, Math.sin(p) * R, Math.cos(p) * Math.sin(a) * R,
               Math.cos(q) * Math.cos(a) * R, Math.sin(q) * R, Math.cos(q) * Math.sin(a) * R);
      col.push(0.42, 0.42, 0.42, 0.42, 0.42, 0.42);
    }
  }
  globe.add(new THREE.LineSegments(lineGeometry(pos, col), lineMaterial()));

  // orbit rings around the globe (not rotating with it)
  const rp: number[] = [], rc: number[] = [];
  ringSegments(rp, rc, R * 1.32, 0, 96, 0.55);
  ringSegments(rp, rc, R * 1.55, 0, 96, 0.28);
  const rings = new THREE.LineSegments(lineGeometry(rp, rc), lineMaterial());
  rings.rotation.x = 0.18;
  world.add(rings);

  // sweep: bright meridian + fading trail, rotates around Y
  const TRAIL = 9;
  const sp: number[] = [], sc: number[] = [];
  for (let k = 0; k < TRAIL; k++) {
    const a = -k * 0.07, b = 1 - k / TRAIL;
    for (let i = 0; i < 40; i++) {
      const p = (i / 40) * Math.PI - Math.PI / 2, q = ((i + 1) / 40) * Math.PI - Math.PI / 2;
      const rr = R * 1.01;
      sp.push(Math.cos(p) * Math.cos(a) * rr, Math.sin(p) * rr, Math.cos(p) * Math.sin(a) * rr,
              Math.cos(q) * Math.cos(a) * rr, Math.sin(q) * rr, Math.cos(q) * Math.sin(a) * rr);
      sc.push(b, b, b, b, b, b);
    }
    // radial spoke on the equator
    sp.push(0, 0, 0, Math.cos(a) * R * 1.55, 0, Math.sin(a) * R * 1.55);
    sc.push(b * 0.9, b * 0.9, b * 0.9, b * 0.2, b * 0.2, b * 0.2);
  }
  const sweep = new THREE.LineSegments(lineGeometry(sp, sc), lineMaterial());
  world.add(sweep);

  // floating usernames ("blips") around the globe
  const blips = names.map((name, i) => {
    const lon = ((i * 137.5) % 360) * (Math.PI / 180);
    const lat = (((i * 53) % 110) - 55) * (Math.PI / 180);
    const r = R * (1.12 + ((i * 7) % 5) * 0.05);
    return { name, lon, lat, r, hit: -99, pos: new THREE.Vector3() };
  });
  const blipGeo = new THREE.BufferGeometry();
  const blipPos = new Float32Array(blips.length * 3 * 5);
  const blipCol = new Float32Array(blips.length * 3 * 5);
  blipGeo.setAttribute("position", new THREE.BufferAttribute(blipPos, 3));
  blipGeo.setAttribute("color", new THREE.BufferAttribute(blipCol, 3));
  world.add(new THREE.Points(blipGeo, pointMaterial(1)));

  // cursor-reactive particle shell
  const N = 520;
  const home = new Float32Array(N * 3), pp = new Float32Array(N * 3), vel = new Float32Array(N * 3), pc = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = Math.random() * 2 - 1, th = Math.random() * TAU, rad = R * (1.45 + Math.random() * 1.1);
    const s = Math.sqrt(1 - u * u);
    home[i * 3] = s * Math.cos(th) * rad * 1.5; home[i * 3 + 1] = u * rad * 0.8; home[i * 3 + 2] = s * Math.sin(th) * rad;
    pp.set(home.subarray(i * 3, i * 3 + 3), i * 3);
    const b = 0.25 + Math.random() * 0.45; pc[i * 3] = pc[i * 3 + 1] = pc[i * 3 + 2] = b;
  }
  const partGeo = new THREE.BufferGeometry();
  partGeo.setAttribute("position", new THREE.BufferAttribute(pp, 3));
  partGeo.setAttribute("color", new THREE.BufferAttribute(pc, 3));
  const particles = new THREE.Points(partGeo, pointMaterial(1));
  scene.add(particles);

  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hitPt = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let parX = 0, parY = 0, now = 0;

  return {
    scene, camera,
    update({ t, dt, mouse }) {
      now = t;
      globe.rotation.y = t * 0.12;
      const sweepA = (t * 0.9) % TAU;
      sweep.rotation.y = -sweepA;

      // parallax toward the pointer
      const tx = mouse ? mouse.x * 0.22 : 0, ty = mouse ? -mouse.y * 0.14 : 0;
      parX += (tx - parX) * Math.min(1, dt * 3); parY += (ty - parY) * Math.min(1, dt * 3);
      world.rotation.set(0.12 + parY, parX, 0);
      particles.rotation.set(parY * 0.6, parX * 0.6 + t * 0.02, 0);

      // detections: blip longitude (in world space) crossed by the sweep this frame
      blips.forEach((b, i) => {
        // globe.rotation.y = r moves angle a to a - r; the sweep sits at +sweepA
        const lonW = (((b.lon - globe.rotation.y) % TAU) + TAU) % TAU;
        if (dt > 0 && angDiff(sweepA, lonW) < 0.15 && t - b.hit > 2) { b.hit = t; onDetect?.(b.name); }
        b.pos.set(Math.cos(b.lat) * Math.cos(lonW) * b.r, Math.sin(b.lat) * b.r, Math.cos(b.lat) * Math.sin(lonW) * b.r);
        const glow = Math.max(0.18, 1 - (t - b.hit) / 3.5);
        const o = i * 15;
        const d = 0.06;
        const pts = [[0, 0, 0], [d, 0, 0], [-d, 0, 0], [0, d, 0], [0, -d, 0]];
        pts.forEach(([x, y, z], k) => {
          blipPos[o + k * 3] = b.pos.x + x; blipPos[o + k * 3 + 1] = b.pos.y + y; blipPos[o + k * 3 + 2] = b.pos.z + z;
          blipCol[o + k * 3] = blipCol[o + k * 3 + 1] = blipCol[o + k * 3 + 2] = glow;
        });
      });
      blipGeo.attributes.position.needsUpdate = true;
      blipGeo.attributes.color.needsUpdate = true;

      // particles: drift + repel from the pointer + spring home
      let m: THREE.Vector3 | null = null;
      if (mouse) {
        ray.setFromCamera(new THREE.Vector2(mouse.x, mouse.y), camera);
        if (ray.ray.intersectPlane(plane, hitPt)) m = particles.worldToLocal(tmp.copy(hitPt));
      }
      for (let i = 0; i < N; i++) {
        const j = i * 3;
        let ax = (home[j] - pp[j]) * 1.6, ay = (home[j + 1] - pp[j + 1]) * 1.6, az = (home[j + 2] - pp[j + 2]) * 1.6;
        if (m) {
          const dx = pp[j] - m.x, dy = pp[j + 1] - m.y, dz = (pp[j + 2] - m.z) * 0.4;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < 0.9) { const f = (0.9 - d2) * 14; const inv = 1 / Math.sqrt(d2 + 1e-4); ax += dx * inv * f; ay += dy * inv * f; az += dz * inv * f * 0.5; }
        }
        vel[j] = (vel[j] + ax * dt) * 0.92; vel[j + 1] = (vel[j + 1] + ay * dt) * 0.92; vel[j + 2] = (vel[j + 2] + az * dt) * 0.92;
        pp[j] += vel[j] * dt * 2; pp[j + 1] += vel[j + 1] * dt * 2 + Math.sin(t * 0.6 + i) * 0.0008; pp[j + 2] += vel[j + 2] * dt * 2;
      }
      partGeo.attributes.position.needsUpdate = true;
    },
    labels(): Label[] {
      return blips.map((b) => {
        const wp = world.localToWorld(tmp.copy(b.pos));
        const facing = wp.z > -0.15;
        const age = now - b.hit;
        const strength = facing ? (age < 3.5 ? 1 - age / 3.5 : 0) : 0;
        return { pos: wp.clone(), text: b.name, strength, marker: age < 0.6 ? "◉" : "◆" };
      });
    },
  };
}

// ── Cube ↔ NameRadar logo ──────────────────────────────────────────
function logoPoints(n: number): Float32Array {
  const c = document.createElement("canvas");
  c.width = 220; c.height = 120;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.font = "bold 92px monospace";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("NR", 110, 64);
  g.lineWidth = 5; g.strokeStyle = "#fff";
  g.beginPath(); g.arc(110, 60, 56, -0.4, Math.PI * 1.25); g.stroke();
  const d = g.getImageData(0, 0, 220, 120).data;
  const px: number[] = [];
  for (let y = 0; y < 120; y += 2) for (let x = 0; x < 220; x += 2) if (d[(y * 220 + x) * 4 + 3] > 128) px.push(x, y);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = Math.floor(Math.random() * (px.length / 2)) * 2;
    out[i * 3] = (px[k] - 110) / 46; out[i * 3 + 1] = -(px[k + 1] - 60) / 46; out[i * 3 + 2] = (Math.random() - 0.5) * 0.35;
  }
  return out;
}
function cubePoints(n: number): Float32Array {
  const out = new Float32Array(n * 3), s = 1.05;
  const edges: [number[], number[]][] = [];
  const v = [-s, s];
  for (const a of v) for (const b of v) {
    edges.push([[-s, a, b], [s, a, b]], [[a, -s, b], [a, s, b]], [[a, b, -s], [a, b, s]]);
  }
  for (let i = 0; i < n; i++) {
    if (i % 3 !== 2) { // edges (dense)
      const [p, q] = edges[i % edges.length], u = Math.random();
      out.set([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u], i * 3);
    } else { // faces (sparse)
      const ax = Math.floor(Math.random() * 3), sign = Math.random() < 0.5 ? -s : s;
      const p = [(Math.random() * 2 - 1) * s, (Math.random() * 2 - 1) * s, (Math.random() * 2 - 1) * s];
      p[ax] = sign; out.set(p, i * 3);
    }
  }
  return out;
}

export function cubeLogo(): AsciiScene & { phase(): "cube" | "morph" | "logo" } {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 2, 0.1, 50);
  camera.position.set(0, 0, 5.4);
  scene.fog = new THREE.Fog(0x000000, 4.2, 7.4);
  const N = 2400;
  const A = cubePoints(N), B = logoPoints(N);
  const p = new Float32Array(N * 3), c = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) c[i] = i % 3 === 0 && i % 9 === 0 ? 0.85 : 0.6;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
  const pts = new THREE.Points(geo, pointMaterial(1));
  scene.add(pts);
  let ph: "cube" | "morph" | "logo" = "cube";
  let rx = 0, ry = 0;
  const CYCLE = 12;
  return {
    scene, camera,
    phase: () => ph,
    update({ t, dt, mouse }) {
      const k = t % CYCLE;
      let m: number;
      if (k < 6.5) { m = 0; ph = "cube"; }
      else if (k < 7.9) { m = ease((k - 6.5) / 1.4); ph = "morph"; }
      else if (k < 10.6) { m = 1; ph = "logo"; }
      else { m = 1 - ease((k - 10.6) / 1.4); ph = "morph"; }
      for (let i = 0; i < N * 3; i++) p[i] = A[i] + (B[i] - A[i]) * m;
      geo.attributes.position.needsUpdate = true;
      // cube spins; logo faces the viewer
      const spinX = t * 0.5, spinY = t * 0.7;
      const wantX = spinX * (1 - m) + (mouse ? -mouse.y * 0.25 : 0);
      const wantY = spinY * (1 - m) + Math.sin(t * 0.8) * 0.18 * m + (mouse ? mouse.x * 0.35 : 0);
      rx += (wantX - rx) * Math.min(1, dt * 6 || 1); ry += (wantY - ry) * Math.min(1, dt * 6 || 1);
      pts.rotation.set(rx, ry, 0);
    },
  };
}

// ── Mini radar (dashboard) ─────────────────────────────────────────
export function miniRadar(getBlips: () => { name: string; angle: number; dist: number }[]): AsciiScene {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 2, 0.1, 50);
  camera.position.set(0, 3.6, 4.3);
  camera.lookAt(0, -0.25, 0);
  scene.fog = new THREE.Fog(0x000000, 4.4, 7.6);
  const g = new THREE.Group();
  scene.add(g);
  const pos: number[] = [], col: number[] = [];
  [0.5, 1.0, 1.5].forEach((r, i) => ringSegments(pos, col, r, 0, 72, 0.4 + i * 0.12));
  pos.push(-1.6, 0, 0, 1.6, 0, 0, 0, 0, -1.6, 0, 0, 1.6);
  col.push(...Array(12).fill(0.25));
  g.add(new THREE.LineSegments(lineGeometry(pos, col), lineMaterial()));
  const sp: number[] = [], sc: number[] = [];
  for (let k = 0; k < 14; k++) {
    const a = -k * 0.055, b = 1 - k / 14;
    sp.push(0, 0, 0, Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5);
    sc.push(b, b, b, b * 0.6, b * 0.6, b * 0.6);
  }
  const sweep = new THREE.LineSegments(lineGeometry(sp, sc), lineMaterial());
  g.add(sweep);
  const bp = new Float32Array(64 * 3), bc = new Float32Array(64 * 3);
  const bgeo = new THREE.BufferGeometry();
  bgeo.setAttribute("position", new THREE.BufferAttribute(bp, 3));
  bgeo.setAttribute("color", new THREE.BufferAttribute(bc, 3));
  g.add(new THREE.Points(bgeo, pointMaterial(2)));
  let sweepA = 0, cur: { name: string; angle: number; dist: number }[] = [];
  return {
    scene, camera,
    update({ t }) {
      sweepA = (t * 1.3) % TAU;
      sweep.rotation.y = -sweepA;
      g.rotation.y = Math.sin(t * 0.15) * 0.08;
      cur = getBlips().slice(0, 64);
      bp.fill(0); bc.fill(0);
      cur.forEach((b, i) => {
        const r = 0.3 + b.dist * 1.15;
        bp[i * 3] = Math.cos(b.angle) * r; bp[i * 3 + 2] = Math.sin(b.angle) * r;
        const fade = 1 - angDiff(sweepA, b.angle) / TAU;
        bc[i * 3] = bc[i * 3 + 1] = bc[i * 3 + 2] = 0.25 + 0.75 * fade * fade;
      });
      bgeo.attributes.position.needsUpdate = true;
      bgeo.attributes.color.needsUpdate = true;
    },
    labels() {
      return cur.map((b) => {
        const r = 0.3 + b.dist * 1.15;
        const fade = 1 - angDiff(sweepA, b.angle) / TAU;
        return { pos: g.localToWorld(new THREE.Vector3(Math.cos(b.angle) * r, 0.05, Math.sin(b.angle) * r)), text: b.name, strength: fade > 0.82 ? (fade - 0.82) / 0.18 : 0, marker: "+" };
      });
    },
  };
}
