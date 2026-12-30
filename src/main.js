import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
gsap.registerPlugin(ScrollTrigger);

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

const FLAVOURS = [
  { id: 'guava', name: 'Ultra Vice Guava', taste: 'Ripe guava, zero sugar and light.', caf: 150, int: 'High', price: 1.99, c: '#5fd6c4' },
  { id: 'locarb', name: 'Lo-Carb', taste: 'The classic Monster taste with fewer carbs and calories.', caf: 160, int: 'High', price: 1.99, c: '#3fb6ff' },
  { id: 'green', name: 'Monster Energy', taste: 'The original green can: sweet, tart and big.', caf: 160, int: 'High', price: 2.19, c: '#95d600' },
  { id: 'white', name: 'Ultra White', taste: 'The first Ultra: light, refreshing citrus and zero sugar.', caf: 150, int: 'High', price: 1.99, c: '#d6dde3' },
  { id: 'rosa', name: 'Ultra Rosá', taste: 'Pink grapefruit and a floral finish, zero sugar.', caf: 150, int: 'High', price: 1.99, c: '#ff5a7a' },
];
const PACKS = { single: { name: 'Single can', price: 1.99 }, four: { name: '4-pack', price: 6.99 }, twelve: { name: '12-pack', price: 18.99 } };
let flav = FLAVOURS[2];

/* ---------- three.js can ---------- */
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
camera.position.set(0, 0, 10);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const can = new THREE.Group();
const pivot = new THREE.Group();
pivot.add(can); scene.add(pivot);

// aluminium body: lathe profile (radius, y)
const R = .92, H = 4.5;
const prof = [[0, -H / 2 + .12], [.72, -H / 2 + .1], [.86, -H / 2], [.96, -H / 2 + .08], [R, -H / 2 + .35], [R, H / 2 - .45], [.92, H / 2 - .18], [.84, H / 2 - .06], [.86, H / 2], [.8, H / 2 + .02], [.78, H / 2 - .04], [0, H / 2 - .04]]
  .map(([x, y]) => new THREE.Vector2(x, y));
const metal = new THREE.MeshStandardMaterial({ color: 0xd9d9d9, metalness: 1, roughness: .22 });
can.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 96), metal));
// ring pull
const tab = new THREE.Mesh(new THREE.TorusGeometry(.22, .045, 12, 40), metal);
tab.rotation.x = Math.PI / 2; tab.position.set(0, H / 2 - .02, .25); tab.scale.set(1, 1.5, 1); can.add(tab);

