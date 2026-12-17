const REC = 32;                       // bytes per record, see splatcache.py
const ROW = 1024;                     // splats per texture row (3 texels each)

const VS = `#version 300 es
precision highp float; precision highp int; precision highp usampler2D;
uniform usampler2D u_tex;
uniform mat4 u_view;                  // world -> OpenCV camera
uniform vec4 u_K;                     // fx fy cx cy in canvas pixels
uniform vec2 u_size;                  // canvas pixels
in vec2 a_pos;                        // quad corner in [-2, 2]
in uint a_idx;                        // splat index (sorted, front to back)
out vec4 v_col; out vec2 v_pos;
void main() {
  int i = int(a_idx);
  ivec2 b = ivec2((i % ${ROW}) * 3, i / ${ROW});
  uvec4 t0 = texelFetch(u_tex, b, 0), t1 = texelFetch(u_tex, b + ivec2(1, 0), 0), t2 = texelFetch(u_tex, b + ivec2(2, 0), 0);
  vec4 cam = u_view * vec4(uintBitsToFloat(t0.xyz), 1.0);
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (cam.z < 0.01) return;
  float z = cam.z;
  vec2 c = vec2(u_K.x * cam.x / z + u_K.z, u_K.y * cam.y / z + u_K.w);
  vec2 ndc = vec2(2.0 * c.x / u_size.x - 1.0, 1.0 - 2.0 * c.y / u_size.y);
  if (abs(ndc.x) > 1.3 || abs(ndc.y) > 1.3) return;
  vec4 a = uintBitsToFloat(t1); vec2 d = uintBitsToFloat(t2.xy);
  mat3 V = mat3(a.x, a.y, a.z, a.y, a.w, d.x, a.z, d.x, d.y);
  mat3 J = mat3(u_K.x / z, 0.0, -(u_K.x * cam.x) / (z * z), 0.0, u_K.y / z, -(u_K.y * cam.y) / (z * z), 0.0, 0.0, 0.0);
  mat3 T = transpose(mat3(u_view)) * J;
  mat3 cv = transpose(T) * V * T;
  float eps = max(0.08,0.3 * (u_size.x/1008.0) * (u_size.x/1008.0));
  float xx = cv[0][0] + eps, yy = cv[1][1] + eps, xy = cv[0][1];
  float mid = 0.5 * (xx + yy), rad = length(vec2(0.5 * (xx - yy), xy));
  float l1 = mid + rad, l2 = max(mid - rad, 0.1);
  if (l1 < 0.05) return;
  vec2 dir = abs(xy) < 1e-9 && xx >= yy ? vec2(1.0, 0.0) : normalize(vec2(xy, l1 - xx));
  vec2 major = min(sqrt(2.0 * l1), 2048.0) * dir, minor = min(sqrt(2.0 * l2), 2048.0) * vec2(dir.y, -dir.x);
  uint cc = t2.z;
  v_col = vec4(float(cc & 255u), float((cc >> 8) & 255u), float((cc >> 16) & 255u), float(cc >> 24)) / 255.0;
  v_pos = a_pos;
  vec2 off = a_pos.x * major + a_pos.y * minor;          // canvas pixels, y down
  gl_Position = vec4(ndc + vec2(2.0 * off.x / u_size.x, -2.0 * off.y / u_size.y), 0.0, 1.0);
}`;
const FS = `#version 300 es
precision highp float;
in vec4 v_col; in vec2 v_pos; out vec4 o;
void main() {
  float A = -dot(v_pos, v_pos);
  if (A < -4.0) discard;
  float B = exp(A) * v_col.a;
  o = vec4(B * v_col.rgb, B);
}`;

