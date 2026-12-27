// A generic twin-engine widebody built from real cross-sections. About 4 units long, nose toward -Z.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type Family = 'A320' | 'A350' | 'A380' | 'B737' | 'B787';
/** ICAO type code to a model of the same family. Anything else keeps the generic airliner. */
export const familyOf = (type = ''): Family | null =>
  /^A(318|319|320|321|19N|20N|21N)$/.test(type) ? 'A320' : /^A35[9K]$/.test(type) ? 'A350' : type === 'A388' ? 'A380'
    : /^B(73[6-9]|3[789]M|3XM)$/.test(type) ? 'B737' : /^B78[89X]$/.test(type) ? 'B787' : null;

function loft(rings: THREE.Vector3[][], flip = false) {
  const n = rings[0].length, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  rings.forEach((r, j) => r.forEach((p, i) => { pos.push(p.x, p.y, p.z); uv.push(i / (n - 1), j / (rings.length - 1)); }));
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + n;
    if (flip) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** Aerofoil surface through stations of [span, leading edge z, chord, height, thickness ratio]. */
function surface(stations: number[][], side: 1 | -1) {
  const half = (x: number) => 5 * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1036 * x ** 4);
  const steps = 18, xs = Array.from({ length: steps + 1 }, (_, i) => (1 - Math.cos((i / steps) * Math.PI)) / 2);
  const rings = stations.map(([s, le, c, y, t]) => [
    ...[...xs].reverse().map(x => new THREE.Vector3(s * side, y + half(x) * t * c, le + x * c)),
    ...xs.slice(1).map(x => new THREE.Vector3(s * side, y - half(x) * t * c * .7, le + x * c)),
  ]);
  return loft(rings, side === -1);
}

