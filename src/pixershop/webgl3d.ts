/* Lightweight WebGL 3D product viewer engine preserved from pixershop-v13.html */

interface Mat {
  c: number[];
  met: number;
  rou: number;
  e: number[];
}

interface Mats {
  dark: Mat;
  white: Mat;
  nA: Mat;
  nB: Mat;
  logo: Mat;
  setNeon: (a2: string, b2: string) => void;
}

interface Geo {
  p: Float32Array;
  n: Float32Array;
  i: Uint16Array;
  b: { p: WebGLBuffer | null; n: WebGLBuffer | null; i: WebGLBuffer | null } | null;
}

function M4(): Float32Array {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function mul(a: Float32Array, b: Float32Array): Float32Array {
  const o = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
      o[i * 4 + j] = s;
    }
  }
  return o;
}

function rx(a: number): Float32Array {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}

function ry(a: number): Float32Array {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}

function rz(a: number): Float32Array {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function hex(c: string | number): number[] {
  const n = typeof c === 'string' ? parseInt(c.replace('#', ''), 16) : c;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function nmat(m: Float32Array): Float32Array {
  const a00 = m[0], a10 = m[1], a20 = m[2];
  const a01 = m[4], a11 = m[5], a21 = m[6];
  const a02 = m[8], a12 = m[9], a22 = m[10];
  const C = [
    [a11 * a22 - a12 * a21, -(a10 * a22 - a12 * a20), a10 * a21 - a11 * a20],
    [-(a01 * a22 - a02 * a21), a00 * a22 - a02 * a20, -(a00 * a21 - a01 * a20)],
    [a01 * a12 - a02 * a11, -(a00 * a12 - a02 * a10), a00 * a11 - a01 * a10],
  ];
  const o = new Float32Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[c * 3 + r] = C[r][c];
  return o;
}

function geo(P: number[], N: number[], I: number[]): Geo {
  return { p: new Float32Array(P), n: new Float32Array(N), i: new Uint16Array(I), b: null };
}

const G = {
  box(w: number, h: number, d: number): Geo {
    const x = w / 2, y = h / 2, z = d / 2, P: number[] = [], N: number[] = [], I: number[] = [];
    const faces = [
      [[0, 0, 1], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]],
      [[0, 0, -1], [x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]],
      [[1, 0, 0], [x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]],
      [[-1, 0, 0], [-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]],
      [[0, 1, 0], [-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]],
      [[0, -1, 0], [-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]],
    ];
    faces.forEach((f, fi) => {
      for (let k = 1; k < 5; k++) {
        P.push(f[k][0], f[k][1], f[k][2]);
        N.push(f[0][0], f[0][1], f[0][2]);
      }
      const b = fi * 4;
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    return geo(P, N, I);
  },
  sph(r: number, ws: number, hs: number): Geo {
    const P: number[] = [], N: number[] = [], I: number[] = [];
    for (let y = 0; y <= hs; y++) {
      const v = y / hs, sv = Math.sin(v * Math.PI), cvv = Math.cos(v * Math.PI);
      for (let x = 0; x <= ws; x++) {
        const u = (x / ws) * Math.PI * 2, nx = -Math.cos(u) * sv, nz = Math.sin(u) * sv;
        P.push(nx * r, cvv * r, nz * r);
        N.push(nx, cvv, nz);
      }
    }
    for (let y = 0; y < hs; y++) {
      for (let x = 0; x < ws; x++) {
        const a = y * (ws + 1) + x, b = a + ws + 1;
        I.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return geo(P, N, I);
  },
  cyl(rt: number, rb: number, h: number, seg: number): Geo {
    const P: number[] = [], N: number[] = [], I: number[] = [], hh = h / 2;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      P.push(c * rt, hh, s * rt, c * rb, -hh, s * rb);
      N.push(c, 0, s, c, 0, s);
    }
    for (let i = 0; i < seg; i++) {
      const k = i * 2;
      I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    [[hh, rt, 1], [-hh, rb, -1]].forEach((cp) => {
      const base = P.length / 3;
      P.push(0, cp[0], 0);
      N.push(0, cp[2], 0);
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        P.push(Math.cos(a) * cp[1], cp[0], Math.sin(a) * cp[1]);
        N.push(0, cp[2], 0);
      }
      for (let j = 0; j < seg; j++) I.push(base, base + 1 + j, base + 2 + j);
    });
    return geo(P, N, I);
  },
  tor(R: number, r: number, rs: number, ts: number, arc: number): Geo {
    const P: number[] = [], N: number[] = [], I: number[] = [];
    for (let j = 0; j <= rs; j++) {
      const v = (j / rs) * Math.PI * 2, cvv = Math.cos(v), svv = Math.sin(v);
      for (let i = 0; i <= ts; i++) {
        const u = (i / ts) * arc, cu = Math.cos(u), su = Math.sin(u);
        P.push((R + r * cvv) * cu, (R + r * cvv) * su, r * svv);
        N.push(cvv * cu, cvv * su, svv);
      }
    }
    for (let j = 0; j < rs; j++) {
      for (let i = 0; i < ts; i++) {
        const a = j * (ts + 1) + i, b = a + ts + 1;
        I.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    return geo(P, N, I);
  },
};

class Node {
  p: number[] = [0, 0, 0];
  r: number[] = [0, 0, 0];
  s: number[] = [1, 1, 1];
  k: Node[] = [];
  vis = true;
  g: Geo | null;
  m: Mat | null;

  constructor(g: Geo | null = null, m: Mat | null = null) {
    this.g = g;
    this.m = m;
  }

  add(n: Node): Node {
    this.k.push(n);
    return n;
  }

  local(): Float32Array {
    const R = mul(rx(this.r[0]), mul(ry(this.r[1]), rz(this.r[2])));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 4 + j] *= this.s[i];
    R[12] = this.p[0];
    R[13] = this.p[1];
    R[14] = this.p[2];
    return R;
  }
}

const VS =
  'attribute vec3 aP;attribute vec3 aN;uniform mat4 uM;uniform mat4 uVP;uniform mat3 uNM;varying vec3 vN;varying vec3 vW;void main(){vec4 w=uM*vec4(aP,1.0);vW=w.xyz;vN=uNM*aN;gl_Position=uVP*w;}';
const FS =
  '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n' +
  'varying vec3 vN;varying vec3 vW;uniform vec3 uCol;uniform vec3 uEm;uniform float uMet;uniform float uRou;uniform vec3 uAmb;uniform vec3 uPP[2];uniform vec3 uPC[2];uniform vec3 uDD;uniform vec3 uDC;uniform vec3 uCam;' +
  'void main(){vec3 n=normalize(vN);vec3 v=normalize(uCam-vW);if(dot(n,v)<0.0)n=-n;vec3 diff=uAmb;vec3 spec=vec3(0.0);' +
  'float sh=mix(90.0,12.0,uRou);vec3 sc=mix(vec3(0.45),uCol*0.5+0.5,uMet)*mix(0.95,0.4,uRou);' +
  'for(int i=0;i<2;i++){vec3 d=uPP[i]-vW;float dist=length(d);vec3 l=d/dist;float at=clamp(1.0-dist/40.0,0.0,1.0);float nl=max(dot(n,l),0.0);diff+=uPC[i]*nl*at;vec3 h=normalize(l+v);spec+=uPC[i]*at*pow(max(dot(n,h),0.0),sh)*step(0.001,nl);}' +
  '{float nl=max(dot(n,uDD),0.0);diff+=uDC*nl;vec3 h=normalize(uDD+v);spec+=uDC*pow(max(dot(n,h),0.0),sh)*step(0.001,nl);}' +
  'vec3 base=uCol*(1.0-uMet*0.45);gl_FragColor=vec4(base*diff+spec*sc+uEm,1.0);}';

function createCtx(canvas: HTMLCanvasElement) {
  let gl: WebGLRenderingContext | null = null;
  const opts: WebGLContextAttributes = { antialias: true, alpha: true, premultipliedAlpha: true };
  try {
    gl = (canvas.getContext('webgl', opts) ||
      canvas.getContext('experimental-webgl', opts)) as WebGLRenderingContext | null;
  } catch {
    gl = null;
  }
  if (!gl) return null;
  const glCtx = gl;

  const bufs: (WebGLBuffer | null)[] = [];
  const progs: (WebGLProgram & { u?: Record<string, WebGLUniformLocation | null> })[] = [];

  function sh(t: number, s: string) {
    const h = glCtx.createShader(t)!;
    glCtx.shaderSource(h, s);
    glCtx.compileShader(h);
    if (!glCtx.getShaderParameter(h, glCtx.COMPILE_STATUS)) throw new Error('shader');
    return h;
  }

  function prog(vs: string, fs: string, attrs: string[]) {
    const p = glCtx.createProgram() as WebGLProgram & { u?: Record<string, WebGLUniformLocation | null> };
    glCtx.attachShader(p, sh(glCtx.VERTEX_SHADER, vs));
    glCtx.attachShader(p, sh(glCtx.FRAGMENT_SHADER, fs));
    attrs.forEach((a, i) => glCtx.bindAttribLocation(p, i, a));
    glCtx.linkProgram(p);
    if (!glCtx.getProgramParameter(p, glCtx.LINK_STATUS)) throw new Error('link');
    p.u = {};
    progs.push(p);
    return p;
  }

  function U(p: WebGLProgram & { u?: Record<string, WebGLUniformLocation | null> }, n: string) {
    if (!p.u) p.u = {};
    if (!(n in p.u)) p.u[n] = glCtx.getUniformLocation(p, n);
    return p.u[n];
  }

  function buf(data: ArrayBufferView, type: number) {
    const b = glCtx.createBuffer();
    glCtx.bindBuffer(type, b);
    glCtx.bufferData(type, data, glCtx.STATIC_DRAW);
    bufs.push(b);
    return b;
  }

  let mp: WebGLProgram & { u?: Record<string, WebGLUniformLocation | null> };
  try {
    mp = prog(VS, FS, ['aP', 'aN']);
  } catch {
    return null;
  }
  glCtx.enable(glCtx.DEPTH_TEST);

  return {
    render(
      root: Node,
      cam: { x: number; y: number; z: number; fov: number },
      L: { amb: number[]; p: { p: number[]; c: number[] }[]; d: { d: number[]; c: number[] } }
    ) {
      const W = canvas.width, H = canvas.height;
      if (!W || !H) return;
      glCtx.viewport(0, 0, W, H);
      glCtx.clearColor(0, 0, 0, 0);
      glCtx.clear(glCtx.COLOR_BUFFER_BIT | glCtx.DEPTH_BUFFER_BIT);
      const f = 1 / Math.tan((cam.fov * Math.PI) / 360), n = 0.1, fr = 100, a = W / H;
      const Pm = new Float32Array([
        f / a, 0, 0, 0,
        0, f, 0, 0,
        0, 0, (fr + n) / (n - fr), -1,
        0, 0, (2 * fr * n) / (n - fr), 0,
      ]);
      const V = M4();
      V[12] = -cam.x;
      V[13] = -cam.y;
      V[14] = -cam.z;
      const VP = mul(Pm, V);
      const meshes: [Node, Float32Array][] = [];
      (function walk(nd: Node, pm: Float32Array) {
        if (!nd.vis) return;
        const w = mul(pm, nd.local());
        if (nd.g) meshes.push([nd, w]);
        for (let i = 0; i < nd.k.length; i++) walk(nd.k[i], w);
      })(root, M4());

      glCtx.useProgram(mp);
      glCtx.disable(glCtx.BLEND);
      glCtx.uniformMatrix4fv(U(mp, 'uVP'), false, VP);
      glCtx.uniform3fv(U(mp, 'uAmb'), L.amb);
      glCtx.uniform3fv(U(mp, 'uPP'), new Float32Array(L.p[0].p.concat(L.p[1].p)));
      glCtx.uniform3fv(U(mp, 'uPC'), new Float32Array(L.p[0].c.concat(L.p[1].c)));
      glCtx.uniform3fv(U(mp, 'uDD'), L.d.d);
      glCtx.uniform3fv(U(mp, 'uDC'), L.d.c);
      glCtx.uniform3f(U(mp, 'uCam'), cam.x, cam.y, cam.z);

      meshes.forEach(([nd, w]) => {
        const g = nd.g!;
        const m = nd.m!;
        if (!g.b) {
          g.b = {
            p: buf(g.p, glCtx.ARRAY_BUFFER),
            n: buf(g.n, glCtx.ARRAY_BUFFER),
            i: buf(g.i, glCtx.ELEMENT_ARRAY_BUFFER),
          };
        }
        glCtx.bindBuffer(glCtx.ARRAY_BUFFER, g.b.p);
        glCtx.enableVertexAttribArray(0);
        glCtx.vertexAttribPointer(0, 3, glCtx.FLOAT, false, 0, 0);
        glCtx.bindBuffer(glCtx.ARRAY_BUFFER, g.b.n);
        glCtx.enableVertexAttribArray(1);
        glCtx.vertexAttribPointer(1, 3, glCtx.FLOAT, false, 0, 0);
        glCtx.bindBuffer(glCtx.ELEMENT_ARRAY_BUFFER, g.b.i);
        glCtx.uniformMatrix4fv(U(mp, 'uM'), false, w);
        glCtx.uniformMatrix3fv(U(mp, 'uNM'), false, nmat(w));
        glCtx.uniform3fv(U(mp, 'uCol'), m.c);
        glCtx.uniform3fv(U(mp, 'uEm'), m.e);
        glCtx.uniform1f(U(mp, 'uMet'), m.met);
        glCtx.uniform1f(U(mp, 'uRou'), m.rou);
        glCtx.drawElements(glCtx.TRIANGLES, g.i.length, glCtx.UNSIGNED_SHORT, 0);
      });
    },
    dispose() {
      bufs.forEach((b) => glCtx.deleteBuffer(b));
      progs.forEach((p) => glCtx.deleteProgram(p));
      try {
        const e = glCtx.getExtension('WEBGL_lose_context');
        if (e) e.loseContext();
      } catch {
        // ignore
      }
    },
  };
}

function mat(c: string | number, met: number, rou: number, em?: string | number | null, ei = 0): Mat {
  return {
    c: hex(c),
    met,
    rou,
    e: em == null ? [0, 0, 0] : hex(em).map((x) => x * ei),
  };
}

function mats(a: string, b: string, darkTint?: number | null, whiteTint?: number | null): Mats {
  return {
    dark: mat(darkTint == null ? 0x15152b : darkTint, 0.7, 0.3),
    white: mat(whiteTint == null ? 0xf2f2ff : whiteTint, 0.2, 0.25),
    nA: mat(a, 0.1, 0.5, a, 1.4),
    nB: mat(b, 0.1, 0.5, b, 1.4),
    logo: mat(a, 0.6, 0.25, a, 0.7),
    setNeon(a2: string, b2: string) {
      this.nA.c = hex(a2);
      this.nA.e = hex(a2).map((x) => x * 1.4);
      this.nB.c = hex(b2);
      this.nB.e = hex(b2).map((x) => x * 1.4);
      this.logo.c = hex(a2);
      this.logo.e = hex(a2).map((x) => x * 0.7);
    },
  };
}

function N(g: Geo | null, m: Mat | null, x = 0, y = 0, z = 0): Node {
  const n = new Node(g, m);
  n.p = [x, y, z];
  return n;
}

function buildModel(type: string, T: Mats): Node {
  const g = new Node();
  const PI = Math.PI;
  if (type === 'headset') {
    g.add(N(G.tor(1.35, 0.11, 16, 48, PI), T.dark));
    g.add(N(G.tor(1.35, 0.04, 8, 48, PI), T.nA, 0, 0, 0.1));
    [-1, 1].forEach((s) => {
      const cup = g.add(N(G.cyl(0.55, 0.55, 0.42, 32), T.dark, s * 1.38, 0, 0));
      cup.r[2] = PI / 2;
      const ring = g.add(N(G.tor(0.5, 0.05, 12, 32, PI * 2), T.nB, s * 1.6, 0, 0));
      ring.r[1] = PI / 2;
    });
  } else if (type === 'mouse') {
    const body = g.add(N(G.sph(0.7, 28, 20), T.dark));
    body.s = [0.9, 0.55, 1.4];
    g.add(N(G.box(0.1, 0.12, 0.3), T.nB, 0, 0.36, -0.35));
    g.add(N(G.box(0.05, 0.05, 0.9), T.nA, 0, 0.38, 0.3));
  } else if (type === 'keyboard') {
    g.add(N(G.box(3, 0.18, 1.15), T.dark));
    const kg = G.box(0.2, 0.1, 0.2);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 12; j++) {
        g.add(N(kg, (i + j) % 7 === 0 ? T.nA : T.white, -1.25 + j * 0.23, 0.14, -0.4 + i * 0.27));
      }
    }
  } else if (type === 'earbuds') {
    const cs = g.add(N(G.sph(0.9, 28, 20), T.white, 0, -0.55, 0));
    cs.s = [1.05, 0.6, 0.7];
    g.add(N(G.sph(0.07, 10, 8), T.nB, 0, -0.45, 0.5));
    [-1, 1].forEach((s) => {
      const bd = g.add(new Node());
      bd.p = [s * 0.45, 0.75, 0];
      bd.r[2] = -s * 0.35;
      bd.add(N(G.sph(0.32, 20, 14), T.white));
      bd.add(N(G.cyl(0.09, 0.08, 0.85, 16), T.white, 0, -0.55, 0));
    });
  } else if (type === 'box') {
    g.add(N(G.box(2, 1.4, 1.4), T.dark));
    g.add(N(G.box(2.05, 0.22, 1.45), T.nA));
    g.add(N(G.box(0.22, 1.45, 1.45), T.nA));
  } else if (type === 'logo') {
    g.add(N(G.box(0.55, 3.2, 0.55), T.logo));
    const bowl = g.add(N(G.tor(0.85, 0.27, 12, 28, PI), T.logo, 0, 0.75, 0));
    bowl.r[2] = -PI / 2;
  }
  return g;
}

function normVec(v: number[]): number[] {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

function buildLights(a: string, b: string) {
  const sc = (c: string, k: number) => hex(c).map((x) => x * k);
  return {
    amb: [0.36, 0.3, 0.6],
    p: [
      { p: [-6, 4, 6], c: sc(a, 1.7) },
      { p: [6, -2, 6], c: sc(b, 1.7) },
    ],
    d: { d: normVec([0, 6, 8]), c: [0.5, 0.5, 0.5] },
  };
}

let activeViewer: { stop: () => void } | null = null;

export function stopViewer(): void {
  if (activeViewer) {
    activeViewer.stop();
    activeViewer = null;
  }
}

const FIT: Record<string, [number, number, number]> = {
  headset: [1.35, 0, 0.2],
  mouse: [2.3, 0, 0.6],
  keyboard: [1.25, 0, 0.65],
  earbuds: [1.5, 0.35, 0.15],
  box: [1.5, 0, 0.35],
  logo: [1.1, 0, 0.1],
};

export function startViewer(
  type: string,
  tint: number | null,
  themeColors: [string, string]
): boolean {
  const cv = document.getElementById('v3c') as HTMLCanvasElement | null;
  if (!cv) return false;
  const C = createCtx(cv);
  if (!C) return false;
  const ctx = C;

  const T = mats(
    themeColors[0],
    themeColors[1],
    type === 'earbuds' ? null : tint,
    type === 'earbuds' ? tint : null
  );
  const root = new Node();
  const piv = root.add(new Node());
  const mdl = piv.add(buildModel(type, T));
  const ft = FIT[type] || [1.2, 0, 0.2];
  const L = buildLights(themeColors[0], themeColors[1]);
  mdl.s = [ft[0], ft[0], ft[0]];
  mdl.p = [0, ft[1], 0];

  const cam = { x: 0, y: 0, z: 9, fov: 40 };
  let alive = true, raf = 0, yaw = 0.6, pitch = ft[2], drag = false, lx = 0, ly = 0;

  function size() {
    if (!cv) return;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(2, Math.round(cv.clientWidth * d));
    cv.height = Math.max(2, Math.round(cv.clientHeight * d));
  }

  size();
  window.addEventListener('resize', size);

  const down = (e: PointerEvent) => {
    drag = true;
    lx = e.clientX;
    ly = e.clientY;
    try {
      cv.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    yaw += (e.clientX - lx) * 0.012;
    pitch = Math.max(-1.3, Math.min(1.3, pitch + (e.clientY - ly) * 0.01));
    lx = e.clientX;
    ly = e.clientY;
  };
  const up = () => {
    drag = false;
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    cam.z = Math.max(5, Math.min(14, cam.z + (e.deltaY > 0 ? 0.5 : -0.5)));
  };

  cv.addEventListener('pointerdown', down);
  cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', wheel, { passive: false });

  function frame() {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (!drag) yaw += 0.011;
    piv.r[0] = pitch;
    piv.r[1] = yaw;
    ctx.render(root, cam, L);
  }
  frame();

  activeViewer = {
    stop() {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', size);
      ctx.dispose();
    },
  };
  return true;
}