const loader = new THREE.TextureLoader();
const tex = {};
const loadTex = f => tex[f.id] || (tex[f.id] = loader.load(`/img/label-${f.id}.jpg`, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); }));
const labelMat = new THREE.MeshStandardMaterial({ map: loadTex(flav), metalness: .35, roughness: .35 });
// label wraps the whole body, bottom bevel to shoulder, hugging the lathe profile
const body = [[.96, -H / 2 + .08], [R, -H / 2 + .35], [R, H / 2 - .45], [.92, H / 2 - .18], [.84, H / 2 - .06]];
const rAt = y => { for (let i = 1; i < body.length; i++) { const [r0, y0] = body[i - 1], [r1, y1] = body[i]; if (y <= y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return body.at(-1)[0]; };
const y0 = -H / 2 + .1, y1 = H / 2 - .08;
const labelProf = Array.from({ length: 80 }, (_, i) => { const y = y0 + (y1 - y0) * i / 79; return new THREE.Vector2(rAt(y) + .006, y); });
labelMat.side = THREE.DoubleSide;
const label = new THREE.Mesh(new THREE.LatheGeometry(labelProf, 128), labelMat);
label.rotation.y = -Math.PI / 2; can.add(label);
FLAVOURS.forEach(loadTex);

const key = new THREE.PointLight(0x95d600, 40, 20); key.position.set(-3, 1, 3); scene.add(key);
const rim = new THREE.PointLight(0xffffff, 30, 20); rim.position.set(3, 3, -2); scene.add(rim);
scene.add(new THREE.AmbientLight(0xffffff, .3));

// sparks
const N = 160, sp = new Float32Array(N * 3);
for (let i = 0; i < N; i++) { sp[i * 3] = (Math.random() - .5) * 8; sp[i * 3 + 1] = (Math.random() - .5) * 6; sp[i * 3 + 2] = (Math.random() - .5) * 4 - 1; }
const sparkGeo = new THREE.BufferGeometry(); sparkGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
const sparkMat = new THREE.PointsMaterial({ color: 0x95d600, size: .04, transparent: true, opacity: .7 });
const sparks = new THREE.Points(sparkGeo, sparkMat); scene.add(sparks);

// scroll state: x/y in world units, tilt, scale. Each section owns a pose; the can is in that pose when the section reaches the top.
const st = { x: 0, y: 0, tilt: 0, s: 1, spin: 0 };
const SECS = ['.hero', '#why', '#story', '#flavours', '#shop'].map(s => document.querySelector(s));
const POSES = [
  { x: 0, y: 0, tilt: 0, s: 1 },        // hero: centre
  { x: 2.4, y: 0, tilt: -.2, s: 1 },    // why: text left, can right
  { x: -2.4, y: -.2, tilt: .2, s: .9 },  // story: can left, text right
  { x: 2.3, y: 0, tilt: -.15, s: 1.05 },// flavours: card left, can right
  { x: 0, y: 2.5, tilt: 0, s: 0 },      // shop: can leaves so packs stay clear
];
const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
const pose = () => {
  const tops = SECS.map((s, k) => s.getBoundingClientRect().top + scrollY - (k ? 120 : 0));
  let i = 0; while (i < tops.length - 1 && tops[i + 1] <= scrollY) i++;
  const p = POSES[i], q = POSES[Math.min(i + 1, POSES.length - 1)];
  const t = i === tops.length - 1 ? 0 : ease(Math.min(1, Math.max(0, (scrollY - tops[i]) / (tops[i + 1] - tops[i]))));
  for (const k of ['x', 'y', 'tilt', 's']) st[k] = p[k] + (q[k] - p[k]) * t;
  st.spin = t * Math.PI * 2 * (i % 2 ? -1 : 1); // one turn per section, alternating direction; whole turns at rest
  heroW = Math.max(0, 1 - scrollY / innerHeight);
};
let heroW = 1;
// drag to spin in the hero: inertia, then it settles on the nearest full turn so the claw ends up front
const drag = { on: false, x: 0, v: 0, a: 0 }, flip = { v: 0 };
const heroEl = document.querySelector('.hero');
heroEl.addEventListener('pointerdown', e => { if (e.target.closest('a,button')) return; drag.on = true; drag.x = e.clientX; drag.v = 0; heroEl.setPointerCapture(e.pointerId); heroEl.classList.add('grab'); });
heroEl.addEventListener('pointermove', e => { if (!drag.on) return; const dx = e.clientX - drag.x; drag.x = e.clientX; drag.v = dx * .012; drag.a += drag.v; });
const endDrag = () => { drag.on = false; heroEl.classList.remove('grab'); };
heroEl.addEventListener('pointerup', endDrag); heroEl.addEventListener('pointercancel', endDrag);
let mobile = false, desk = 1, xk = 1, heroY = 1.45, heroS = .5;
const WPP = 2 * 10 * Math.tan(THREE.MathUtils.degToRad(17.5)); // world units visible top to bottom at the can's depth
const size = () => {
  const w = innerWidth, h = innerHeight, a = w / h;
  renderer.setSize(w, h, false); camera.aspect = a; camera.updateProjectionMatrix();
  mobile = w < 900;
  // short laptop screens: smaller can and less sideways travel so it never covers the hero text
  desk = Math.min(1, Math.max(.72, (a - 1) * 1.1 + .4)); xk = Math.min(1, a / 1.6);
  if (mobile) {
    const top = Math.min(...['.hero-txt', '.hero-pick'].map(s => $(s).getBoundingClientRect().top + scrollY));
    const navH = $('.nav').offsetHeight, room = top - navH - 24, px = WPP / h;
    heroS = Math.min(.8, Math.max(.35, room * px / 4.7));
    heroY = (h / 2 - (navH + top) / 2) * px;
  }
};
addEventListener('resize', size); size();
document.fonts.ready.then(size);

const mouse = { x: 0, y: 0 };
addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; }, { passive: true });