const SORT_WORKER = `
let pos=null,n=0,z,key;
onmessage = (e) => {
  const m = e.data;
  if (m.pos) { pos = m.pos; n=m.n; z=new Float32Array(n);key=new Uint16Array(n);return; }
  if (!pos || !n) { postMessage({ idx: new Uint32Array(0), n: 0, id: m.id }); return; }
  const v=m.view;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const d = v[2] * pos[3 * i] + v[6] * pos[3 * i + 1] + v[10] * pos[3 * i + 2] + v[14];
    if(d<=0.009){z[i]=-1;continue}
    const x=v[0]*pos[3*i]+v[4]*pos[3*i+1]+v[8]*pos[3*i+2]+v[12];
    const y=v[1]*pos[3*i]+v[5]*pos[3*i+1]+v[9]*pos[3*i+2]+v[13];
    if(Math.abs(x)>1.55*d || Math.abs(y)>1.1*d){z[i]=-1;continue}
    z[i] = d; if (d > 0) { if (d < lo) lo = d; if (d > hi) hi = d; }
  }
  const B=65536,cnt=new Uint32Array(B);
  const sc = hi > lo ? (B - 1) / (hi - lo) : 0;
  let k = 0;
  for (let i = 0; i < n; i++) { if (z[i] <= 0) { key[i] = 65535; continue; } key[i] = ((z[i] - lo) * sc) | 0; cnt[key[i]]++; k++; }
  for (let i = 1; i < B; i++) cnt[i] += cnt[i - 1];
  const out = new Uint32Array(k), st = new Uint32Array(B);
  st.set(cnt.subarray(0, B - 1), 1);
  for (let i = 0; i < n; i++) if (z[i] > 0) out[st[key[i]]++] = i;
  postMessage({ idx: out, n: k, id: m.id }, [out.buffer]);
};`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("shader: " + gl.getShaderInfoLog(s));
  return s;
}

class SplatView {
  constructor(el, rig) {
    this.el=el; this.rig=rig;
    this.cv = document.createElement("canvas");
    
    for (const c of [this.cv]) Object.assign(c.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block" });
    
    el.append(this.cv);
    const gl = this.gl = this.cv.getContext("webgl2", { antialias: false, premultipliedAlpha: true, alpha: true });
    if (!gl) throw new Error("浏览器不支持 WebGL2");
    const pr = this.prog = gl.createProgram();
    gl.attachShader(pr, compile(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error("link: " + gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    this.u = Object.fromEntries(["u_tex", "u_view", "u_K", "u_size"].map((k) => [k, gl.getUniformLocation(pr, k)]));
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const qb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-2, -2, 2, -2, 2, 2, -2, 2]), gl.STATIC_DRAW);
    const ap = gl.getAttribLocation(pr, "a_pos");
    gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
    this.ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ib);
    const ai = gl.getAttribLocation(pr, "a_idx");
    gl.enableVertexAttribArray(ai); gl.vertexAttribIPointer(ai, 1, gl.UNSIGNED_INT, 0, 0); gl.vertexAttribDivisor(ai, 1);
    const eb = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    this.drawN = 0; this.texN = 0;
    this.worker = new Worker(URL.createObjectURL(new Blob([SORT_WORKER], { type: "text/javascript" })));
    this.sortBusy = false; this.sortDirty = true; this.sortId = 0;
    this.worker.onmessage = (e) => {
      this.sortBusy = false;
      if (e.data.id !== this.dataId) { this.sortDirty = true; this.kick(); return; }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ib);
      gl.bufferData(gl.ARRAY_BUFFER, e.data.idx, gl.DYNAMIC_DRAW);
      this.drawN = e.data.n;
      this.rig.repaint();
      if (this.sortDirty) this.kick();
    };

