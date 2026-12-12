// The line: one three-strand cotton lead, simulated and rendered as a flat-lay over the page.
// Page coordinates in (x right, y down, px). World is (x, -y, z up toward the viewer).

import * as THREE from 'three';

const SUB = 4;            // rings per node interval
const RADIAL = 18;        // radial segments of the tube
const TEX_W = 1024;
const STEP = 1 / 120;     // fixed sim step
const SNAP = 1.36;        // snap hardware scale against the rope

const LIGHT = new THREE.Vector3(-0.46, 0.56, 0.69).normalize(); // toward the key light

const ROPE_VERT = /* glsl */ `
uniform sampler2D uCenters;
uniform int uRings;
uniform float uRadius;
uniform float uTwist;
uniform vec3 uLight;
uniform float uShadow;
attribute float aRing;
attribute float aAng;
varying float vTh;
varying float vS;
varying vec3 vSide;
varying vec3 vUp;
varying vec3 vT;
varying float vZ;
const float D = 0.86;
const float K3 = 2.0943951;
vec4 fetchC(int i) {
  i = clamp(i, 0, uRings - 1);
  return texelFetch(uCenters, ivec2(i % ${TEX_W}, i / ${TEX_W}), 0);
}
float envelope(float a) {
  float d = a - K3 * floor(a / K3 + 0.5);
  float sd = D * sin(d);
  return (D * cos(d) + sqrt(max(1.0 - sd * sd, 0.0001))) / (D + 1.0);
}
void main() {
  int i = int(aRing + 0.5);
  vec4 c = fetchC(i);
  vec3 T = normalize(fetchC(i + 1).xyz - fetchC(i - 1).xyz);
  vec3 side = cross(vec3(0.0, 0.0, 1.0), T);
  float sl = length(side);
  side = sl > 0.001 ? side / sl : vec3(1.0, 0.0, 0.0);
  vec3 up = cross(T, side);
  float th = aAng * ${(Math.PI * 2 / RADIAL).toFixed(8)};
  vec3 er = cos(th) * side + sin(th) * up;
  float endA = smoothstep(0.0, 5.0, aRing);
  float endB = smoothstep(0.0, 5.0, float(uRings - 1) - aRing);
  float r = uRadius * envelope(th - uTwist * c.w) * (0.25 + 0.75 * endA * endB);
  vec3 p = c.xyz + er * r;
  vTh = th; vS = c.w; vSide = side; vUp = up; vT = T; vZ = p.z;
  if (uShadow > 0.5) {
    float h = max(p.z, 0.0);
    p.xy -= uLight.xy * (h / uLight.z);
    p.z = 0.0;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const ROPE_FRAG = /* glsl */ `
precision highp float;
uniform float uRadius;
uniform float uTwist;
uniform vec3 uLight;
uniform vec3 uColor;
uniform float uDim;
varying float vTh;
varying float vS;
varying vec3 vSide;
varying vec3 vUp;
varying vec3 vT;
varying float vZ;
const float D = 0.86;
const float K3 = 2.0943951;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float a = vTh - uTwist * vS;
  float j = floor(a / K3 + 0.5);
  float d = a - j * K3;
  float sd = D * sin(d), cd = D * cos(d);
  float q = sqrt(max(1.0 - sd * sd, 0.0004));
  float e = (cd + q) / (D + 1.0);
  float de = (-sd - sd * cd / q) / (D + 1.0);
  vec3 side = normalize(vSide), up = normalize(vUp), T = normalize(vT);
  vec3 er = cos(vTh) * side + sin(vTh) * up;
  vec3 et = -sin(vTh) * side + cos(vTh) * up;
  vec3 n = e * er - de * et + (uTwist * uRadius) * e * de * T;

  // yarns: fine ridges that run nearly along the axis, a touch different on each strand
  float yp = vTh * 10.0 - uTwist * vS * 2.2 + j * 2.1;
  float yarn = sin(yp);
  float fib = noise(vec2(yp * 1.6, vS * 0.55 / uRadius * 6.0));
  float fine = noise(vec2(vTh * 46.0, vS * 1.7));
  n = normalize(n + et * (0.30 * cos(yp) + (fib - 0.5) * 0.5));

  float groove = smoothstep(0.585, 1.0, e);
  float ao = mix(0.30, 1.0, pow(groove, 0.5));
  float ndl = dot(n, uLight);
  float wrap = clamp((ndl + 0.42) / 1.42, 0.0, 1.0);
  wrap = pow(wrap, 1.25);
  vec3 key = vec3(1.04, 0.98, 0.90) * 1.32 * wrap * mix(0.5, 1.0, ao);
  vec3 amb = mix(vec3(0.24, 0.19, 0.17), vec3(0.46, 0.48, 0.52), n.z * 0.5 + 0.5) * ao;
  float contact = smoothstep(-0.1, 0.9, vZ / uRadius);
  vec3 alb = uColor * (0.84 + 0.14 * yarn + 0.22 * (fib - 0.5) + 0.16 * (fine - 0.5));
  alb = mix(alb, alb * vec3(0.72, 0.6, 0.55), 1.0 - groove);
  vec3 col = alb * (key + amb) * mix(0.55, 1.0, contact);
  float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0);
  col += rim * vec3(1.0, 0.62, 0.42) * 0.07 * ao * wrap;
  col *= uDim;
  gl_FragColor = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), 1.0);
}`;

const FLAT_FRAG = /* glsl */ `
precision highp float;
void main() { gl_FragColor = vec4(1.0); }`;

const MESH_SHADOW_VERT = /* glsl */ `
uniform vec3 uLight;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  float h = max(w.z, 0.0);
  w.xy -= uLight.xy * (h / uLight.z);
  w.z = 0.0;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BLUR_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  float s = texture2D(uTex, vUv).r * 0.2270270;
  s += (texture2D(uTex, vUv + uStep * 1.3846154).r + texture2D(uTex, vUv - uStep * 1.3846154).r) * 0.3162162;
  s += (texture2D(uTex, vUv + uStep * 3.2307692).r + texture2D(uTex, vUv - uStep * 3.2307692).r) * 0.0702703;
  gl_FragColor = vec4(s);
}`;

const COMPOSE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uTight;
uniform sampler2D uWide;
uniform vec3 uColor;
uniform float uA;
uniform float uB;
varying vec2 vUv;
void main() {
  float t = texture2D(uTight, vUv).r;
  float w = texture2D(uWide, vUv).r;
  float a = 1.0 - (1.0 - smoothstep(0.0, 1.0, t) * uA) * (1.0 - w * uB);
  gl_FragColor = vec4(uColor * a, a);
}`;