const clock = new THREE.Clock();
let auto = 0;
const tick = () => {
  const t = clock.getElapsedTime();
  pose();
  auto += reduce ? 0 : .35 * (1 / 60);
  const hw = Math.min(1, heroW);
  const mx = mobile ? 0 : st.x * xk, my = mobile ? heroY * hw + 1.2 * (1 - hw) + st.y * .2 : st.y;
  const sc = st.s * (mobile ? heroS * hw + .45 * (1 - hw) : desk);
  pivot.visible = pivot.scale.x > .02;
  pivot.position.x += (mx - pivot.position.x) * .08;
  pivot.position.y += ((my + (reduce ? 0 : Math.sin(t * 1.2) * .08)) - pivot.position.y) * .08;
  pivot.scale.setScalar(pivot.scale.x + (sc - pivot.scale.x) * .08);
  pivot.rotation.z += (st.tilt + mouse.x * -.1 - pivot.rotation.z) * .06;
  pivot.rotation.x += (mouse.y * .15 - pivot.rotation.x) * .06;
  if (!drag.on) { drag.a += drag.v; drag.v *= .94; if (Math.abs(drag.v) < .004) { const goal = Math.round(drag.a / (Math.PI * 2)) * Math.PI * 2; drag.a += (goal - drag.a) * .07; } }
  const look = mouse.x * .7 * heroW; // hero: the can turns a little toward the cursor
  can.rotation.y = st.spin + drag.a + flip.v + look + (reduce ? 0 : Math.sin(t * .6) * .18 * (1 - heroW * .6));
  sparks.rotation.y = t * .03; sparks.position.y = (t * .05) % 1;
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
};
tick();

gsap.to('.huge', { yPercent: -40, opacity: 0, scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
if (!reduce) {
  gsap.from('.huge', { yPercent: 30, opacity: 0, duration: 1.2, ease: 'power3.out' });
  gsap.from('.hero-txt > *', { y: 30, opacity: 0, duration: .9, stagger: .1, delay: .3, ease: 'power3.out' });
  gsap.from(pivot.position, { y: -6, duration: 1.6, ease: 'power3.out' });
  // reveals and counters on IntersectionObserver: no stale trigger positions after fonts load
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; io.unobserve(e.target);
    const el = e.target; el.classList.add('in');
    if (el.dataset.n) { const o = { v: 0 }; gsap.to(o, { v: +el.dataset.n, duration: 1.4, ease: 'power2.out', onUpdate: () => el.textContent = Math.round(o.v) }); }
  }), { rootMargin: '0px 0px -10% 0px' });
  $$('.facts li, .story-txt > *, .flav-card, .pack').forEach(el => { el.classList.add('rv'); io.observe(el); });
  $$('.facts b').forEach(b => io.observe(b));
}
// tickers: drift on their own, speed up with scroll velocity
const tickers = $$('.ticker .tk-in').map((el, i) => ({ el, x: 0, dir: i % 2 ? 1 : -1 }));
let lastY = scrollY, vel = 0;
const glowEl = document.documentElement;
const loop = () => {
  vel += (Math.abs(scrollY - lastY) - vel) * .1; lastY = scrollY;
  if (!reduce) tickers.forEach(tk => { const w = tk.el.scrollWidth / 2; tk.x = (tk.x + tk.dir * (.6 + vel * .25)) % w; tk.el.style.transform = 'translate3d(' + (tk.dir < 0 ? tk.x : tk.x - w) + 'px,0,0)'; });
  // timeline line fills as it passes the middle of the screen
  const yr = $('.years').getBoundingClientRect();
  $('.years').style.setProperty('--p', Math.min(1, Math.max(0, (innerHeight * .6 - yr.top) / yr.height)).toFixed(3));
  requestAnimationFrame(loop);
};
loop();
// background glow follows the cursor
addEventListener('pointermove', e => { glowEl.style.setProperty('--gx', (e.clientX / innerWidth * 100).toFixed(1) + '%'); glowEl.style.setProperty('--gy', (e.clientY / innerHeight * 100).toFixed(1) + '%'); }, { passive: true });
// spotlight on cards
$$('.pack, .flav-card, .facts li').forEach(el => el.addEventListener('pointermove', e => { const b = el.getBoundingClientRect(); el.style.setProperty('--mx', (e.clientX - b.left) + 'px'); el.style.setProperty('--my', (e.clientY - b.top) + 'px'); }));
// magnetic buttons (mouse only)
if (!reduce && matchMedia('(pointer:fine)').matches) $$('.btn, .cart-btn').forEach(b => {
  b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.translate = ((e.clientX - r.left - r.width / 2) * .18).toFixed(1) + 'px ' + ((e.clientY - r.top - r.height / 2) * .25).toFixed(1) + 'px'; });
  b.addEventListener('pointerleave', () => { b.style.translate = ''; });
});
// headings: accent bar draws in once seen
const hio = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('drawn')), { threshold: .6 });
$$('main h2').forEach(h => hio.observe(h));
const waves = $$('.waves path');
const drift = () => { const y = scrollY; waves.forEach((p, i) => p.style.transform = 'translateY(' + (Math.sin(y / 900 + i * 1.7) * 60).toFixed(1) + 'px)'); };
if (!reduce) { addEventListener('scroll', drift, { passive: true }); drift(); }
const links = $$('#menu a');
const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-45% 0px -50% 0px' });
['top', 'why', 'story', 'flavours', 'shop'].forEach(id => spy.observe(document.getElementById(id)));
// solid nav once the page scrolls
const nav = $('.nav'); const navBg = () => nav.classList.toggle('solid', scrollY > 30);
addEventListener('scroll', navBg, { passive: true }); navBg();

