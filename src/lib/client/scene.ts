import * as THREE from 'three';
import { rad } from '../geo';

export const vec = (lat: number, lon: number, r = 1) => new THREE.Vector3(Math.cos(rad(lat)) * Math.sin(rad(lon)), Math.sin(rad(lat)), Math.cos(rad(lat)) * Math.cos(rad(lon))).multiplyScalar(r);

/** Sphere whose UVs line up with equirectangular maps and `vec` above. */
export function sphere(r: number, w = 180, h = 90) {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
    const v = vec(90 - (j / h) * 180, (i / w) * 360 - 180);
    nor.push(v.x, v.y, v.z); pos.push(v.x * r, v.y * r, v.z * r); uv.push(i / w, 1 - j / h);
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = j * (w + 1) + i, b = a + w + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

const NOISE = /* glsl */`
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p*=2.13;a*=.5;}return s;}`;

const OUT = 'uniform float lin;';
const VERT = `varying vec2 vUv;varying vec3 vN,vW,vL;void main(){vUv=uv;vL=normal;vN=normalize(mat3(modelMatrix)*normal);
vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`;

export function earthMaterial(sun: THREE.Vector3, detail = 0) {
  const loader = new THREE.TextureLoader();
  const small = Math.min(screen.width, screen.height) < 700 ? '-2k' : '';
  const tex = (f: string) => { const t = loader.load(`/textures/${f.replace('.jpg', `${small}.jpg`)}`); t.anisotropy = 8; return t; };
  return new THREE.ShaderMaterial({
    uniforms: { lin: { value: 0 }, day: { value: tex('earth-blue-marble.jpg') }, night: { value: tex('earth-night.jpg') }, water: { value: tex('earth-water.png') }, sun: { value: sun }, detail: { value: detail } },
    vertexShader: VERT,
    fragmentShader: `${OUT}uniform sampler2D day,night,water;uniform vec3 sun;uniform float detail;varying vec2 vUv;varying vec3 vN,vW,vL;${NOISE}
    void main(){
      vec3 n=normalize(vN),v=normalize(cameraPosition-vW);float d=dot(n,sun);
      vec3 dc=texture2D(day,vUv).rgb,nc=texture2D(night,vUv).rgb;float sea=texture2D(water,vUv).r;
      float lum=dot(nc,vec3(.45,.45,.1));float lights=smoothstep(.16,.85,lum);
      if(detail>0.){
        float g=fbm(vL*900.);dc*=.82+.36*g;
        // Break the soft night map into street-level sparks and road-like veins.
        float town=smoothstep(.05,.6,lum)+(1.-sea)*smoothstep(.56,.8,fbm(vL*70.))*.45;
        vec3 q=vL*1500.;float spark=step(.72,hash(floor(q)))*smoothstep(.5,.08,length(fract(q)-.5));
        vec3 q2=vL*620.;float big=step(.86,hash(floor(q2)+7.))*smoothstep(.45,.05,length(fract(q2)-.5));
        float vein=pow(1.-abs(noise(vL*520.+fbm(vL*200.)*3.)*2.-1.),14.);
        float fine=smoothstep(.35,.7,noise(vL*260.));
        lights=town*(spark*3.2*fine+big*3.+vein*.55+.05);
      }
      vec3 lit=dc*vec3(.82,.9,1.05)*(.12+1.05*max(d,0.));
      vec3 h=normalize(sun+v);lit+=vec3(1.,.82,.6)*pow(max(dot(n,h),0.),70.)*sea*.45*step(0.,d);
      vec3 dark=dc*vec3(.07,.11,.22)+vec3(.004,.01,.028)+mix(vec3(1.,.6,.24),vec3(1.,.9,.72),detail*smoothstep(1.,3.5,lights))*lights*1.55;
      vec3 c=mix(dark,lit,smoothstep(-.12,.22,d));
      c+=vec3(1.,.45,.18)*pow(max(0.,1.-abs(d)*4.),3.)*.09;
      float rim=pow(1.-max(dot(n,v),0.),3.);
      vec3 haze=mix(vec3(.05,.16,.42),vec3(.32,.62,1.),smoothstep(-.3,.5,d));
      if(detail>0.)haze=mix(vec3(.3,.17,.34),vec3(.55,.55,.95),smoothstep(-.1,.6,d));
      c+=haze*rim*.95;
      gl_FragColor=vec4(mix(c,pow(c,vec3(2.2)),lin),1.);
    }`,
  });
}

export function atmosphere(r: number, sun: THREE.Vector3, cinematic = false) {
  return new THREE.Mesh(sphere(r, 96, 48), new THREE.ShaderMaterial({
    uniforms: { lin: { value: 0 }, sun: { value: sun }, edge: { value: cinematic ? Math.sqrt(1 - 1 / 1.06 ** 2) : .55 }, warm: { value: cinematic ? 1 : 0 } },
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: VERT,
    // Brightness follows how close the view ray passes to the planet's limb.
    fragmentShader: `${OUT}uniform vec3 sun;uniform float edge,warm;varying vec3 vN,vW,vL;
    void main(){vec3 n=normalize(vN);float k=max(0.,dot(n,normalize(vW-cameraPosition)));
      float t=clamp(k/edge,0.,1.);float glow=pow(smoothstep(0.,1.,t),mix(2.2,2.6,warm));float d=dot(n,sun);
      vec3 c=mix(vec3(.07,.2,.55),vec3(.35,.68,1.),smoothstep(-.4,.6,d));
      c=mix(c,vec3(1.,.55,.25),pow(max(0.,1.-abs(d+.05)*3.),2.)*.7);
      // Cinema grade: white-rose limb, violet above it, fading into navy.
      vec3 grade=mix(vec3(.13,.17,.52),vec3(.62,.42,.72),smoothstep(.35,.8,t));
      grade=mix(grade,vec3(1.,.82,.78),smoothstep(.8,1.,t));
      c=mix(c,grade,warm);
      gl_FragColor=vec4(mix(c,pow(c,vec3(2.2)),lin),glow*mix(.95,1.,warm));}`,
  }));
}

export function cloudShell(r: number, sun: THREE.Vector3) {
  return new THREE.Mesh(sphere(r, 200, 100), new THREE.ShaderMaterial({
    uniforms: { lin: { value: 0 }, sun: { value: sun }, time: { value: 0 }, amount: { value: .82 } }, transparent: true, depthWrite: false, vertexShader: VERT,
    fragmentShader: `${OUT}uniform float amount;uniform vec3 sun;uniform float time;varying vec3 vN,vW,vL;${NOISE}
    void main(){vec3 p=vL*120.;p.x+=time*.004;
      float n=fbm(p+fbm(p*1.7)*1.6);float cover=smoothstep(.5,.78,n)*smoothstep(.3,.65,fbm(vL*14.));
      cover*=.55+.45*fbm(p*7.);float d=dot(normalize(vN),sun);
      vec3 c=mix(vec3(.13,.12,.23),vec3(.93,.95,1.),smoothstep(-.1,.45,d));
      c+=vec3(1.,.5,.2)*pow(max(0.,1.-abs(d)*3.),2.)*.5;
      gl_FragColor=vec4(mix(c,pow(c,vec3(2.2)),lin),cover*amount);}`,
  }));
}

export function stars(count = 2200, r = 400) {
  const p: number[] = [];
  for (let i = 0; i < count; i++) {
    const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    p.push(s * Math.cos(t) * r, u * r, s * Math.sin(t) * r);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9fb4e0, size: 1.1, sizeAttenuation: false, transparent: true, opacity: 0.55 }));
}

export function dispose(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  scene.traverse(o => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const mat of ([] as THREE.Material[]).concat(m.material ?? [])) {
      Object.values((mat as THREE.ShaderMaterial).uniforms ?? {}).forEach(u => u.value?.isTexture && u.value.dispose());
      mat.dispose();
    }
  });
  renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
}