function rt(w, h) {
  return new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), {
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, format: THREE.RGBAFormat,
  });
}

export class LineEngine {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.margin = opts.margin ?? 140;
    this.reduced = !!opts.reduced;
    this.radius = 9;
    this.spacing = 9;
    this.n = 0;
    this.ready = false;
    this.dprCap = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = this.dprCap;
    this.pointer = { x: -1e5, y: -1e5, px: -1e5, py: -1e5, active: false, down: false };
    this.grab = -1;
    this.grabLift = 0;
    this.lane = null;       // { i0, i1 }
    this.lanePulse = null;  // { x, amp, w }
    this.flicks = [];
    this.intro = null;
    this.scrollV = 0;
    this.time = 0;
    this.acc = 0;
    this.frozen = false;
    this.energy = 1;
    this.frameMs = 16;
    this.slow = 0;

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    this.renderer = renderer;

    this.camera = new THREE.OrthographicCamera(0, 1, 0, -1, 1, 2000);
    this.camera.position.set(0, 0, 1000);

    this.scene = new THREE.Scene();
    this.shadowScene = new THREE.Scene();

    // rope
    const ropeUniforms = {
      uCenters: { value: null }, uRings: { value: 0 }, uRadius: { value: 9 }, uTwist: { value: 0.1 },
      uLight: { value: LIGHT }, uShadow: { value: 0 }, uColor: { value: new THREE.Color(0.72, 0.105, 0.02) }, uDim: { value: 1 },
    };
    this.ropeMat = new THREE.ShaderMaterial({ uniforms: ropeUniforms, vertexShader: ROPE_VERT, fragmentShader: ROPE_FRAG, side: THREE.DoubleSide });
    this.ropeShadowMat = new THREE.ShaderMaterial({
      uniforms: { ...ropeUniforms, uShadow: { value: 1 } }, vertexShader: ROPE_VERT, fragmentShader: FLAT_FRAG,
      side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    });
    this.rope = new THREE.Mesh(new THREE.BufferGeometry(), this.ropeMat);
    this.rope.frustumCulled = false;
    this.ropeShadow = new THREE.Mesh(this.rope.geometry, this.ropeShadowMat);
    this.ropeShadow.frustumCulled = false;
    this.scene.add(this.rope);
    this.shadowScene.add(this.ropeShadow);

    this.meshShadowMat = new THREE.ShaderMaterial({
      uniforms: { uLight: { value: LIGHT } }, vertexShader: MESH_SHADOW_VERT, fragmentShader: FLAT_FRAG,
      side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    });

    // studio
    this.scene.environment = this.buildEnvironment();
    const key = new THREE.DirectionalLight(0xfff1dc, 1.6);
    key.position.copy(LIGHT).multiplyScalar(100);
    this.scene.add(key);

    this.hardware = new THREE.Group();
    this.hardwareShadow = new THREE.Group();
    this.scene.add(this.hardware);
    this.shadowScene.add(this.hardwareShadow);
    this.handle = new THREE.Group();
    this.handleShadow = new THREE.Group();
    this.scene.add(this.handle);
    this.shadowScene.add(this.handleShadow);

