import * as THREE from 'three';
import { mesh } from 'topojson-client';
import type { Aircraft, Airport } from '../types';
import { deadReckon, deg, distanceKm, interpolate, sunPosition } from '../geo';
import { atmosphere, dispose, earthMaterial, sphere, stars, vec } from './scene';

type LL = { lat: number; lon: number };
export type Pick = { kind: 'aircraft'; aircraft: Aircraft } | { kind: 'airport'; airport: Airport } | null;
const MAX = 20000;

function disc() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.beginPath(); x.arc(16, 16, 14, 0, Math.PI * 2); x.fill();
  return new THREE.CanvasTexture(c);
}
function planeShape() {
  const pts = [[0, 1], [.12, .7], [.12, .22], [1, -.2], [1, -.38], [.12, -.18], [.1, -.66], [.42, -.88], [.42, -1], [0, -.9]];
  const s = new THREE.Shape();
  s.moveTo(0, 1);
  pts.slice(1).forEach(([x, y]) => s.lineTo(x, y));
  pts.slice(1, -1).reverse().forEach(([x, y]) => s.lineTo(-x, y));
  return new THREE.ShapeGeometry(s);
}

export class Globe {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.005, 1000);
  private sun = new THREE.Vector3();
  private planes: THREE.InstancedMesh;
  private trails: THREE.LineSegments;
  private dots: THREE.Points;
  private borders = new THREE.Group();
  private route = new THREE.Group();
  private halo: THREE.Mesh;
  private fleet: Aircraft[] = [];
  private airports: Airport[] = [];
  private selected: string | null = null;
  private view = { lat: 18, lon: 70, dist: 3.4 };
  private goal = { lat: 18, lon: 70, dist: 3.4 };
  private velocity = { lat: 0, lon: 0 };
  private pointers = new Map<number, { x: number; y: number }>();
  private down = { x: 0, y: 0, t: 0, pinch: 0 };
  private raf = 0;
  private lastMoved = 0;
  private lastLayout = 0;
  private idle = performance.now();
  private observer: ResizeObserver;
  private offsetY = 0;
  motion = true;
  onPick: (p: Pick) => void = () => {};
  onView: (v: { lat: number; lon: number; dist: number }) => void = () => {};

  constructor(private el: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    el.appendChild(this.renderer.domElement);
    this.scene.add(stars(), new THREE.Mesh(sphere(1), earthMaterial(this.sun)), atmosphere(1.14, this.sun), this.borders, this.route);
    this.planes = new THREE.InstancedMesh(planeShape(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: .96 }), MAX);
    this.planes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.planes.count = 0; this.planes.frustumCulled = false;
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 6), 3));
    tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 6), 3));
    this.trails = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.trails.frustumCulled = false;
    this.dots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xffc57a, size: 3.2, sizeAttenuation: false, transparent: true, opacity: .75, map: disc(), alphaTest: .2, depthWrite: false }));
    this.dots.frustumCulled = false;
    this.halo = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.05, 48), new THREE.MeshBasicMaterial({ color: 0xffb765, side: THREE.DoubleSide, transparent: true }));
    this.halo.visible = false;
    this.scene.add(this.planes, this.trails, this.dots, this.halo);
    this.loadBorders();

    const c = this.renderer.domElement;
    c.style.touchAction = 'none'; c.tabIndex = 0;
    c.setAttribute('aria-label', 'Interactive globe. Arrow keys rotate, plus and minus zoom. Use Search to find a specific flight.');
    c.addEventListener('pointerdown', this.pointerDown);
    c.addEventListener('pointermove', this.pointerMove);
    c.addEventListener('pointerup', this.pointerUp);
    c.addEventListener('pointercancel', this.pointerUp);
    c.addEventListener('wheel', this.wheel, { passive: false });
    c.addEventListener('keydown', this.key);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(el);
    this.resize();
    this.frame();
  }

  private async loadBorders() {
    const topo = (Math.min(screen.width, screen.height) < 700 ? await import('world-atlas/countries-110m.json') : await import('world-atlas/countries-50m.json')).default as never as Parameters<typeof mesh>[0] & { objects: { countries: Parameters<typeof mesh>[1] } };
    const lines = mesh(topo, topo.objects.countries);
    const p: number[] = [];
    for (const line of lines.coordinates) for (let i = 1; i < line.length; i++) {
      const a = vec(line[i - 1][1], line[i - 1][0], 1.0008), b = vec(line[i][1], line[i][0], 1.0008);
      p.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.borders.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x6f9bea, transparent: true, opacity: .22, depthWrite: false })));
  }

  showBorders(v: boolean) { this.borders.visible = v; }
  setFleet(a: Aircraft[]) { this.fleet = a.slice(0, MAX); this.lastLayout = 0; }
  setAirports(a: Airport[]) {
    this.airports = a;
    this.dots.geometry.dispose();
    this.dots.geometry = new THREE.BufferGeometry().setFromPoints(a.map(x => vec(x.lat, x.lon, 1.0015)));
  }
  select(hex: string | null) { this.selected = hex; this.lastLayout = 0; }
  /** Shift the planet upward so a bottom sheet does not cover it. */
  setOffset(fraction: number) { this.offsetY = fraction; this.resize(); }
  flyTo(p: LL, dist?: number) {
    let lon = p.lon;
    while (lon - this.view.lon > 180) lon -= 360;
    while (lon - this.view.lon < -180) lon += 360;
    this.goal = { lat: p.lat, lon, dist: dist ?? this.goal.dist };
    this.velocity = { lat: 0, lon: 0 };
    this.idle = performance.now() + 20000;
    if (!this.motion) this.view = { ...this.goal };
  }

  setRoute(path: LL[] | null, at?: LL) {
    this.route.children.forEach(o => { const m = o as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); });
    this.route.clear();
    if (!path || path.length < 2) return;
    const curve = (pts: LL[]) => {
      const out: THREE.Vector3[] = [];
      for (let i = 1; i < pts.length; i++) {
        const n = Math.max(2, Math.ceil(distanceKm(pts[i - 1], pts[i]) / 120));
        for (let k = i === 1 ? 0 : 1; k <= n; k++) {
          const q = interpolate(pts[i - 1], pts[i], k / n);
          out.push(vec(q.lat, q.lon, 1.004));
        }
      }
      return out;
    };
    const tube = (pts: LL[], color: number, w: number, opacity: number) => {
      const c = curve(pts);
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), Math.min(900, c.length * 2), w, 6);
      this.route.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })));
    };
    if (at) {
      tube([path[0], at], 0xffb765, .0016, 1); tube([path[0], at], 0xff8a3d, .006, .16);
      tube([at, path.at(-1)!], 0x6fb4ff, .001, .75);
    } else { tube(path, 0xffb765, .0015, .95); tube(path, 0xff8a3d, .006, .14); }
    for (const e of [path[0], path.at(-1)!]) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(.006, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffe2bd }));
      d.position.copy(vec(e.lat, e.lon, 1.004)); this.route.add(d);
    }
  }

  /** Every logged flight as a raised great-circle arc. */
  setArcs(arcs: [LL, LL][]) {
    this.setRoute(null);
    for (const [a, b] of arcs) {
      const km = distanceKm(a, b), lift = Math.min(.16, km / 60000);
      const pts = Array.from({ length: 65 }, (_, i) => { const q = interpolate(a, b, i / 64); return vec(q.lat, q.lon, 1.004 + Math.sin((i / 64) * Math.PI) * lift); });
      this.route.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, .0022, 6), new THREE.MeshBasicMaterial({ color: 0xffb765, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false })));
    }
  }

  private layout(now: number) {
    const size = .0038 * Math.pow(Math.max(.08, this.view.dist - 1), .82);
    const m = new THREE.Matrix4(), col = new THREE.Color();
    const tp = this.trails.geometry.attributes.position as THREE.BufferAttribute;
    const tc = this.trails.geometry.attributes.color as THREE.BufferAttribute;
    let selectedSeen = false;
    this.fleet.forEach((a, i) => {
      const p = deadReckon(a, now);
      const up = vec(p.lat, p.lon), east = new THREE.Vector3(up.z, 0, -up.x).normalize(), north = up.clone().cross(east);
      const h = ((a.track ?? 0) * Math.PI) / 180;
      const fwd = north.multiplyScalar(Math.cos(h)).addScaledVector(east, Math.sin(h));
      const right = fwd.clone().cross(up);
      const sel = a.hex === this.selected, s = sel ? size * 1.9 : size;
      const pos = up.clone().multiplyScalar(1.003 + (Math.max(0, a.alt ?? 0) / 45000) * .006);
      m.makeBasis(right, fwd, up).scale(new THREE.Vector3(s, s, s)).setPosition(pos);
      this.planes.setMatrixAt(i, m);
      col.set(sel ? 0xffb765 : a.ground ? 0x5c6b8c : (a.alt ?? 0) < 10000 ? 0xffd9a6 : 0xcfe4ff);
      this.planes.setColorAt(i, col);
      const len = a.ground ? 0 : Math.min(.03, size * 7);
      const tail = pos.clone().addScaledVector(fwd, -len).normalize().multiplyScalar(pos.length());
      tp.setXYZ(i * 2, pos.x, pos.y, pos.z); tp.setXYZ(i * 2 + 1, tail.x, tail.y, tail.z);
      tc.setXYZ(i * 2, .22, .48, .9); tc.setXYZ(i * 2 + 1, 0, 0, 0);
      if (sel) { selectedSeen = true; this.halo.position.copy(pos); this.halo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), up); this.halo.userData.size = size; }
    });
    this.halo.visible = selectedSeen;
    this.planes.count = this.fleet.length;
    this.planes.instanceMatrix.needsUpdate = true;
    this.planes.instanceColor!.needsUpdate = true;
    this.trails.geometry.setDrawRange(0, this.fleet.length * 2);
    tp.needsUpdate = tc.needsUpdate = true;
  }

  private frame = () => {
    this.raf = requestAnimationFrame(this.frame);
    if (document.hidden) return;
    const t = performance.now(), v = this.view, g = this.goal;
    if (!this.pointers.size) {
      g.lat = THREE.MathUtils.clamp(g.lat + this.velocity.lat, -85, 85); g.lon += this.velocity.lon;
      this.velocity.lat *= .92; this.velocity.lon *= .92;
      if (this.motion && !this.selected && g.dist > 2.4 && t - this.idle > 4000 && !this.route.children.length) g.lon += .018;
    }
    const k = this.motion ? .09 : 1;
    v.lat += (g.lat - v.lat) * k; v.lon += (g.lon - v.lon) * k; v.dist += (g.dist - v.dist) * k;
    const s = sunPosition();
    this.sun.copy(vec(s.lat, s.lon));
    this.camera.position.copy(vec(v.lat, v.lon, v.dist));
    this.camera.lookAt(0, 0, 0);
    if (t - this.lastLayout > 450) { this.layout(Date.now()); this.lastLayout = t; }
    const hs = (this.halo.userData.size ?? .005) * (1.15 + (this.motion ? Math.sin(t / 420) * .18 : 0));
    this.halo.scale.setScalar(hs);
    (this.dots.material as THREE.PointsMaterial).size = v.dist < 2 ? 4 : 2.6;
    if (t - this.lastMoved > 700) { this.lastMoved = t; this.onView({ lat: v.lat, lon: ((v.lon % 360) + 540) % 360 - 180, dist: v.dist }); }
    this.renderer.render(this.scene, this.camera);
  };

  private resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // Keep the whole planet in frame on narrow screens.
    this.camera.fov = w < h ? Math.min(62, deg(2 * Math.atan(Math.tan(.34) / (w / h) * .82))) : 38;
    this.camera.setViewOffset(w, h, 0, h * this.offsetY, w, h);
    this.camera.updateProjectionMatrix();
  }
  private zoom(f: number) { this.goal.dist = THREE.MathUtils.clamp(1 + (this.goal.dist - 1) * f, 1.12, 4.6); this.idle = performance.now() + 8000; }
  private wheel = (e: WheelEvent) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * .0012)); };
  private key = (e: KeyboardEvent) => {
    const step = 8 * (this.goal.dist - 1) / 2;
    const moves: Record<string, () => void> = { ArrowLeft: () => this.goal.lon -= step, ArrowRight: () => this.goal.lon += step, ArrowUp: () => this.goal.lat = Math.min(85, this.goal.lat + step), ArrowDown: () => this.goal.lat = Math.max(-85, this.goal.lat - step), '+': () => this.zoom(.8), '=': () => this.zoom(.8), '-': () => this.zoom(1.25) };
    if (moves[e.key]) { e.preventDefault(); moves[e.key](); this.idle = performance.now() + 8000; }
  };
  private pointerDown = (e: PointerEvent) => {
    this.renderer.domElement.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.down = { x: e.clientX, y: e.clientY, t: performance.now(), pinch: this.pointers.size > 1 ? 1 : 0 };
    this.velocity = { lat: 0, lon: 0 };
    this.goal = { ...this.view };
  };
  private pointerMove = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    if (this.pointers.size === 2) {
      const other = [...this.pointers].find(([id]) => id !== e.pointerId)![1];
      const a = Math.hypot(prev.x - other.x, prev.y - other.y), b = Math.hypot(cur.x - other.x, cur.y - other.y);
      if (b > 10) this.zoom(a / b);
    } else {
      const s = (this.view.dist - 1) * 42 / this.el.clientHeight;
      this.velocity = { lat: (cur.y - prev.y) * s, lon: -(cur.x - prev.x) * s };
      this.goal.lat = THREE.MathUtils.clamp(this.goal.lat + this.velocity.lat, -85, 85); this.goal.lon += this.velocity.lon;
      this.view.lat = this.goal.lat; this.view.lon = this.goal.lon;
    }
    this.pointers.set(e.pointerId, cur);
    this.idle = performance.now() + 8000;
  };
  private pointerUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (e.type === 'pointerup' && !this.down.pinch && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 8 && performance.now() - this.down.t < 500) {
      this.velocity = { lat: 0, lon: 0 };
      this.pick(e.clientX, e.clientY);
    }
  };
  private pick(cx: number, cy: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const x = cx - r.left, y = cy - r.top, cam = this.camera.position;
    const screen = (p: THREE.Vector3) => {
      if (p.dot(cam) < p.lengthSq()) return Infinity; // beyond the horizon
      const q = p.clone().project(this.camera);
      return Math.hypot(((q.x + 1) / 2) * r.width - x, ((1 - q.y) / 2) * r.height - y);
    };
    let best = 22, hit: Pick = null;
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    this.fleet.forEach((a, i) => { this.planes.getMatrixAt(i, m); const d = screen(p.setFromMatrixPosition(m)); if (d < best) { best = d; hit = { kind: 'aircraft', aircraft: a }; } });
    if (!hit) for (const a of this.airports) { const d = screen(vec(a.lat, a.lon, 1.0015)); if (d < best) { best = d; hit = { kind: 'airport', airport: a }; } }
    this.onPick(hit);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    dispose(this.scene, this.renderer);
  }
}
