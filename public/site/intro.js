// Pembuka 3D: kartu undangan kertas muncul, diremas menjadi bola, lalu berubah menjadi undangan digital di HP.
import * as THREE from '/vendor/three.module.min.js';

const gsap = window.gsap;
const site = window.__site;
const intro = document.getElementById('intro');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function finishWithoutIntro() {
  intro.remove();
  gsap && gsap.set('.phone-tilt', { opacity: 1 });
  site && site.heroIn(true);
}

function webglOk() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

if (!gsap || !site || reduce || !webglOk()) {
  if (!reduce) finishWithoutIntro(); else intro.remove();
} else {
  run().catch(err => { console.error(err); finishWithoutIntro(); });
}

/* ---------- Tekstur kartu: kertas katun dengan cetak foil ---------- */
function paperBase(ctx, w, h, tint) {
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, w, h);
  // serat dan bintik kertas
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.9;
  }
  ctx.putImageData(img, 0, 0);
  ctx.globalAlpha = 0.06;
  for (let i = 0; i < 700; i++) {
    ctx.strokeStyle = Math.random() < 0.5 ? '#8a7558' : '#ffffff';
    ctx.lineWidth = Math.random() * 1.2 + 0.3;
    const x = Math.random() * w, y = Math.random() * h, a = Math.random() * Math.PI, l = Math.random() * 24 + 6;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 4, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function sprig(ctx, cx, cy, s, flip) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(flip ? -s : s, s);
  ctx.strokeStyle = '#A6875A'; ctx.fillStyle = '#A6875A'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(40, -6, 90, -4, 140, -22); ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const t = 20 + i * 20, y = -2 - i * 3.2;
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(t, y); ctx.rotate(side * 0.7 - 0.15);
      ctx.beginPath(); ctx.ellipse(10, 0, 11, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }
  ctx.restore();
}

function spaced(ctx, text, x, y, spacing) {
  const chars = text.split('');
  const total = chars.reduce((s, c) => s + ctx.measureText(c).width, 0) + spacing * (chars.length - 1);
  let cx = x - total / 2;
  ctx.textAlign = 'left';
  for (const c of chars) { ctx.fillText(c, cx, y); cx += ctx.measureText(c).width + spacing; }
  ctx.textAlign = 'center';
}

