import * as THREE from 'three';
import type { Aircraft } from '../types';
import { deadReckon, rad, sunPosition } from '../geo';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { airliner, familyOf } from './aircraft';
import { atmosphere, cloudShell, dispose, earthMaterial, sphere, stars, vec } from './scene';

export type Shot = 'chase' | 'wing' | 'above' | 'front';
// camera position, then how far it tilts below level
const SHOTS: Record<Shot, [number, number, number, number]> = { chase: [1.4, 5.7, 6.8, .7], wing: [8.6, 2.6, 1.6, .36], above: [.01, 11.5, 2.4, 1.3], front: [-3.6, 3.4, -8, .42] };
const ER = 100;

/** Sky painted into the scene, so reflections and bloom have something to work with. */
function sky(radius: number) {
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;void main(){float y=normalize(p).y;
      vec3 c=mix(vec3(.16,.12,.3),vec3(.07,.09,.23),smoothstep(-.38,-.12,y));
      c=mix(c,vec3(.015,.025,.08),smoothstep(-.12,.5,y));
      gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}`,
  }));
}
/** What the paint reflects: dusk sky, a warm horizon band and dark ground. */
function environment(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;void main(){vec3 d=normalize(p);float y=d.y;
      vec3 c=mix(vec3(.3,.36,.62),vec3(.08,.12,.3),smoothstep(.05,.9,y));
      c=mix(c,vec3(.03,.025,.04),smoothstep(.0,-.35,y));
      c+=vec3(1.6,.72,.4)*exp(-pow((y-.02)*7.,2.))*(.35+.65*max(0.,-d.z));
      c+=vec3(2.2,2.3,2.6)*pow(max(0.,dot(d,normalize(vec3(-.5,.75,.4)))),40.);
      gl_FragColor=vec4(c,1.);}`,
  })));
  const gen = new THREE.PMREMGenerator(renderer), map = gen.fromScene(s).texture;
  gen.dispose();
  return map;
}

function rim(color: number, power: number, x: number, y: number, z: number) {
  const l = new THREE.DirectionalLight(color, power); l.position.set(x, y, z); return l;
}