    // post
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: null }, uStep: { value: new THREE.Vector2() } },
      vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false,
    });
    this.composeMat = new THREE.ShaderMaterial({
      uniforms: {
        uTight: { value: null }, uWide: { value: null },
        uColor: { value: new THREE.Color(0.105, 0.05, 0.02) }, uA: { value: 0.56 }, uB: { value: 0.3 },
      },
      vertexShader: QUAD_VERT, fragmentShader: COMPOSE_FRAG, depthTest: false, depthWrite: false,
      transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.targets = null;
  }

  // ---------- studio environment (drawn in code) ----------
  buildEnvironment() {
    const env = new THREE.Scene();
    env.background = new THREE.Color(0.2, 0.18, 0.155);
    const panel = (dir, dist, w, h, color) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      m.position.copy(new THREE.Vector3(...dir).normalize().multiplyScalar(dist));
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    panel([-0.5, 0.55, 0.67], 10, 11, 6.5, new THREE.Color(11, 10.2, 9.0));    // long soft key
    panel([-0.17, 0.21, 1], 10, 7.6, 7.6, new THREE.Color(2.9, 2.75, 2.5));    // overhead fill, edge near the zenith
    panel([0.85, -0.45, 0.32], 10, 1.1, 12, new THREE.Color(7, 6.6, 6.1));     // thin rim strip
    panel([0.2, -0.9, 0.42], 10, 10, 1.1, new THREE.Color(3.2, 3.0, 2.7));     // low front strip
    panel([0, 0, -1], 6, 40, 40, new THREE.Color(1.0, 0.92, 0.8));             // paper bounce
    const pm = new THREE.PMREMGenerator(this.renderer);
    const tex = pm.fromScene(env, 0.03).texture;
    pm.dispose();
    env.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } });
    return tex;
  }

  // ---------- brass hardware ----------
  buildHardware(tagTexture) {
    const brass = new THREE.MeshStandardMaterial({ color: 0xdab35e, metalness: 1, roughness: 0.23, envMapIntensity: 1.2 });
    const brassSoft = new THREE.MeshStandardMaterial({ color: 0xdab35e, metalness: 1, roughness: 0.33, envMapIntensity: 1.15 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x4a3a1c, metalness: 0.7, roughness: 0.55, envMapIntensity: 0.6 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x8f5c30, metalness: 0, roughness: 0.6, envMapIntensity: 0.55 });
    const g = new THREE.Group();
    const snap = new THREE.Group();
    snap.scale.setScalar(SNAP);
    let into = g;
    const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); into.add(m); return m; };
    const alongX = (geo) => geo.rotateZ(-Math.PI / 2);

    // whipping over the rope end
    add(alongX(new THREE.LatheGeometry(sleeveProfile(-31, 5, 10.7), 44)), leather);
    g.add(snap); into = snap;

    add(new THREE.TorusGeometry(12, 2.7, 20, 72), brass, 17, 0, 0);                         // swivel eye
    add(alongX(new THREE.CylinderGeometry(3.2, 3.2, 12, 28)), brass, 34, 0, 0);            // swivel post
    add(alongX(new THREE.CylinderGeometry(5.4, 5.4, 3.2, 32)), brassSoft, 39.6, 0, 0);     // swivel collar

    const bp = [[0.01, 41], [4.4, 41], [5.9, 43.5], [6.5, 49], [6.5, 84], [5.9, 89], [3.6, 92], [0.01, 92]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    add(alongX(new THREE.LatheGeometry(new THREE.SplineCurve(bp).getPoints(40), 40)), brass);  // body
    add(alongX(new THREE.CylinderGeometry(2.9, 2.9, 16, 24)), brass, 99.5, 0, 0);            // bolt
    add(new THREE.SphereGeometry(2.9, 20, 14), brass, 107.5, 0, 0);
    add(new THREE.BoxGeometry(17, 2.1, 0.9), dark, 64, 0, 6.15);                                 // slot
    add(new THREE.CylinderGeometry(2.0, 2.2, 4, 20).rotateX(Math.PI / 2), brass, 70, 0, 8); // thumb stud
    add(new THREE.SphereGeometry(2.9, 20, 14), brass, 70, 0, 10.2);

    const hook = new THREE.CatmullRomCurve3([
      [84, 4.6], [91, 10.5], [103, 15.4], [116, 14.2], [124.6, 6], [125, -5], [119, -12.6], [111.6, -12.2], [108.4, -6], [109.2, -1.2],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'catmullrom', 0.5);
    add(new THREE.TubeGeometry(hook, 96, 3.25, 16, false), brass);
    add(new THREE.SphereGeometry(3.25, 16, 12), brass, 84, 4.6, 0);
    add(new THREE.SphereGeometry(3.25, 16, 12), brass, 109.2, -1.2, 0);

    // split ring and tag
    into = g;
    this.ring = add(new THREE.TorusGeometry(11, 1.7, 14, 56), brassSoft, 116.5, 1.5, 0);
    this.ring.rotation.order = 'ZXY';
    this.tagPivot = new THREE.Group();
    this.tagPivot.rotation.order = 'ZXY';
    g.add(this.tagPivot);
    const tp = [new THREE.Vector2(42.4, 0.02), new THREE.Vector2(42.8, 0.7), new THREE.Vector2(42.6, 1.5)];
    for (let i = 24; i >= 0; i--) { const r = 42 * (i / 24); tp.push(new THREE.Vector2(r + 0.001, 1.9 + 3.0 * (1 - (r / 42) ** 2))); }
    const tagGeo = new THREE.LatheGeometry(tp, 96).rotateX(Math.PI / 2);
    const pos = tagGeo.attributes.position, uv = tagGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 85.6 + 0.5, pos.getY(i) / 85.6 + 0.5);
    const tagMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, metalness: 1, roughness: 1, envMapIntensity: 1.2,
      map: tagTexture.map, normalMap: tagTexture.normal, normalScale: new THREE.Vector2(1.6, 1.6), roughnessMap: tagTexture.rough,
    });
    this.tag = new THREE.Mesh(tagGeo, tagMat);
    this.tagPivot.add(this.tag);
    this.hardwareLocal = g;
    return g;
  }

  // leather-wrapped splice where the handle loop closes
  buildSplice() {
    const leather = new THREE.MeshStandardMaterial({ color: 0x8f5c30, metalness: 0, roughness: 0.6, envMapIntensity: 0.55 });
    const geo = new THREE.LatheGeometry(sleeveProfile(-24, 24, 12.4), 44).rotateZ(-Math.PI / 2);
    geo.scale(1, 1.75, 1);
    return new THREE.Mesh(geo, leather);
  }

  attachShadowTwins(group, shadowGroup) {
    shadowGroup.clear();
    group.updateMatrixWorld(true);
    group.traverse((o) => {
      if (!o.isMesh) return;
      const s = new THREE.Mesh(o.geometry, this.meshShadowMat);
      s.matrixAutoUpdate = false; s.matrixWorldAutoUpdate = false;
      s.userData.src = o;
      s.frustumCulled = false;
      shadowGroup.add(s);
    });
  }

  // ---------- path ----------
  // nodes: Float32Array of page-space [x, y, lift] triples at even spacing. lift is extra height above lying flat.
  setPath(nodes, spacing, radius, meta = {}) {
    const n = nodes.length / 3;
    this.n = n; this.spacing = spacing; this.radius = radius;
    this.rest = nodes;
    this.pos = new Float32Array(nodes);
    this.prev = new Float32Array(nodes);
    this.kw = new Float32Array(n).fill(1);
    this.lane = meta.lane || null;
    this.endSplice = meta.splice ?? null;
    this.rings = (n - 1) * SUB + 1;
    const texH = Math.ceil(this.rings / TEX_W);
    this.centerData = new Float32Array(TEX_W * texH * 4);
    if (this.centerTex) this.centerTex.dispose();
    this.centerTex = new THREE.DataTexture(this.centerData, TEX_W, texH, THREE.RGBAFormat, THREE.FloatType);
    this.centerTex.minFilter = this.centerTex.magFilter = THREE.NearestFilter;
    this.centerTex.needsUpdate = true;

    const K = this.rings, S = RADIAL;
    const aRing = new Float32Array(K * (S + 1)), aAng = new Float32Array(K * (S + 1));
    for (let k = 0; k < K; k++) for (let a = 0; a <= S; a++) { aRing[k * (S + 1) + a] = k; aAng[k * (S + 1) + a] = a; }
    const idx = new Uint32Array((K - 1) * S * 6);
    let p = 0;
    for (let k = 0; k < K - 1; k++) for (let a = 0; a < S; a++) {
      const i0 = k * (S + 1) + a, i1 = i0 + 1, i2 = i0 + S + 1, i3 = i2 + 1;
      idx[p++] = i0; idx[p++] = i2; idx[p++] = i1; idx[p++] = i1; idx[p++] = i2; idx[p++] = i3;
    }
    const geo = this.rope.geometry;
    geo.dispose();
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(K * (S + 1) * 3), 3));
    g2.setAttribute('aRing', new THREE.BufferAttribute(aRing, 1));
    g2.setAttribute('aAng', new THREE.BufferAttribute(aAng, 1));
    g2.setIndex(new THREE.BufferAttribute(idx, 1));
    this.rope.geometry = g2; this.ropeShadow.geometry = g2;

    for (const m of [this.ropeMat, this.ropeShadowMat]) {
      m.uniforms.uCenters.value = this.centerTex;
      m.uniforms.uRings.value = K;
      m.uniforms.uRadius.value = radius;
      m.uniforms.uTwist.value = (Math.PI * 2) / (6.6 * radius);
    }

    // hardware sits at the head of the line, pointing away from it
    if (this.hardwareLocal) {
      this.hardware.clear();
      this.hardware.add(this.hardwareLocal);
      this.hardware.scale.setScalar(radius / 9);
      this.tagRest = meta.tagHang ?? -1.36; // world angle the tag hangs toward when still
      this.hang = this.tagRest; this.hangV = 0; this.hwX = null;
      this.placeHardware(0);
      this.attachShadowTwins(this.hardware, this.hardwareShadow);
    }
    if (this.spliceMesh && this.endSplice != null) {
      const i = Math.min(n - 2, Math.max(1, this.endSplice));
      const ang = Math.atan2(-(nodes[(i + 1) * 3 + 1] - nodes[(i - 1) * 3 + 1]), nodes[(i + 1) * 3] - nodes[(i - 1) * 3]);
      this.handle.clear();
      this.handle.add(this.spliceMesh);
      this.handle.position.set(nodes[i * 3], -nodes[i * 3 + 1], radius);
      this.handle.rotation.set(0, 0, ang);
      this.handle.scale.setScalar(radius / 9);
      this.spliceNode = i;
      this.attachShadowTwins(this.handle, this.handleShadow);
    }
    this.ready = true;
    this.energy = 1;
  }

  // head of the line: follows node 0, points along the line, tag swings behind with a little weight
  placeHardware(dt) {
    const pos = this.pos, k = Math.min(this.n - 1, 6);
    const ang = Math.atan2(-(pos[1] - pos[k * 3 + 1]), pos[0] - pos[k * 3]);
    const x = pos[0], y = -pos[1];
    let target = this.tagRest;
    if (this.hwX != null && dt > 0) {
      const vx = (x - this.hwX) / dt, vy = (y - this.hwY) / dt, sp = Math.hypot(vx, vy);
      if (sp > 30) {
        const trail = Math.atan2(-vy, -vx), w = Math.min(1, sp / 600);
        let d = trail - target; d = Math.atan2(Math.sin(d), Math.cos(d));
        target += d * w;
      }
      let diff = target - this.hang; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const steps = Math.max(1, Math.round(dt / STEP));
      for (let i = 0; i < steps; i++) { this.hangV += diff * 0.0065 - this.hangV * 0.055; this.hang += this.hangV; diff -= this.hangV; }
    }
    this.hwX = x; this.hwY = y;
    this.hardware.position.set(x, y, this.radius + pos[2]);
    this.hwAng = ang;
    const rel = this.hang - ang, ux = Math.cos(rel), uy = Math.sin(rel);
    const ex = 116.5 * SNAP, ey = 1.5 * SNAP;
    this.ring.position.set(ex + ux * 9, ey + uy * 9, 0);
    this.ring.rotation.set(1.0, 0, rel);
    this.tagPivot.position.set(ex + ux * 52, ey + uy * 52, -5.4);
    this.tagBase = rel + Math.PI / 2;
  }

  // opening: the whole line is drawn in along its own route, snap first
  playSlide(shiftNodes, dur = 2.4) {
    if (this.reduced) return;
    this.slide = { d: shiftNodes, dur, t0: this.time };
    this.applySlide();
  }
  applySlide() {
    const sl = this.slide, n = this.n, rest = this.rest, pos = this.pos, prev = this.prev, sp = this.spacing;
    const u = Math.min(1, (this.time - sl.t0) / sl.dur);
    const off = sl.d * (1 - u) ** 3.4;
    const l = (n - 1) * 3, tx = rest[l] - rest[l - 3], ty = rest[l + 1] - rest[l - 2];
    for (let i = 0; i < n; i++) {
      const f = i + off, a = i * 3;
      if (f >= n - 1) {
        const e = f - (n - 1);
        pos[a] = rest[l] + tx * e; pos[a + 1] = rest[l + 1] + ty * e; pos[a + 2] = 0;
      } else {
        const i0 = Math.floor(f), w = f - i0, b = i0 * 3;
        pos[a] = rest[b] + (rest[b + 3] - rest[b]) * w;
        pos[a + 1] = rest[b + 1] + (rest[b + 4] - rest[b + 1]) * w;
        pos[a + 2] = rest[b + 2] + (rest[b + 5] - rest[b + 2]) * w;
      }
      prev[a] = pos[a]; prev[a + 1] = pos[a + 1];
    }
    if (u >= 1) this.slide = null;
  }

  playIntro(i0, i1, from, dur = 2.2) {
    if (this.reduced) return;
    this.intro = { i0, i1, from, dur, t0: this.time };
    for (let i = i0; i < i1; i++) {
      const j = (i - i0) * 3;
      this.pos[i * 3] = this.prev[i * 3] = from[j];
      this.pos[i * 3 + 1] = this.prev[i * 3 + 1] = from[j + 1];
      this.pos[i * 3 + 2] = this.prev[i * 3 + 2] = from[j + 2];
    }
  }

  flick(i0, i1, speed = 240, amp = 16, width = 9) {
    if (this.reduced) return;
    this.flicks.push({ i0, i1, c: i0 - width * 2, speed, amp, width });
  }

  // ---------- size ----------
  resize(width, viewH) {
    this.w = width; this.viewH = viewH;
    this.h = viewH + this.margin * 2;
    this.applySize();
  }
  applySize() {
    const r = this.renderer;
    r.setPixelRatio(this.dpr);
    r.setSize(this.w, this.h, false);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
    const pw = Math.round(this.w * this.dpr), ph = Math.round(this.h * this.dpr);
    if (this.targets) Object.values(this.targets).forEach((t) => t.dispose());
    const hw = Math.ceil(pw / 2), hh = Math.ceil(ph / 2), qw = Math.ceil(pw / 6), qh = Math.ceil(ph / 6);
    this.targets = { raw: rt(hw, hh), ta: rt(hw, hh), tb: rt(hw, hh), wa: rt(qw, qh), wb: rt(qw, qh) };
    this.energy = 1;
  }

  scrollBy(dy) { this.scrollV = Math.max(-90, Math.min(90, dy)); this.energy = 1; }

  // ---------- pointer ----------
  pointerMove(x, y) {
    const p = this.pointer;
    if (!p.active) { p.px = x; p.py = y; }
    p.x = x; p.y = y; p.active = true;
    this.energy = 1;
  }
  pointerLeave() { this.pointer.active = false; }
  nearest(x, y, maxD) {
    let best = -1, bd = maxD * maxD;
    const pos = this.pos;
    for (let i = 2; i < this.n; i++) {
      const dx = pos[i * 3] - x, dy = pos[i * 3 + 1] - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  pointerDown(x, y) {
    const i = this.nearest(x, y, this.radius + 36);
    if (i < 0 || (this.lane && i >= this.lane.i0 - 4 && i <= this.lane.i1 + 4)) return false;
    this.grab = i;
    this.energy = 1;
    return true;
  }
  pointerUp() { this.grab = -1; }
  tap(x, y) {
    const pos = this.pos, prev = this.prev, r = 120;
    for (let i = 2; i < this.n; i++) {
      const dx = pos[i * 3] - x, dy = pos[i * 3 + 1] - y, d = Math.hypot(dx, dy);
      if (d < r && d > 0.01) {
        const f = (1 - d / r) ** 2 * 9;
        prev[i * 3] -= (dx / d) * f; prev[i * 3 + 1] -= (dy / d) * f;
      }
    }
    this.energy = 1;
  }

  // ---------- simulation ----------
  step(top, bottom) {
    if (this.slide) { this.applySlide(); return 1; }
    const n = this.n, pos = this.pos, prev = this.prev, rest = this.rest, kw = this.kw;
    const R = this.radius, sp = this.spacing, t = this.time;
    const p = this.pointer;
    const lane = this.lane, pulse = this.lanePulse;
    const intro = this.intro;
    let introOn = false;
    if (intro) { introOn = t - intro.t0 < intro.dur + 1.6; if (!introOn) this.intro = null; }
    const pvx = p.x - p.px, pvy = p.y - p.py;
    const push = R + 20;
    let moved = 0;

    // release weights around a grabbed node so the line can run freely through the hand
    const g = this.grab;
    for (let i = 0; i < n; i++) {
      let target = 1;
      if (g >= 0) { const q = Math.min(1, Math.max(0, (Math.abs(i - g) - 24) / 150)); target = q * q * (3 - 2 * q); }
      kw[i] += (target - kw[i]) * (g >= 0 ? 0.2 : 0.012);
    }

    for (let i = 2; i < n; i++) {
      const a = i * 3;
      const ry = rest[a + 1];
      if (ry < top || ry > bottom) {
        if (g < 0 && !introOn) { pos[a] = prev[a] = rest[a]; pos[a + 1] = prev[a + 1] = ry; pos[a + 2] = rest[a + 2]; }
        if (!(introOn && i < intro.i1)) continue;
      }
      let tx = rest[a], ty = ry, tz = rest[a + 2], k = 0.022 * kw[i];
      if (introOn && i >= intro.i0 && i < intro.i1) {
        const j = (i - intro.i0) * 3;
        const u = (i - intro.i0) / (intro.i1 - intro.i0);
        let m = (t - intro.t0 - u * intro.dur * 0.55) / (intro.dur * 0.6);
        m = m < 0 ? 0 : m > 1 ? 1 : m;
        m = 1 - (1 - m) ** 3;
        tx = intro.from[j] + (tx - intro.from[j]) * m;
        ty = intro.from[j + 1] + (ty - intro.from[j + 1]) * m;
        tz = intro.from[j + 2] + (tz - intro.from[j + 2]) * m;
        k = 0.05;
      }
      if (lane && i >= lane.i0 && i <= lane.i1) {
        k = 0.4;
        if (pulse) { const q = (rest[a] - pulse.x) / pulse.w; ty -= pulse.amp * Math.exp(-q * q); tz += pulse.amp * 0.25 * Math.exp(-q * q); }
      }
      for (let f = 0; f < this.flicks.length; f++) {
        const fl = this.flicks[f];
        if (i < fl.i0 || i > fl.i1) continue;
        const q = (i - fl.c) / fl.width;
        if (q > -3 && q < 3) {
          const i2 = Math.min(n - 1, i + 1) * 3, i1 = Math.max(0, i - 1) * 3;
          const dx = rest[i2] - rest[i1], dy = rest[i2 + 1] - rest[i1 + 1], l = Math.hypot(dx, dy) || 1;
          const edge = Math.min(1, (i - fl.i0) / 30, (fl.i1 - i) / 30);
          const w = fl.amp * Math.exp(-q * q) * Math.max(0, edge);
          tx += (-dy / l) * w; ty += (dx / l) * w; k = Math.max(k, 0.12);
        }
      }
      let x = pos[a], y = pos[a + 1];
      const vx = (x - prev[a]) * 0.905, vy = (y - prev[a + 1]) * 0.905;
      prev[a] = x; prev[a + 1] = y;
      x += vx + (tx - x) * k;
      y += vy + (ty - y) * k + this.scrollV * 0.016 * kw[i];
      if (i === g) {
        // the hand cannot pull the line further than it reaches from the snap
        let hx = p.x, hy = p.y;
        const ox = pos[3], oy = pos[4], reach = (g - 1) * sp * 0.97, hd = Math.hypot(hx - ox, hy - oy);
        if (hd > reach) { hx = ox + (hx - ox) / hd * reach; hy = oy + (hy - oy) / hd * reach; }
        x += (hx - x) * 0.5; y += (hy - y) * 0.5;
        tz = rest[a + 2] + R * 2.6;
      } else if (g >= 0) {
        tz += R * 2.6 * Math.max(0, 1 - Math.abs(i - g) / 60) ** 2;
      }
      if (p.active && g < 0) {
        const dx = x - p.x, dy = y - p.y, d2 = dx * dx + dy * dy;
        if (d2 < push * push && d2 > 0.0001) {
          const d = Math.sqrt(d2), o = (push - d) * 0.42;
          x += (dx / d) * o + pvx * 0.06; y += (dy / d) * o + pvy * 0.06;
        }
      }
      pos[a] = x; pos[a + 1] = y;
      pos[a + 2] += (tz - pos[a + 2]) * 0.14;
      moved += Math.abs(x - prev[a]) + Math.abs(y - prev[a + 1]);
    }

    // keep the line a line: neighbour distance, two passes
    for (let it = 0; it < 2; it++) {
      for (let i = 1; i < n - 1; i++) {
        const a = i * 3, b = a + 3;
        const ry = rest[a + 1];
        if ((ry < top || ry > bottom) && !introOn && g < 0) continue;
        const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1];
        const d = Math.hypot(dx, dy) || 1e-6;
        const corr = (d - sp) / d;
        const wa = i < 2 || i === g ? 0 : 1, wb = i + 1 === g ? 0 : 1, ws = wa + wb;
        if (!ws) continue;
        pos[a] += dx * corr * (wa / ws); pos[a + 1] += dy * corr * (wa / ws);
        pos[b] -= dx * corr * (wb / ws); pos[b + 1] -= dy * corr * (wb / ws);
      }
    }
    // the hand is round: ease the fold where the line is held
    if (g >= 0) {
      const lo = Math.max(3, g - 20), hi = Math.min(n - 2, g + 20);
      for (let it = 0; it < 12; it++) {
        for (let i = lo + (it & 1); i <= hi; i += 2) {
          const q = i * 3, d = Math.abs(i - g);
          const w = d <= 7 ? 0.5 : 0.5 * (1 - (d - 7) / 13);
          pos[q] += ((pos[q - 3] + pos[q + 3]) * 0.5 - pos[q]) * w;
          pos[q + 1] += ((pos[q - 2] + pos[q + 4]) * 0.5 - pos[q + 1]) * w;
        }
      }
    }
    // bending: smooth the displacement from the rest shape so pushes read as curves, not kinks
    const l0 = this.lane ? this.lane.i0 - 2 : -1, l1 = this.lane ? this.lane.i1 + 2 : -1;
    for (let it = 0; it < 2; it++) {
      for (let i = 2; i < n - 1; i++) {
        if (i === g || (i >= l0 && i <= l1)) continue;
        const a = i * 3, ry = rest[a + 1];
        if (ry < top || ry > bottom) continue;
        pos[a] += ((pos[a - 3] - rest[a - 3] + pos[a + 3] - rest[a + 3]) * 0.5 - (pos[a] - rest[a])) * 0.3;
        pos[a + 1] += ((pos[a - 2] - rest[a - 2] + pos[a + 4] - rest[a + 4]) * 0.5 - (pos[a + 1] - rest[a + 1])) * 0.3;
      }
    }
    p.px = p.x; p.py = p.y;
    for (let f = this.flicks.length - 1; f >= 0; f--) {
      const fl = this.flicks[f];
      fl.c += fl.speed * STEP;
      if (fl.c > fl.i1 + fl.width * 3) this.flicks.splice(f, 1);
    }
    return moved;
  }

  writeCenters() {
    const n = this.n, pos = this.pos, out = this.centerData, sp = this.spacing, R = this.radius;
    let o = 0;
    for (let i = 0; i < n - 1; i++) {
      const i0 = Math.max(0, i - 1) * 3, i1 = i * 3, i2 = (i + 1) * 3, i3 = Math.min(n - 1, i + 2) * 3;
      for (let s = 0; s < SUB; s++) {
        const u = s / SUB, u2 = u * u, u3 = u2 * u;
        const b0 = -0.5 * u3 + u2 - 0.5 * u, b1 = 1.5 * u3 - 2.5 * u2 + 1, b2 = -1.5 * u3 + 2 * u2 + 0.5 * u, b3 = 0.5 * u3 - 0.5 * u2;
        out[o++] = b0 * pos[i0] + b1 * pos[i1] + b2 * pos[i2] + b3 * pos[i3];
        out[o++] = -(b0 * pos[i0 + 1] + b1 * pos[i1 + 1] + b2 * pos[i2 + 1] + b3 * pos[i3 + 1]);
        out[o++] = R + b0 * pos[i0 + 2] + b1 * pos[i1 + 2] + b2 * pos[i2 + 2] + b3 * pos[i3 + 2];
        out[o++] = (i + u) * sp;
      }
    }
    const l = (n - 1) * 3;
    out[o++] = pos[l]; out[o++] = -pos[l + 1]; out[o++] = R + pos[l + 2]; out[o++] = (n - 1) * sp;
    this.centerTex.needsUpdate = true;
  }

  // ---------- frame ----------
  // scrollY: page scroll; dt: seconds since last frame; tilt: pointer in -1..1 viewport space
  frame(scrollY, docH, dt, tilt) {
    if (!this.ready) return;
    const t0 = performance.now();
    const top = Math.max(0, Math.min(scrollY - this.margin, docH - this.h));
    if (top !== this.top) { this.top = top; this.canvas.style.transform = `translate3d(0,${top}px,0)`; this.energy = 1; }
    const simTop = scrollY - this.viewH * 0.6, simBottom = scrollY + this.viewH * 1.6;

    if (!this.frozen) {
      this.acc = Math.min(this.acc + dt, 0.05);
      const busy = this.energy > 0.002 || this.intro || this.slide || this.flicks.length || this.lanePulse || this.grab >= 0;
      if (busy) {
        let moved = 0;
        while (this.acc >= STEP) { this.time += STEP; moved = this.step(simTop, simBottom); this.acc -= STEP; }
        this.energy = Math.max(this.energy * 0.9, Math.min(1, moved * 0.02));
      } else {
        this.time += this.acc; this.acc = 0;
      }
      this.scrollV *= 0.6;
    }
    if (this.tiltX === undefined) { this.tiltX = 0; this.tiltY = 0; }
    const hy = -this.hardware.position.y;
    const heroSeen = !this.reduced && this.hardwareLocal && hy > top - 300 && hy < top + this.h + 300;
    const lit = this.energy > 0.002 || this.intro || this.slide || this.flicks.length || this.lanePulse || this.grab >= 0 || heroSeen;
    if (!lit && !this.forceRender) return;
    this.forceRender = false;
    this.writeCenters();

    // tag catches the light as the pointer moves
    if (this.tagPivot) {
      this.placeHardware(this.frozen ? 0 : dt);
      const tx = tilt ? tilt.x : 0, ty = tilt ? tilt.y : 0;
      this.tiltX += (ty * 0.07 - 0.03 - this.tiltX) * 0.08;
      this.tiltY += (tx * 0.1 - 0.03 - this.tiltY) * 0.08;
      const idle = this.reduced ? 0 : Math.sin(this.time * 0.7) * 0.035;
      this.tagPivot.rotation.set(0.1 + this.tiltX + idle, this.tiltY + idle * 0.6, this.tagBase);
      this.hardware.rotation.set(this.tiltX * 0.25, this.tiltY * 0.25, this.hwAng);
    }
    if (this.spliceMesh && this.spliceNode != null) {
      const i = this.spliceNode, pos = this.pos;
      const ang = Math.atan2(-(pos[(i + 1) * 3 + 1] - pos[(i - 1) * 3 + 1]), pos[(i + 1) * 3] - pos[(i - 1) * 3]);
      this.handle.position.set(pos[i * 3], -pos[i * 3 + 1], this.radius + pos[i * 3 + 2] * 0.5);
      this.handle.rotation.z = ang;
    }
    this.scene.updateMatrixWorld(true);
    for (const grp of [this.hardwareShadow, this.handleShadow]) {
      for (const s of grp.children) s.matrixWorld.copy(s.userData.src.matrixWorld);
    }

    const cam = this.camera;
    cam.left = 0; cam.right = this.w; cam.top = -top; cam.bottom = -(top + this.h);
    cam.updateProjectionMatrix();

    const r = this.renderer, T = this.targets, q = this.quad;
    r.setRenderTarget(T.raw); r.setClearColor(0x000000, 0); r.clear();
    r.render(this.shadowScene, cam);
    const blur = (src, dst, sx, sy) => {
      this.blurMat.uniforms.uTex.value = src.texture;
      this.blurMat.uniforms.uStep.value.set(sx / src.width, sy / src.height);
      q.material = this.blurMat;
      r.setRenderTarget(dst); r.clear(); r.render(this.quadScene, this.quadCam);
    };
    const tb = Math.max(0.6, this.radius * 0.11 * this.dpr);
    blur(T.raw, T.ta, tb, 0); blur(T.ta, T.tb, 0, tb);
    blur(T.tb, T.wa, 1.6, 0); blur(T.wa, T.wb, 0, 1.6);
    blur(T.wb, T.wa, 1.3, 0); blur(T.wa, T.wb, 0, 1.3);

    r.setRenderTarget(null); r.clear();
    this.composeMat.uniforms.uTight.value = T.tb.texture;
    this.composeMat.uniforms.uWide.value = T.wb.texture;
    q.material = this.composeMat;
    r.render(this.quadScene, this.quadCam);
    r.render(this.scene, cam);

    // adapt resolution if frames run long
    const ms = performance.now() - t0;
    this.frameMs += (ms - this.frameMs) * 0.1;
    if (dt > 0.024) this.slow++; else this.slow = Math.max(0, this.slow - 1);
    if (this.slow > 45 && this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.25); this.slow = 0; this.applySize(); }
  }

}