/* ---------- flavours ---------- */
const tabs = $('.tabs');
tabs.innerHTML = FLAVOURS.map(f => `<button role="tab" style="--c:${f.c}" data-id="${f.id}" aria-selected="${f === flav}"><i></i>${f.name.replace(/^Ultra |^Monster /, '')}</button>`).join('');
$$('.dots').forEach(d => d.innerHTML = FLAVOURS.map(f => '<button style="--c:' + f.c + '" data-f="' + f.id + '" aria-label="' + f.name + '" title="' + f.name + '" aria-pressed="' + (f === flav) + '"></button>').join(''));
$$('.dots').forEach(d => d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setFlav(FLAVOURS.find(f => f.id === b.dataset.f)); }));
const setFlav = f => {
  flav = f;
  $$('.dots button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === f.id)));
  $$('.fname').forEach(el => el.textContent = f.name);
  $$('.fprice').forEach(el => el.textContent = '£' + f.price.toFixed(2));
  $$('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.id === f.id)));
  document.documentElement.style.setProperty('--acc', f.c);
  labelMat.map = loadTex(f); labelMat.needsUpdate = true;
  key.color.set(f.c); sparkMat.color.set(f.c);
  $('#fName').textContent = f.name; $('#fTaste').textContent = f.taste;
  $('#fCaf').textContent = f.caf + ' mg'; $('#fInt').textContent = f.int; $('#fPrice').textContent = '£' + f.price.toFixed(2);
  if (!reduce) gsap.fromTo(flip, { v: -Math.PI * 2 }, { v: 0, duration: 1.1, ease: 'power3.out' });
};
tabs.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setFlav(FLAVOURS.find(f => f.id === b.dataset.id)); });
tabs.addEventListener('keydown', e => {
  if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
  const i = (FLAVOURS.indexOf(flav) + (e.key === 'ArrowRight' ? 1 : -1) + FLAVOURS.length) % FLAVOURS.length;
  setFlav(FLAVOURS[i]); $(`.tabs [data-id=${FLAVOURS[i].id}]`).focus();
});