function frontTexture() {
  const w = 1024, h = 1434;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  paperBase(ctx, w, h, '#F6F1E8');
  // bingkai foil ganda
  ctx.strokeStyle = '#A6875A';
  ctx.lineWidth = 3; ctx.strokeRect(56, 56, w - 112, h - 112);
  ctx.lineWidth = 1.2; ctx.strokeRect(72, 72, w - 144, h - 144);
  // sudut hias
  for (const [x, y, sx, sy] of [[72, 72, 1, 1], [w - 72, 72, -1, 1], [72, h - 72, 1, -1], [w - 72, h - 72, -1, -1]]) {
    ctx.beginPath(); ctx.arc(x + sx * 28, y + sy * 28, 10, 0, Math.PI * 2); ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  sprig(ctx, w / 2 + 8, 250, 1.1, false);
  sprig(ctx, w / 2 - 8, 250, 1.1, true);

  ctx.fillStyle = '#8A7A66';
  ctx.font = '600 26px Manrope, sans-serif';
  spaced(ctx, 'THE WEDDING OF', w / 2, 380, 9);

  ctx.fillStyle = '#2E2722';
  ctx.font = '600 156px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Raka', w / 2, 560);
  ctx.fillStyle = '#A6875A';
  ctx.font = '500 96px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('&', w / 2, 660);
  ctx.fillStyle = '#2E2722';
  ctx.font = '600 156px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Sinta', w / 2, 800);

  ctx.strokeStyle = '#A6875A'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(w / 2 - 120, 870); ctx.lineTo(w / 2 + 120, 870); ctx.stroke();
  ctx.beginPath(); ctx.arc(w / 2, 870, 5, 0, Math.PI * 2); ctx.fillStyle = '#A6875A'; ctx.fill();

  ctx.fillStyle = '#4E463F';
  ctx.font = '500 34px Manrope, sans-serif';
  spaced(ctx, 'MINGGU · 14 · 02 · 2027', w / 2, 950, 4);
  ctx.font = '400 28px Manrope, sans-serif';
  ctx.fillStyle = '#6E655C';
  ctx.fillText('Gedung Serbaguna Melati, Malang', w / 2, 1000);

  ctx.font = '400 26px Manrope, sans-serif';
  ctx.fillText('Kepada Yth. Bapak/Ibu/Saudara/i', w / 2, 1160);
  ctx.setLineDash([3, 9]); ctx.strokeStyle = '#8A7A66'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(w / 2 - 230, 1240); ctx.lineTo(w / 2 + 230, 1240); ctx.stroke();
  ctx.setLineDash([]);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function backTexture() {
  const w = 512, h = 717;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  paperBase(ctx, w, h, '#F1EADF');
  ctx.strokeStyle = 'rgba(166,135,90,0.6)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(w / 2, h / 2, 28, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(166,135,90,0.7)'; ctx.font = '600 28px "Cormorant Garamond", serif'; ctx.textAlign = 'center';
  ctx.fillText('R & S', w / 2, h / 2 + 9);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- Shader remasan ---------- */
const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+10.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 105.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const DISPLACE = /* glsl */`
  vec3 transformed = vec3(position);
  vec2 puv = position.xy / uSize + 0.5;
  float c = uC;
  // kerutan: lipatan besar + punggung lipatan tajam
  float w1 = snoise(vec3(position.xy * 1.9, uSeed));
  float w2 = 1.0 - abs(snoise(vec3(position.xy * 4.6, uSeed + 3.1)));
  float w3 = 1.0 - abs(snoise(vec3(position.xy * 10.0, uSeed + 7.7)));
  float early = smoothstep(0.0, 0.5, c);
  transformed.z += (w1 * 0.16 + w2 * 0.10 + w3 * 0.035) * early;
  // tepi melengkung ke dalam seperti digenggam
  float edge = length(position.xy / (uSize * 0.5));
  transformed.z += edge * edge * 0.22 * early;
  transformed.xy *= 1.0 - 0.28 * early;
  // menuju bola kertas
  float th = puv.x * 6.2831853 + w1 * 0.6;
  float ph = puv.y * 3.1415926;
  vec3 sph = vec3(sin(ph) * cos(th), -cos(ph), sin(ph) * sin(th));
  float rad = 0.36 + 0.07 * snoise(sph * 2.2 + uSeed) + 0.05 * (1.0 - abs(snoise(sph * 5.5 + uSeed + 2.0)));
  sph *= rad;
  float k = smoothstep(0.25, 1.0, c);
  transformed = mix(transformed, sph, k);
  // getaran remasan di tengah proses
  float mid = sin(3.1415926 * c);
  transformed += vec3(snoise(position * 3.7 + uSeed), snoise(position * 3.7 + uSeed + 9.0), snoise(position * 3.7 + uSeed + 17.0)) * 0.07 * mid;
`;

function crumpleMaterial(map, side, uniforms) {
  const m = new THREE.MeshStandardMaterial({ map, side, roughness: 0.92, metalness: 0, flatShading: true });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'uniform float uC; uniform float uSeed; uniform vec2 uSize;\n' + NOISE + '\n' + shader.vertexShader
      .replace('#include <begin_vertex>', DISPLACE);
  };
  return m;
}