// leather sleeve: straight barrel, rolled lips, two stitch ridges
function sleeveProfile(y0, y1, r) {
  const pts = [], N = 56;
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = y0 + (y1 - y0) * t;
    const end = Math.min(t, 1 - t) * (y1 - y0);
    const lip = Math.exp(-(((end - 2.2) / 1.5) ** 2)) * 0.9;
    const stitch = Math.exp(-(((end - 6.5) / 0.7) ** 2)) * 0.35;
    const cap = Math.sqrt(Math.min(1, end / 1.6));
    pts.push(new THREE.Vector2((r + lip + stitch) * (0.5 + 0.5 * cap) + 0.001, y));
  }
  return pts;
}

// ---------- helpers shared with the page ----------

// Catmull-Rom through sparse control points [x, y], then resample at even spacing.
export function resample(ctrl, spacing) {
  const dense = [];
  const P = (i) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.ceil(len / 3));
    for (let s = 0; s < steps; s++) {
      const u = s / steps, u2 = u * u, u3 = u2 * u;
      const b0 = -0.5 * u3 + u2 - 0.5 * u, b1 = 1.5 * u3 - 2.5 * u2 + 1, b2 = -1.5 * u3 + 2 * u2 + 0.5 * u, b3 = 0.5 * u3 - 0.5 * u2;
      dense.push([b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0], b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1]]);
    }
  }
  dense.push(ctrl[ctrl.length - 1]);
  const out = [dense[0][0], dense[0][1]];
  let need = spacing, px = dense[0][0], py = dense[0][1];
  for (let i = 1; i < dense.length; i++) {
    let dx = dense[i][0] - px, dy = dense[i][1] - py, d = Math.hypot(dx, dy);
    while (d >= need) {
      px += (dx / d) * need; py += (dy / d) * need;
      out.push(px, py);
      dx = dense[i][0] - px; dy = dense[i][1] - py; d = Math.hypot(dx, dy);
      need = spacing;
    }
    need -= d; px = dense[i][0]; py = dense[i][1];
  }
  return out; // flat [x, y, x, y, ...]
}