function fuselageTexture(glowOnly: boolean) {
  const W = 1024, H = 2048, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  // u runs around the body (0.5 = top), canvas y runs from tail (top) to nose (bottom).
  x.fillStyle = glowOnly ? '#000' : '#eef1f6'; x.fillRect(0, 0, W, H);
  const Y = (t: number) => (1 - t) * H;
  if (!glowOnly) {
    const belly = x.createLinearGradient(0, 0, W, 0);
    belly.addColorStop(0, '#5d6780'); belly.addColorStop(.2, 'rgba(93,103,128,0)'); belly.addColorStop(.8, 'rgba(93,103,128,0)'); belly.addColorStop(1, '#5d6780');
    x.fillStyle = belly; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(40,50,75,.18)'; x.lineWidth = 2;
    for (const t of [.12, .22, .38, .55, .7, .84]) { x.beginPath(); x.moveTo(0, Y(t)); x.lineTo(W, Y(t)); x.stroke(); }
    // amber sweep toward the tail
    for (const u of [.25, .75]) {
      x.fillStyle = '#e8772e'; x.beginPath(); x.moveTo(u * W, Y(.55)); x.quadraticCurveTo(u * W, Y(.78), (u < .5 ? .5 : .5) * W, Y(.93)); x.lineTo(u * W, Y(.99)); x.closePath(); x.fill();
    }
  }
  // cockpit glazing
  x.fillStyle = glowOnly ? '#000' : '#0b1222';
  for (const [a, b] of [[.385, .435], [.44, .495], [.505, .56], [.565, .615]]) {
    x.beginPath(); x.moveTo(a * W, Y(.052)); x.lineTo(b * W, Y(.052)); x.lineTo(b * W, Y(.082)); x.lineTo(a * W, Y(.082)); x.fill();
  }
  // cabin windows, with doors breaking the rows
  for (const u of [.5 - .215, .5 + .215]) for (let t = .15; t < .76; t += .0105) {
    if ([.27, .46, .63].some(d => Math.abs(t - d) < .012)) continue;
    const lit = Math.sin(t * 977 + u * 31) > -.55;
    x.fillStyle = glowOnly ? (lit ? '#ffc983' : '#000') : '#141c30';
    x.beginPath(); x.ellipse(u * W, Y(t), 5, 6, 0, 0, Math.PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function fuselage() {
  // [z, radius, centre height]
  const profile = [[-2.1, .004, -.035], [-2.07, .045, -.033], [-1.98, .09, -.026], [-1.84, .132, -.016], [-1.66, .166, -.006], [-1.42, .187, 0], [-1.1, .19, 0], [-.4, .19, 0], [.4, .19, 0], [.95, .188, .002], [1.3, .165, .022], [1.6, .122, .055], [1.85, .075, .09], [2.02, .035, .112], [2.1, .012, .118]];
  const n = 64;
  const rings = profile.map(([z, r, y]) => Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI;
    return new THREE.Vector3(Math.sin(a) * r, Math.cos(a) * r + y, z);
  }));
  const g = loft(rings);
  // Texture rows follow true length, not ring number.
  const uv = g.attributes.uv as THREE.BufferAttribute;
  profile.forEach(([z], j) => { for (let i = 0; i <= n; i++) uv.setY(j * (n + 1) + i, (z + 2.1) / 4.2); });
  return g;
}

export function airliner() {
  const g = new THREE.Group(), hull = new THREE.Group();
  g.add(hull);
  const paint = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ metalness: .15, roughness: .32, clearcoat: 1, clearcoatRoughness: .12, envMapIntensity: 1.15, ...p });
  const body = paint({ map: fuselageTexture(false), emissiveMap: fuselageTexture(true), emissive: 0xffffff, emissiveIntensity: 1.5 });
  const wingPaint = paint({ color: 0xaeb8c9, metalness: .45, roughness: .34 });
  const white = paint({ color: 0xe9edf4 });
  const amber = paint({ color: 0xe8772e });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dde8, metalness: 1, roughness: .16 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0c101c, metalness: .7, roughness: .45 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); hull.add(m); return m;
  };
  add(fuselage(), body);
  const fairing = add(new THREE.SphereGeometry(1, 32, 20), white, 0, -.1, .05);
  fairing.scale.set(.2, .12, .68);

  for (const side of [1, -1] as const) {
    add(surface([[.12, -.48, 1.02, -.09, .12], [.72, -.14, .68, -.05, .1], [1.55, .34, .43, .02, .09], [2.24, .76, .25, .09, .085], [2.36, .87, .18, .12, .08]], side), wingPaint);
    add(surface([[2.355, .87, .18, .12, .07], [2.42, .97, .13, .2, .06], [2.47, 1.1, .08, .36, .05]], side), amber);
    add(surface([[.08, 1.42, .52, .06, .09], [.52, 1.7, .32, .09, .08], [.98, 2.0, .15, .12, .07]], side), wingPaint);
    for (const x of [.55, 1.05, 1.55]) {
      const track = add(new THREE.SphereGeometry(1, 16, 12), wingPaint, side * x, -.105 + x * .05, .45 + (x - .55) * .36);
      track.scale.set(.028, .035, .2);
    }
    // nacelle: lathe around the engine axis
    const lathe = (pts: number[][]) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40).rotateX(Math.PI / 2);
    const ex = side * .72, ey = -.215;
    add(lathe([[.118, -.34], [.14, -.27], [.146, -.08], [.132, .14], [.102, .27]]), white, ex, ey, -.08);
    add(new THREE.TorusGeometry(.12, .017, 14, 40), chrome, ex, ey, -.42);
    add(new THREE.CircleGeometry(.112, 40), dark, ex, ey, -.385).rotation.y = Math.PI;
    add(lathe([[0, -.09], [.028, -.045], [.038, 0]]), chrome, ex, ey, -.385);
    add(lathe([[.085, 0], [.062, .11], [.03, .2], [0, .24]]), dark, ex, ey, .18);
    add(new THREE.BoxGeometry(.03, .1, .42), white, ex, -.12, .02);
  }
  // fin: the same aerofoil stood upright
  const fin = add(surface([[0, 0, .74, 0, .09], [.38, .34, .5, 0, .08], [.82, .74, .24, 0, .07]], 1), amber, 0, .12, 1.22);
  fin.rotation.z = Math.PI / 2;

  const dot = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!, gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, '#fff'); gr.addColorStop(.16, '#fff'); gr.addColorStop(.3, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'transparent');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const glow = (color: number, x: number, y: number, z: number, size: number) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.set(x, y, z); s.scale.setScalar(size); g.add(s); return s;
  };
  const port = glow(0xff2a20, -2.42, .13, .9, .24), starboard = glow(0x2dff95, 2.42, .13, .9, .24);
  const tail = glow(0xffffff, 0, .13, 2.12, .14);
  const strobe = glow(0xffffff, 0, .22, -.2, .45);

  const trails = new THREE.Group();
  for (const x of [-.72, .72]) for (const turn of [0, Math.PI / 2]) {
    const geo = new THREE.PlaneGeometry(.14, 9, 1, 24).rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { lin: { value: 1 } },
      vertexShader: 'varying vec2 v;void main(){v=uv;vec3 p=position;p.x*=1.+(1.-uv.y)*2.6;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader: `varying vec2 v;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
        void main(){float a=pow(v.y,1.5)*smoothstep(1.,.93,v.y)*pow(max(0.,1.-abs(v.x-.5)*2.),1.4);
          a*=.55+.9*n(vec2(v.x*3.,v.y*60.));gl_FragColor=vec4(.55,.52,.66,a*.55);}`,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, -.215, 4.9); m.rotation.z = turn; trails.add(m);
  }
  g.add(trails);

  let wanted: Family | null = null;
  const cache = new Map<Family, THREE.Group>();
  let current: THREE.Group | null = null;
  /** Swaps in the detailed model for this family, keeping the built-in one until (or unless) it loads. */
  const show = async (family: Family | null) => {
    if (family === wanted) return;
    wanted = family;
    let next = family ? cache.get(family) : undefined;
    if (family && !next) {
      try {
        const model = (await new GLTFLoader().loadAsync(`/models/${family}.glb`)).scene;
        model.rotation.y = Math.PI / 2; // source nose is +X
        const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
        const k = 4.6 / Math.max(size.x, size.z);
        next = new THREE.Group();
        next.add(model);
        next.scale.setScalar(k);
        next.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-k);
        model.traverse(o => {
          const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (mat) { mat.metalness = .25; mat.roughness = .34; mat.envMapIntensity = 1.2; if (mat.map) mat.map.anisotropy = 8; }
        });
        cache.set(family, next);
      } catch { return; }
    }
    if (wanted !== family) return;
    if (current) g.remove(current);
    current = next ?? null;
    hull.visible = !current;
    if (!current) return;
    g.add(current);
    // Put the navigation lights on this model's own wingtips and tail.
    g.updateWorldMatrix(true, true);
    const inverse = g.matrixWorld.clone().invert(), p = new THREE.Vector3();
    const left = new THREE.Vector3(), right = new THREE.Vector3(), aft = new THREE.Vector3(0, 0, -1e9);
    current.traverse(o => {
      const pos = (o as THREE.Mesh).geometry?.attributes.position;
      for (let i = 0; pos && i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(inverse);
        if (p.x < left.x) left.copy(p);
        if (p.x > right.x) right.copy(p);
        if (p.z > aft.z) aft.copy(p);
      }
    });
    port.position.copy(left); starboard.position.copy(right); tail.position.copy(aft);
    strobe.position.set(0, aft.y, aft.z - .3);
  };
  return { group: g, strobe, trails, show };
}