    gl.bindTexture(gl.TEXTURE_2D,this.tex)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
    this.resize()
    new ResizeObserver(()=>this.resize()).observe(el)
    this.cv.addEventListener('webglcontextlost',()=>rig.error('显存上下文丢失，请刷新重试'))
  }
  resize(){
    const rect=this.el.getBoundingClientRect(),ratio=Math.min(2,devicePixelRatio||1)
    if(!rect.width)return
    this.cv.width=Math.round(rect.width*ratio)
    this.cv.height=Math.round(rect.height*ratio)
    this.rig.repaint()
  }
  viewCV(){ return this.rig.view }
  K(){
    const {fx,fy,cx,cy}=this.rig
    const w=this.cv.width,h=this.cv.height,S=Math.max(w,1.5*h);return [fx*S,fy*S/1.5,w/2+(cx-.5)*S,h/2+(cy-.5)*S/1.5]
  }
  resort(){this.sortDirty=true;this.kick()}
  setData(buf, n, id, info) {
    const gl = this.gl;
    if (id !== this.dataId) {
      this.dataId = id; this.texN = 0; this.drawN = 0;
      if (info) {
        const b = info.bbox; this.diag = b ? Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]) || 2 * this.extent : 2 * this.extent;
      }
      this.total = info?.n || n;
      const rows = Math.max(1, Math.ceil(this.total / ROW));
      this.texData = new Uint32Array(rows * ROW * 3 * 4);
      this.pos = new Float32Array(this.total * 3);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32UI, ROW * 3, rows, 0, gl.RGBA_INTEGER, gl.UNSIGNED_INT, this.texData);
      if(rows>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw Error("显卡纹理尺寸不足");
    }
    if (n <= this.texN) return;
    const f = new Float32Array(buf, 0, (n * REC) >> 2), u8 = new Uint8Array(buf, 0, n * REC);
    const td = this.texData, tf = new Float32Array(td.buffer);
    for (let i = this.texN; i < n; i++) {
      const o = i * 8, b = i * 12;              // 8 floats per record; 12 uint32 per splat in the texture
      const x = f[o], y = f[o + 1], z = f[o + 2], sx = f[o + 3], sy = f[o + 4], sz = f[o + 5];
      const qw = (u8[i * REC + 28] - 128) / 128, qx = (u8[i * REC + 29] - 128) / 128,
        qy = (u8[i * REC + 30] - 128) / 128, qz = (u8[i * REC + 31] - 128) / 128;
      const ql = Math.hypot(qw, qx, qy, qz) || 1, w = qw / ql, a = qx / ql, bq = qy / ql, c = qz / ql;
      // M = R * S, Sigma = M M^T
      const r00 = 1 - 2 * (bq * bq + c * c), r01 = 2 * (a * bq - w * c), r02 = 2 * (a * c + w * bq);
      const r10 = 2 * (a * bq + w * c), r11 = 1 - 2 * (a * a + c * c), r12 = 2 * (bq * c - w * a);
      const r20 = 2 * (a * c - w * bq), r21 = 2 * (bq * c + w * a), r22 = 1 - 2 * (a * a + bq * bq);
      const m00 = r00 * sx, m01 = r01 * sy, m02 = r02 * sz, m10 = r10 * sx, m11 = r11 * sy, m12 = r12 * sz,
        m20 = r20 * sx, m21 = r21 * sy, m22 = r22 * sz;
      tf[b] = x; tf[b + 1] = y; tf[b + 2] = z;
      tf[b + 4] = m00 * m00 + m01 * m01 + m02 * m02;      // xx
      tf[b + 5] = m00 * m10 + m01 * m11 + m02 * m12;      // xy
      tf[b + 6] = m00 * m20 + m01 * m21 + m02 * m22;      // xz
      tf[b + 7] = m10 * m10 + m11 * m11 + m12 * m12;      // yy
      tf[b + 8] = m10 * m20 + m11 * m21 + m12 * m22;      // yz
      tf[b + 9] = m20 * m20 + m21 * m21 + m22 * m22;      // zz
      td[b + 10] = u8[i * REC + 24] | (u8[i * REC + 25] << 8) | (u8[i * REC + 26] << 16) | (u8[i * REC + 27] << 24);
      this.pos[3 * i] = x; this.pos[3 * i + 1] = y; this.pos[3 * i + 2] = z;
    }
    const r0 = Math.floor(this.texN / ROW), r1 = Math.ceil(n / ROW);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r0, ROW * 3, r1 - r0, gl.RGBA_INTEGER, gl.UNSIGNED_INT,
      td.subarray(r0 * ROW * 12, r1 * ROW * 12));
    this.texN = n;
    this.worker.postMessage({pos:this.pos,n},[this.pos.buffer])
    this.pos=null;this.texData=null
    if(gl.getError()!==gl.NO_ERROR)throw Error("高斯上传失败")
    this.sortDirty = true; this.kick();
  }



  kick() {
    if (this.sortBusy || !this.sortDirty || !this.texN) return;
    this.sortBusy = true; this.sortDirty = false;
    this.worker.postMessage({ view: this.viewCV(), id: this.dataId });
  }

  draw() {
      const gl = this.gl;
      gl.viewport(0, 0, this.cv.width, this.cv.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (this.drawN && this.dataId != null) {
        gl.useProgram(this.prog);
        gl.bindVertexArray(this.vao);
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.ONE_MINUS_DST_ALPHA, gl.ONE, gl.ONE_MINUS_DST_ALPHA, gl.ONE);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
        gl.uniform1i(this.u.u_tex, 0);
        gl.uniformMatrix4fv(this.u.u_view, false, this.viewCV());
        gl.uniform4fv(this.u.u_K, this.K());
        gl.uniform2f(this.u.u_size, this.cv.width, this.cv.height);
        gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, this.drawN);
      }
  }
}