/* ---------- basket ---------- */
const KEY = 'monster-cart';
let cart = JSON.parse(localStorage.getItem(KEY) || '[]');
const money = n => '£' + n.toFixed(2);
const save = () => { localStorage.setItem(KEY, JSON.stringify(cart)); render(); };
const add = (id, name, price, note) => {
  const l = cart.find(x => x.id === id); l ? l.q++ : cart.push({ id, name, price, note, q: 1 });
  save(); const c = $('#count'); c.classList.add('pop'); setTimeout(() => c.classList.remove('pop'), 200);
  toast(name + (note && note !== 'Single can' ? ' · ' + note : '') + ' added');
};
let toastT;
const toast = msg => {
  const t = $('#toast'); t.innerHTML = '<span class="tick"></span><span></span><button type="button">View basket</button>';
  t.children[1].textContent = msg; t.querySelector('button').onclick = () => { t.classList.remove('on'); openCart(); };
  t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200);
};
const flash = b => { if (b.dataset.busy) return; b.dataset.busy = 1; const txt = b.textContent; b.textContent = 'Added ✓'; b.classList.add('ok'); setTimeout(() => { b.textContent = txt; b.classList.remove('ok'); delete b.dataset.busy; }, 1300); };
const render = () => {
  const items = cart.reduce((a, l) => a + l.q, 0), sub = cart.reduce((a, l) => a + l.q * l.price, 0);
  const ship = sub === 0 || sub >= 20 ? 0 : 3.49;
  $('#count').textContent = items;
  $('#lines').innerHTML = cart.map((l, i) => `<li><span>${l.name}</span><small>${l.note} · ${money(l.price)}</small><span class="qty"><button data-i="${i}" data-d="-1" aria-label="One less ${l.name}">−</button><b>${l.q}</b><button data-i="${i}" data-d="1" aria-label="One more ${l.name}">+</button></span><button class="rm" data-rm="${i}" aria-label="Remove ${l.name}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg></button></li>`).join('');
  $('#empty').hidden = items > 0; $('#checkout').disabled = items === 0;
  $('#ship').textContent = items === 0 ? '—' : ship ? money(ship) : 'Free';
  $('#total').textContent = money(sub + ship);
  $('#free').textContent = sub > 0 && sub < 20 ? `Add ${money(20 - sub)} more for free delivery.` : '';
};
$('#lines').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.rm) { cart.splice(+b.dataset.rm, 1); return save(); }
  const l = cart[+b.dataset.i]; l.q += +b.dataset.d; if (l.q <= 0) cart.splice(+b.dataset.i, 1); save();
});
const addCan = e => { add('can-' + flav.id, flav.name, flav.price, 'Single can'); flash(e.currentTarget); };
$('#addFlav').onclick = addCan; $('#hAdd').onclick = addCan;
$$('[data-pack]').forEach(b => b.onclick = () => { const p = PACKS[b.dataset.pack]; add(b.dataset.pack + '-' + flav.id, p.name, b.dataset.pack === 'single' ? flav.price : p.price, flav.name); flash(b); });
const drawer = $('#cart'); let lastFocus;
const openCart = () => { lastFocus = document.activeElement; drawer.hidden = false; $('#done').hidden = true; $('.x').focus(); };
const closeCart = () => { drawer.hidden = true; lastFocus && lastFocus.focus(); };
$('.cart-btn').onclick = openCart; $('.x').onclick = closeCart;
drawer.addEventListener('click', e => { if (e.target === drawer) closeCart(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !drawer.hidden) closeCart(); });
$('#checkout').onclick = () => {
  const orders = JSON.parse(localStorage.getItem('monster-orders') || '[]'); orders.push({ cart, at: Date.now() });
  localStorage.setItem('monster-orders', JSON.stringify(orders)); cart = []; save(); $('#done').hidden = false;
};
render();

/* ---------- nav ---------- */
const burger = $('.burger'), menu = $('#menu');
burger.onclick = () => { const o = menu.classList.toggle('open'); burger.setAttribute('aria-expanded', String(o)); };
$$('#menu a').forEach(a => a.addEventListener('click', () => { menu.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); }));