// Where the line crosses itself, lift the later pass over the earlier one.
export function liftCrossings(xy, spacing, radius) {
  const n = xy.length / 2;
  const lift = new Float32Array(n);
  const cell = radius * 2.2, grid = new Map();
  const key = (cx, cy) => cx * 73856093 ^ cy * 19349663;
  const gap = Math.ceil((radius * 7) / spacing);
  for (let i = 0; i < n; i++) {
    const x = xy[i * 2], y = xy[i * 2 + 1], cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    let best = 0;
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const list = grid.get(key(cx + ox, cy + oy));
      if (!list) continue;
      for (const j of list) {
        if (i - j < gap) continue;
        const d = Math.hypot(xy[j * 2] - x, xy[j * 2 + 1] - y);
        if (d < radius * 2.05) best = Math.max(best, lift[j] + radius * 1.9 * Math.min(1, (radius * 2.05 - d) / (radius * 0.9)));
      }
    }
    lift[i] = best;
    const k = key(cx, cy);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  // widen each lift into a smooth ramp along the line
  const m = Math.ceil((radius * 6) / spacing), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let k = -m; k <= m; k++) {
      const j = i + k;
      if (j < 0 || j >= n || lift[j] === 0) continue;
      v = Math.max(v, lift[j] * (0.5 + 0.5 * Math.cos((Math.PI * k) / m)));
    }
    out[i] = v;
  }
  return out;
}