export class Cinema {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(36, 1, .05, 2000);
  private sun = new THREE.Vector3(0, 1, 0);
  private world = new THREE.Group();
  private planet = new THREE.Group();
  private clouds: THREE.Mesh;
  private craft = airliner();
  private light = new THREE.DirectionalLight(0xfff0dc, 2.4);
  private ac: Aircraft | null = null;
  private dest: { lat: number; lon: number } | null = null;
  private now = { lat: 0, lon: 0, hdg: 0, alt: 35000, bank: 0, pitch: 0 };
  private turn = 0;
  private drag = { yaw: 0, pitch: 0, x: 0, y: 0, on: false };
  private shot: Shot = 'chase';
  private raf = 0;
  private composer: EffectComposer;
  private observer: ResizeObserver;
  private first = true;
  motion = true;
  offsetY = 0;
  offsetX = 0;
  night = true;
  pin: HTMLElement | null = null;
  private dashes = new THREE.InstancedMesh(new THREE.SphereGeometry(.045, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe9cf, transparent: true, opacity: .95 }), 26);
  private marker = new THREE.Mesh(new THREE.SphereGeometry(.17, 20, 20), new THREE.MeshBasicMaterial({ color: 0xffa64d }));

  constructor(private el: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, logarithmicDepthBuffer: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    el.appendChild(this.renderer.domElement);
    this.clouds = cloudShell(ER * 1.0035, this.sun);
    this.planet.add(new THREE.Mesh(sphere(ER, 256, 128), earthMaterial(this.sun, 1)), this.clouds, atmosphere(ER * 1.06, this.sun, true));
    this.world.add(this.planet);
    this.dashes.frustumCulled = false;
    this.scene.add(this.dashes, this.marker, stars(700, 900), this.world, this.craft.group, this.light, new THREE.HemisphereLight(0x8d9fd6, 0x2a1a14, .35), rim(0xffa866, 1.6, -4, -.5, -8), rim(0x8fb4ff, .5, 8, 2, 3), sky(850));
    this.scene.environment = environment(this.renderer);
    this.planet.traverse(o => { const u = ((o as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms; if (u?.lin) u.lin.value = 1; });
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // Bloom is costly on phones, so only larger screens get it, and gently.
    if (Math.min(screen.width, screen.height) >= 700) this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), .25, .4, .85));
    this.composer.addPass(new OutputPass());
    const c = this.renderer.domElement;
    c.style.touchAction = 'none';
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', '3D visualisation of the aircraft above the Earth. Drag to look around.');
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); Object.assign(this.drag, { on: true, x: e.clientX, y: e.clientY }); };
    c.onpointermove = e => {
      if (!this.drag.on) return;
      this.drag.yaw -= (e.clientX - this.drag.x) * .006;
      this.drag.pitch = THREE.MathUtils.clamp(this.drag.pitch + (e.clientY - this.drag.y) * .004, -.5, 1);
      this.drag.x = e.clientX; this.drag.y = e.clientY;
    };
    c.onpointerup = c.onpointercancel = () => { this.drag.on = false; };
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(el);
    this.resize();
    this.frame();
  }

  setShot(s: Shot) { this.shot = s; this.drag.yaw = this.drag.pitch = 0; }
  setData(ac: Aircraft, dest?: { lat: number; lon: number } | null) {
    const prev = this.ac;
    if (prev && ac.seen > prev.seen && prev.track != null && ac.track != null) {
      const diff = ((ac.track - prev.track + 540) % 360) - 180;
      this.turn = diff / ((ac.seen - prev.seen) / 1000); // degrees per second
    }
    this.ac = ac; this.dest = dest ?? null;
    this.craft.show(familyOf(ac.type));
  }
  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(w, h);
    this.craft.group.scale.setScalar(w < h ? .52 : .68);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 56 : 36;
    this.camera.setViewOffset(w, h, w * this.offsetX, h * this.offsetY, w, h);
    this.camera.updateProjectionMatrix();
  }

  private frame = () => {
    this.raf = requestAnimationFrame(this.frame);
    const a = this.ac;
    if (document.hidden || !a) return;
    const t = performance.now(), n = this.now, p = deadReckon(a);
    const k = this.first ? 1 : .04;
    n.lat += (p.lat - n.lat) * k;
    n.lon += ((((p.lon - n.lon) % 360) + 540) % 360 - 180) * k;
    n.hdg += ((((a.track ?? n.hdg) - n.hdg) % 360 + 540) % 360 - 180) * k;
    n.alt += ((a.alt ?? 0) - n.alt) * k;
    n.bank += (THREE.MathUtils.clamp(this.turn * .16, -.45, .45) - n.bank) * .02;
    n.pitch += (THREE.MathUtils.clamp(Math.atan2(a.vr ?? 0, Math.max(150, a.gs ?? 450) * 101.3) * 1.6, -.16, .2) - n.pitch) * .03;
    this.first = false;

    // Rotate the planet so the aircraft's true position is underneath, with its heading pointing away.
    const up = vec(n.lat, n.lon), east = new THREE.Vector3(up.z, 0, -up.x).normalize(), north = up.clone().cross(east);
    const fwd = north.multiplyScalar(Math.cos(rad(n.hdg))).addScaledVector(east, Math.sin(rad(n.hdg)));
    const right = fwd.clone().cross(up);
    const m = new THREE.Matrix4().makeBasis(right, up, fwd.clone().negate()).transpose();
    this.planet.quaternion.setFromRotationMatrix(m);
    // Height is exaggerated for composition; readouts always show the true figure.
    this.world.position.y = -ER - (1.6 + (Math.max(0, n.alt) / 45000) * 4.6);
    const s = sunPosition();
    this.sun.copy(vec(s.lat, s.lon)).applyQuaternion(this.planet.quaternion);
    // Cinematic night: the sun sits just beyond the horizon whatever the real hour.
    if (this.night) this.sun.set(.25, -.16, -1).normalize();
    (this.clouds.material as THREE.ShaderMaterial).uniforms.amount.value = this.night ? .5 : .82;
    this.light.position.copy(this.sun).multiplyScalar(10);
    if (this.night) this.light.position.set(-3, 6, 4);
    if (this.night) this.light.intensity = 1.1;
    this.light.intensity = THREE.MathUtils.clamp(this.sun.y * 3 + 1.4, .55, 2.6);
    (this.clouds.material as THREE.ShaderMaterial).uniforms.time.value = this.motion ? t / 1000 : 0;

    const c = this.craft.group, sway = this.motion ? 1 : 0;
    c.rotation.set(n.pitch, 0, -n.bank + Math.sin(t / 2300) * .012 * sway, 'YXZ');
    c.position.y = Math.sin(t / 1700) * .03 * sway;
    this.craft.strobe.visible = !this.motion || t % 1400 < 90;
    this.craft.trails.visible = !a.ground && n.alt > 26000; // contrails only form high up

    this.drawRoute(up, t);
    const [x, y, z, tilt] = SHOTS[this.shot];
    const axisY = new THREE.Vector3(0, 1, 0);
    const want = new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(1, 0, 0), -this.drag.pitch * .5).applyAxisAngle(axisY, this.drag.yaw + Math.sin(t / 9000) * .05 * sway);
    this.camera.position.lerp(want, this.motion ? .06 : 1);
    const flat = new THREE.Vector3(-this.camera.position.x, 0, -this.camera.position.z).normalize();
    const down = tilt + this.drag.pitch * .5;
    this.camera.lookAt(this.camera.position.clone().addScaledVector(flat, Math.cos(down) * 10).add(new THREE.Vector3(0, -Math.sin(down) * 10, 0)));
    this.composer.render();
    this.placePin();
  };

  /** Destination marker. Beyond the horizon it sits along the true bearing, and the label carries the distance. */
  private drawRoute(from: THREE.Vector3, t: number) {
    const on = !!this.dest;
    this.dashes.visible = this.marker.visible = on;
    if (!this.dest) return;
    const to = vec(this.dest.lat, this.dest.lon);
    const angle = from.angleTo(to), reach = Math.min(angle, .2);
    const q = new THREE.Quaternion().setFromUnitVectors(from, to);
    const end = from.clone().applyQuaternion(new THREE.Quaternion().slerp(q, angle ? reach / angle : 0))
      .multiplyScalar(ER * 1.004).applyQuaternion(this.planet.quaternion).add(this.world.position);
    this.marker.position.copy(end);
    const nose = new THREE.Vector3(0, 0, -2.2).multiplyScalar(this.craft.group.scale.x);
    const mid = nose.clone().lerp(end, .5); mid.y += .35;
    const curve = new THREE.QuadraticBezierCurve3(nose, mid, end), m = new THREE.Matrix4();
    for (let i = 0; i < 26; i++) {
      const f = (i + (this.motion ? (t / 900) % 1 : 0)) / 26;
      const p = curve.getPoint(f);
      this.dashes.setMatrixAt(i, m.makeScale(.7 + f, .7 + f, .7 + f).setPosition(p));
    }
    this.dashes.instanceMatrix.needsUpdate = true;
  }

  private placePin() {
    if (!this.pin) return;
    const p = this.marker.position.clone().project(this.camera);
    const w = this.el.clientWidth, h = this.el.clientHeight;
    const x = ((p.x + 1) / 2) * w, y = ((1 - p.y) / 2) * h;
    const show = this.marker.visible && p.z < 1 && x > 0 && x < w - 20 && y > 0 && y < h;
    this.pin.style.opacity = show ? '1' : '0';
    this.pin.style.transform = `translate(${x + 14 + this.pin.offsetWidth > w - 8 ? x - 14 - this.pin.offsetWidth : x + 14}px, ${y - 17}px)`;
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.composer.passes.forEach(p => p.dispose());
    this.composer.dispose();
    this.scene.environment?.dispose();
    dispose(this.scene, this.renderer);
  }
}