/* ---------- Jalankan ---------- */
async function run() {
  const root = document.documentElement;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);
  root.style.overflow = 'hidden';
  gsap.set('.nav-wrap', { opacity: 0 });

  // tunggu huruf agar teks di kartu tidak memakai huruf cadangan
  await Promise.race([
    Promise.all([document.fonts.load('600 156px "Cormorant Garamond"'), document.fonts.load('600 26px Manrope')]),
    new Promise(r => setTimeout(r, 1500)),
  ]).catch(() => {});

  const canvas = document.getElementById('introCanvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd6ccbd, 1.35));
  const key = new THREE.DirectionalLight(0xfffaf2, 2.2); key.position.set(-1.6, 2.2, 3); scene.add(key);
  const fill = new THREE.DirectionalLight(0xe8eef5, 0.7); fill.position.set(2, -1, 2); scene.add(fill);

  const W = 1.4, H = 1.96;
  const geo = new THREE.PlaneGeometry(W, H, 110, 154);
  const uniforms = { uC: { value: 0 }, uSeed: { value: Math.random() * 10 }, uSize: { value: new THREE.Vector2(W, H) } };
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, crumpleMaterial(frontTexture(), THREE.FrontSide, uniforms)));
  group.add(new THREE.Mesh(geo, crumpleMaterial(backTexture(), THREE.BackSide, uniforms)));
  scene.add(group);

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const t = Math.tan(THREE.MathUtils.degToRad(15));
    const byH = (H / 0.6) / (2 * t);
    const byW = (W / 0.78) / (2 * t * camera.aspect);
    camera.position.set(0, 0.05, Math.max(byH, byW));
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  // kursor menggerakkan kartu sedikit
  const mouse = { x: 0, y: 0 }, look = { x: 0, y: 0 };
  const onMove = e => { mouse.x = e.clientX / window.innerWidth - 0.5; mouse.y = e.clientY / window.innerHeight - 0.5; };
  window.addEventListener('pointermove', onMove, { passive: true });

  const state = { rx: 0.55, ry: -0.6, rz: 0.06, y: -0.5, s: 0.86, spin: 0, shake: 0 };
  let running = true;
  const clock = new THREE.Clock();
  (function loop() {
    if (!running) return;
    const t = clock.getElapsedTime();
    look.x += (mouse.x - look.x) * 0.06; look.y += (mouse.y - look.y) * 0.06;
    const calm = 1 - uniforms.uC.value;
    group.rotation.set(
      state.rx + Math.sin(t * 0.9) * 0.03 * calm + look.y * 0.25 * calm,
      state.ry + state.spin + Math.sin(t * 0.7) * 0.05 * calm + look.x * 0.35 * calm,
      state.rz + state.spin * 0.4
    );
    group.position.set((Math.random() - 0.5) * state.shake, state.y + Math.sin(t * 1.1) * 0.02 * calm + (Math.random() - 0.5) * state.shake, 0);
    group.scale.setScalar(state.s);
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  })();

  // posisi awal HP: di tengah layar, kecil (akan "lahir" dari bola kertas)
  const phone = document.querySelector('.phone-tilt');
  const r = phone.getBoundingClientRect();
  const dx = window.innerWidth / 2 - (r.left + r.width / 2);
  const dy = window.innerHeight / 2 - (r.top + r.height / 2);
  gsap.set(phone, { x: dx, y: dy, scale: 0.15, opacity: 0, rotationY: 0, rotationX: 0 });

  const l1 = document.getElementById('introLine1'), l2 = document.getElementById('introLine2');
  const shadow = document.getElementById('introShadow');
  gsap.set(canvas, { opacity: 0 }); gsap.set(l1, { y: 12 });

  const tl = gsap.timeline({ onComplete: done });
  tl.to(state, { y: 0, rx: 0.1, ry: -0.14, rz: 0.02, s: 1, duration: 1.4, ease: 'power3.out' }, 0)
    .to(canvas, { opacity: 1, duration: 0.6, ease: 'power2.out' }, 0)
    .to(shadow, { opacity: 1, duration: 1.2 }, 0.3)
    .to(l1, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 0.7)
    .addLabel('crumple', 2.6)
    .to(l1, { opacity: 0, y: -12, duration: 0.4, ease: 'power2.in' }, 'crumple')
    .to(uniforms.uC, { value: 1, duration: 1.5, ease: 'power2.inOut' }, 'crumple')
    .to(state, { spin: 1.6, rx: 0.5, s: 0.92, duration: 1.5, ease: 'power2.inOut' }, 'crumple')
    .to(state, { shake: 0.012, duration: 0.3, yoyo: true, repeat: 3, ease: 'sine.inOut' }, 'crumple+=0.2')
    .to(shadow, { scaleX: 0.4, opacity: 0.6, duration: 1.5, ease: 'power2.inOut' }, 'crumple')
    .addLabel('pop', 'crumple+=1.75')
    // bola mengecil, HP muncul dari titik yang sama
    .to(state, { s: 0.0001, spin: 3.2, duration: 0.45, ease: 'back.in(2)' }, 'pop')
    .to(shadow, { opacity: 0, duration: 0.3 }, 'pop')
    .add(() => site.loadFrame(), 'pop')
    .to(intro, { backgroundColor: 'rgba(247,243,238,0)', duration: 0.6, ease: 'power2.out' }, 'pop+=0.3')
    .to(phone, { opacity: 1, scale: 1, duration: 0.9, ease: 'back.out(1.3)' }, 'pop+=0.35')
    .to(l2, { opacity: 1, duration: 0.6, ease: 'power2.out' }, 'pop+=0.5')
    .addLabel('dock', 'pop+=1.9')
    .to(l2, { opacity: 0, duration: 0.4, ease: 'power2.in' }, 'dock')
    .to(phone, { x: 0, y: 0, duration: 1.1, ease: 'expo.inOut' }, 'dock')
    .to('.nav-wrap', { opacity: 1, duration: 0.6, ease: 'power2.out' }, 'dock+=0.6')
    .add(() => site.heroIn(true), 'dock+=0.5');

  function done() {
    running = false;
    window.removeEventListener('resize', resize);
    window.removeEventListener('pointermove', onMove);
    root.style.overflow = '';
    intro.classList.add('is-done');
    gsap.to(intro, { opacity: 0, duration: 0.3, onComplete: () => { intro.remove(); renderer.dispose(); geo.dispose(); } });
    gsap.set(phone, { clearProps: 'x,y,scale' });
    gsap.set('.nav-wrap', { opacity: 1 });
    site.heroIn(true);
    window.ScrollTrigger && window.ScrollTrigger.refresh();
  }

  // klik kartu: langsung diremas; tombol Lewati: selesai seketika
  intro.addEventListener('click', e => {
    if (e.target.closest('#introSkip')) return;
    if (tl.time() < tl.labels.crumple) tl.seek('crumple');
  });
  document.getElementById('introSkip').addEventListener('click', () => { tl.progress(1); });
  document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { document.removeEventListener('keydown', esc); tl.progress(1); } });
}