// Engraved brass tag: height field drawn in 2D, turned into colour, normal and roughness maps.
export function makeTagTextures(size = 1024) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const u = size / 85.6; // px per tag unit
  g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
  g.filter = 'blur(1.6px)';
  g.strokeStyle = '#1c1c1c'; g.fillStyle = '#1c1c1c';
  g.lineWidth = 0.55 * u; g.beginPath(); g.arc(size / 2, size / 2, 38.4 * u, 0, 7); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = `600 ${5.2 * u}px "Instrument Sans", sans-serif`;
  try { g.letterSpacing = `${1.9 * u}px`; } catch {}
  g.fillText('CANINE', size / 2 + 0.9 * u, size / 2 - 5.5 * u);
  try { g.letterSpacing = '0px'; } catch {}
  g.font = `italic 420 ${19.5 * u}px "Fraunces", Georgia, serif`;
  g.fillText('Clarity', size / 2, size / 2 + 12.2 * u);
  g.lineWidth = 0.4 * u; g.beginPath(); g.moveTo(size / 2 - 13 * u, size / 2 + 19.5 * u); g.lineTo(size / 2 + 13 * u, size / 2 + 19.5 * u); g.stroke();
  g.filter = 'none';
  // hole for the split ring, at the top
  const hx = size / 2, hy = size / 2 - 33 * u;
  g.fillStyle = '#000'; g.beginPath(); g.arc(hx, hy, 3.5 * u, 0, 7); g.fill();
  const src = g.getImageData(0, 0, size, size).data;
  const H = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) H[i] = src[i * 4] / 255;

  const col = new ImageData(size, size), nor = new ImageData(size, size), rgh = new ImageData(size, size);
  const at = (x, y) => H[Math.max(0, Math.min(size - 1, y)) * size + Math.max(0, Math.min(size - 1, x))];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = i * 4;
    const rx = x - size / 2, ry = y - size / 2, rr = Math.hypot(rx, ry);
    const hole = Math.hypot(x - hx, y - hy) < 3.5 * u;
    const brush = Math.sin(rr * 2.9 + Math.sin(rr * 0.13) * 2.5) * 0.0011 + Math.sin(rr * 5.3 + 1.3) * 0.0007;
    const bx = (rx / (rr + 0.001)) * brush * 110, by = (ry / (rr + 0.001)) * brush * 110;
    let nx = -(at(x + 1, y) - at(x - 1, y)) * 3.2 - bx;
    let ny = (at(x, y + 1) - at(x, y - 1)) * 3.2 + by;
    const l = Math.hypot(nx, ny, 1);
    nor.data[o] = (nx / l * 0.5 + 0.5) * 255; nor.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; nor.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; nor.data[o + 3] = 255;
    const cut = 1 - Math.min(1, Math.max(0, (0.5 - H[i]) / 0.36)); // 1 = face, 0 = engraved
    const k = hole ? 0.03 : 0.22 + 0.78 * cut;
    col.data[o] = 218 * k; col.data[o + 1] = 179 * k; col.data[o + 2] = 94 * k; col.data[o + 3] = 255;
    rgh.data[o] = 0; rgh.data[o + 1] = 255 * (hole ? 1 : 0.7 - 0.45 * cut); rgh.data[o + 2] = 0; rgh.data[o + 3] = 255;
  }
  const tex = (img, srgb) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    cv.getContext('2d').putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8; t.generateMipmaps = true;
    return t;
  };
  return { map: tex(col, true), normal: tex(nor, false), rough: tex(rgh, false) };
}
