/* ═══════════════════════════════════════════════════════════════════════
   3D One Line Prezi — 3D-lijntekeningen voor de bibliotheek
   Elk model is een echte 3D-tekening: één doorlopende lijn door de ruimte
   (met hier en daar een onzichtbare sprong naar een los deel, zoals een
   vallend blaadje). Coördinaten: x rechts, y omhoog, z naar de kijker.
   ═══════════════════════════════════════════════════════════════════════ */
(function (G) {
'use strict';
const D = Math.PI / 180;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const clampN = (v, a, b) => Math.max(a, Math.min(b, +v || 5));
function rnd(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// draai punt p om eenheidsas k over hoek a (Rodrigues)
function rotAxis(p, k, a) { const c = Math.cos(a), s = Math.sin(a), d = p[0] * k[0] + p[1] * k[1] + p[2] * k[2], cr = cross(k, p); return [p[0] * c + cr[0] * s + k[0] * d * (1 - c), p[1] * c + cr[1] * s + k[1] * d * (1 - c), p[2] * c + cr[2] * s + k[2] * d * (1 - c)]; }
const rotY = (p, deg) => rotAxis(p, Y, deg * D), rotX = (p, deg) => rotAxis(p, X, deg * D), rotZ = (p, deg) => rotAxis(p, Z, deg * D);

// ── bouwstenen (geven puntenlijsten) ────────────────────────────────────
function seg(a, b, n) { n = n || Math.max(2, Math.ceil(len(sub(b, a)) / .03)); const o = []; for (let k = 0; k <= n; k++) o.push(lerp3(a, b, k / n)); return o; }
function poly(pts) { const o = [pts[0]]; for (let k = 1; k < pts.length; k++) o.push(...seg(pts[k - 1], pts[k]).slice(1)); return o; }
// boog: middelpunt c, eenheidsassen u en v van het vlak, straal r, hoeken in graden
function arc(c, u, v, r, a0, a1, n) {
  n = n || Math.max(8, Math.ceil(Math.abs(a1 - a0) * D * Math.max(r, .05) / .025));
  const o = []; for (let k = 0; k <= n; k++) { const a = (a0 + (a1 - a0) * k / n) * D; o.push(add(c, add(mul(u, r * Math.cos(a)), mul(v, r * Math.sin(a))))); } return o;
}
function bez(p0, p1, p2, p3, n) {
  n = n || Math.max(8, Math.ceil((len(sub(p1, p0)) + len(sub(p2, p1)) + len(sub(p3, p2))) / .025));
  const o = []; for (let k = 0; k <= n; k++) { const t = k / n, m = 1 - t; o.push(add(add(mul(p0, m * m * m), mul(p1, 3 * m * m * t)), add(mul(p2, 3 * m * t * t), mul(p3, t * t * t)))); } return o;
}
// draadmodel van een (eventueel gedraaide) doos: 12 ribben in één lijn (3 keer dubbel)
function box8(b0, b1, b2, b3, t0, t1, t2, t3) { return poly([b0, b1, b2, b3, b0, t0, t1, t2, t3, t0, t1, b1, b2, t2, t3, b3]); }
function box(min, max, tf) {
  const [x0, y0, z0] = min, [x1, y1, z1] = max, f = tf || (p => p);
  return box8(f([x0, y0, z1]), f([x1, y0, z1]), f([x1, y0, z0]), f([x0, y0, z0]), f([x0, y1, z1]), f([x1, y1, z1]), f([x1, y1, z0]), f([x0, y1, z0]));
}
// spiraal over een omwentelingsoppervlak: profiel t → [straal, hoogte]
function revolve(profile, turns, n, a0) { const o = []; for (let k = 0; k <= n; k++) { const t = k / n, [r, y] = profile(t), a = ((a0 ?? 90) + turns * 360 * t) * D; o.push([r * Math.cos(a), y, r * Math.sin(a)]); } return o; }
// platte omtrek (xy) uitgerekt in de diepte: voorkant, achterkant en ribben
function extrude(outline, z, ribs) {
  const f = outline.map(p => [p[0], p[1], z]), b = outline.map(p => [p[0], p[1], -z]);
  const o = [f, seg(f[f.length - 1], b[b.length - 1]), b.slice().reverse()];
  return { front: f, back: b, parts: o, ribs: (ribs || []).map(i => seg(f[i], b[i])) };
}

// Pen: verzamelt lijnstukken tot één lijn. add() sluit zichtbaar aan,
// jump() gaat met de pen omhoog naar een los deel.
class Pen {
  constructor() { this.p = []; this.v = []; }
  get last() { return this.p[this.p.length - 1]; }
  add(pts, jump) {
    if (!pts || !pts.length) return this;
    let k0 = 0;
    if (!this.p.length) { this.p.push(pts[0]); this.v.push(false); k0 = 1; }
    else if (len(sub(this.last, pts[0])) < 1e-6) k0 = 1;
    else if (jump || len(sub(this.last, pts[0])) > .15) { this.p.push(pts[0]); this.v.push(false); k0 = 1; }
    for (let k = k0; k < pts.length; k++) { this.p.push(pts[k]); this.v.push(true); }
    return this;
  }
  jump(pts) { return this.add(pts, true); }
  many(list) { list.forEach(l => this.add(l)); return this; }
}
const ring = (y, r, a0, rr) => arc([0, y, 0], X, Z, r, a0 ?? 90, (a0 ?? 90) + 360, rr);
const at = (a, y, r) => [r * Math.cos(a * D), y, r * Math.sin(a * D)];
// rechthoek met ronde hoeken in het vlak (u, v) rond c
function rrect(c, u, v, w, h, r) {
  const hw = w / 2, hh = h / 2; r = Math.min(r, hw * .99, hh * .99);
  const p2 = (x, y) => add(c, add(mul(u, x), mul(v, y))), pts = [p2(0, -hh)];
  [[hw - r, -hh + r, -90], [hw - r, hh - r, 0], [-hw + r, hh - r, 90], [-hw + r, -hh + r, 180]].forEach(([cx, cy, a0]) => {
    for (let k = 0; k <= 8; k++) { const a = (a0 + 90 * k / 8) * D; pts.push(p2(cx + r * Math.cos(a), cy + r * Math.sin(a))); }
  });
  pts.push(p2(0, -hh));
  return poly(pts);
}
// bolletje als spiraal, van onder naar boven
function ball(c, r, turns) { turns = turns || 5; return revolve(t => [Math.sin(t * Math.PI) * r, -Math.cos(t * Math.PI) * r], turns, Math.ceil(60 * turns), 90).map(p => add(p, c)); }
function perp(d) { return unit(cross(d, Math.abs(d[1]) < .9 ? Y : X)); }
// touw: spiraal om het lijnstuk a→b
function coil(a, b, r, turns) { const d = unit(sub(b, a)), p1 = perp(d), p2 = cross(d, p1), n = Math.ceil(turns * 40), o = []; for (let k = 0; k <= n; k++) { const t = k / n, c = lerp3(a, b, t), g = turns * 2 * Math.PI * t; o.push(add(c, add(mul(p1, r * Math.cos(g)), mul(p2, r * Math.sin(g))))); } return o; }
// gevlochten ring (spiraal om een cirkel)
function ropeRing(c, u, v, R, r, wraps) { const w = cross(u, v), n = Math.ceil(wraps * 30), o = []; for (let k = 0; k <= n; k++) { const t = -Math.PI / 2 + k / n * 2 * Math.PI, ph = wraps * (t + Math.PI / 2), rad = add(mul(u, Math.cos(t)), mul(v, Math.sin(t))); o.push(add(c, add(mul(rad, R + r * Math.cos(ph)), mul(w, r * Math.sin(ph))))); } return o; }
// ketting van a naar b: schakels om en om gedraaid
function chain(a, b, nLinks, size) { const d = unit(sub(b, a)), p1 = perp(d), p2 = cross(d, p1), step = len(sub(b, a)) / nLinks, out = []; for (let k = 0; k < nLinks; k++) out.push(rrect(add(a, mul(d, step * (k + .5))), d, k % 2 ? p1 : p2, step * 1.25, size, size * .49)); return out; }
// Zachte hoeken: elke lijn gelijkmatig verdelen en licht gladstrijken, zodat
// er nergens een harde hoek overblijft (de vorm zelf blijft gelijk).
function smoothRuns(p, v, sp, it) {
  const P2 = [], V2 = [];
  let i = 0;
  while (i < p.length) {
    let j = i + 1; while (j < p.length && v[j]) j++;
    let run = p.slice(i, j);
    if (run.length > 1) {
      const cum = [0]; for (let k = 1; k < run.length; k++) cum.push(cum[k - 1] + len(sub(run[k], run[k - 1])));
      const L = cum[cum.length - 1], n = Math.max(1, Math.round(L / sp)), r2 = []; let q = 1;
      for (let k = 0; k <= n; k++) { const tg = L * k / n; while (q < cum.length - 1 && cum[q] < tg) q++; const sg = cum[q] - cum[q - 1] || 1; r2.push(lerp3(run[q - 1], run[q], Math.min(1, Math.max(0, (tg - cum[q - 1]) / sg)))); }
      run = r2;
      for (let r = 0; r < it; r++) { const o = [run[0]]; for (let k = 1; k < run.length - 1; k++) o.push([.25 * run[k - 1][0] + .5 * run[k][0] + .25 * run[k + 1][0], .25 * run[k - 1][1] + .5 * run[k][1] + .25 * run[k + 1][1], .25 * run[k - 1][2] + .5 * run[k][2] + .25 * run[k + 1][2]]); o.push(run[run.length - 1]); run = o; }
    }
    run.forEach((q2, k) => { P2.push(q2); V2.push(k > 0); });
    i = j;
  }
  return { p: P2, v: V2 };
}

// ═══════════════════════════════════════════════════════════════════════
const MODELS = {};

MODELS.kompas = { name: 'Kompas', tilt: [10, -28], build() {
  const P = new Pen(), T = .16;
  P.add(arc([0, 0, T], X, Y, 1, -90, 270));                  // voorrand
  P.add(seg([0, -1, T], [0, -1, -T]));                        // dikte
  P.add(arc([0, 0, -T], X, Y, 1, -90, 270));                 // achterrand
  P.add(seg([0, -1, -T], [0, -1, T]));
  P.add(seg([0, -1, T], [0, -.86, T + .02]));
  P.add(arc([0, 0, T + .02], X, Y, .86, -90, 270));          // binnenrand
  const tick = [];                                            // schaalverdeling als één getande ring
  for (let k = 0; k <= 720; k++) {
    const a = -90 + k / 2; let dep = 0;
    for (let j = 0; j < 16; j++) { const ta = -90 + j * 22.5, dd = Math.abs(((a - ta + 540) % 360) - 180); const td = j % 4 === 0 ? .17 : j % 2 === 0 ? .1 : .06; dep = Math.max(dep, td * Math.max(0, 1 - dd / 2.4)); }
    tick.push([(.78 - dep) * Math.cos(a * D), (.78 - dep) * Math.sin(a * D), T + .02]);
  }
  P.add(seg([0, -.86, T + .02], tick[0])); P.add(tick);
  const S = [0, -.6, .3], E = [.12, 0, .36], N = [0, .6, .3], W = [-.12, 0, .36], C = [0, 0, .4];
  P.add(poly([S, E, N, W, S, C]));                             // naald
  P.add(arc([0, 0, .41], X, Y, .045, -90, 270));
  P.add(poly([C, [0, .3, .36], N]));
  P.add(poly([N, [.05, .32, .33], [-.05, .32, .33], N]));     // noordpunt gevuld
  P.jump(seg([0, .99, 0], [0, 1.07, 0]));                       // beugel bovenop, haaks op de wijzerplaat
  P.add(arc([0, 1.23, 0], Z, Y, .16, -90, 270));
  return P;
} };

MODELS.wegwijzer = { name: 'Wegwijzer', tilt: [8, -30], build() {
  const P = new Pen(), w = .045, yb = -1.15, yt = .92;
  P.add(arc([0, yb, 0], X, Z, .6, 140, 500));                  // grond
  [[-.35, .25], [.3, .4], [.1, -.45]].forEach(([x, z]) => P.add(poly([[x - .06, yb, z], [x - .02, yb + .12, z], [x, yb, z], [x + .03, yb + .1, z], [x + .06, yb, z]])));
  P.add(seg(P.last, [-w, yb, w]));
  P.add(box([-w, yb, -w], [w, yt, w]));                        // paal
  P.add(poly([[-w, yt, -w], [0, yt + .1, 0], [w, yt, w], [w, yt, -w], [0, yt + .1, 0], [-w, yt, w]]));
  const sign = (y, yaw, L, flip) => {
    const h = .24, t = .035, tip = .15, s = flip ? -1 : 1;
    const o = [[w, -h / 2], [w + L, -h / 2], [w + L + tip, 0], [w + L, h / 2], [w, h / 2], [w, -h / 2]].map(([x, yy]) => [s * x, yy]);
    const f = poly(o.map(([x, yy]) => [x, y + yy, t])), b = poly(o.map(([x, yy]) => [x, y + yy, -t]));
    const r = p => rotY(p, yaw);
    const tp = [s * (w + L + tip), y, 0];
    return [f.map(r), seg(r([o[5][0], y + o[5][1], t]), r([o[5][0], y + o[5][1], -t])), b.map(r), seg(r([s * (w + L), y - h / 2, -t]), r([s * (w + L), y - h / 2, t])), seg(r([tp[0], y, t]), r([tp[0], y, -t]))];
  };
  const s1 = sign(.66, 18, .82), s2 = sign(.34, -35, .7, true), s3 = sign(.02, -70, .74);
  P.jump(s1[0]); P.add(s1[1]); P.add(s1[2]); P.jump(s1[3]); P.jump(s1[4]);
  P.jump(s2[0]); P.add(s2[1]); P.add(s2[2]); P.jump(s2[3]); P.jump(s2[4]);
  P.jump(s3[0]); P.add(s3[1]); P.add(s3[2]); P.jump(s3[3]); P.jump(s3[4]);
  return P;
} };

MODELS.appel = { name: 'Appel', tilt: [14, -20], build(d) {
  const P = new Pen();
  const prof = t => { const ph = t * Math.PI; const r = Math.sin(ph) * (1 + .12 * Math.cos(ph)) * .92; let y = -Math.cos(ph) * .78; y -= .16 * Math.exp(-Math.pow((Math.PI - ph) / .5, 2)); y += .08 * Math.exp(-Math.pow(ph / .45, 2)); return [r, y]; };
  P.add(revolve(prof, 7 + d, 1800, 90));
  const top = [0, prof(1)[1], 0];
  P.add(bez(top, [0, .78, 0], [.02, .92, .02], [.08, 1.04, .03]));            // steeltje
  const s = [.035, .86, .015], tip = [.52, 1.02, .22], m1 = [.22, 1.06, .02], m2 = [.36, .82, .24];
  P.jump(bez(s, m1, [.42, 1.12, .14], tip)); P.add(bez(tip, [.42, .86, .3], m2, s)); P.add(bez(s, [.2, .95, .1], [.36, .99, .17], tip)); // blad met nerf
  return P;
} };

// Rustig maar niet kaal: een stam met drie hoofdtakken die in een wolkvormige
// kruin verdwijnen. De kruin golft in de diepte, met binnenin een paar
// bladerpartijen; aan de rand hangen blaadjes en een paar dwarrelen omlaag.
// "Detail" geeft alleen meer blaadjes; de vorm van de boom blijft gelijk.
MODELS.boom = { name: 'Boom met volle kruin', tilt: [6, -20], build(d) {
  const P = new Pen(), R = rnd(8), cc = [0, .3, 0], RX = .78, RY = .56, RZ = .62;
  // blad: amandelvorm met nerf, licht gebogen; begint en eindigt bij de steel b
  const leaf = (b, t, roll, sz) => {
    t = unit(t); let u = cross(t, Y); if (len(u) < .2) u = cross(t, X); u = unit(rotAxis(unit(u), t, roll));
    const n = unit(cross(t, u)), p = (q, w) => add(add(b, mul(t, q * sz)), add(mul(u, w * sz), mul(n, .16 * q * q * sz)));
    const A = [], B = [];
    for (let k = 0; k <= 16; k++) { const q = k / 16, w = .34 * Math.sin(Math.PI * Math.pow(q, .75)); A.push(p(q, w)); B.push(p(q, -w)); }
    const mid = []; for (let k = 0; k <= 10; k++) mid.push(p(.78 * k / 10, 0));
    return [...A, ...B.reverse().slice(1), ...mid.slice(1), ...mid.reverse().slice(1)];
  };
  P.add(arc([0, -1, 0], X, Z, .5, 200, 560));                                 // grond
  // tak als smalle omtrek: aan de ene kant omhoog, aan de andere kant terug
  const branch = (base, dir, L, w, lvl) => {
    const tip = add(base, mul(dir, L)), wt = w * .58;
    let side = cross(dir, Z); if (len(side) < .2) side = cross(dir, X); side = unit(side);
    const bend = mul(cross(dir, side), (R() - .5) * L * .4);
    P.add(bez(add(base, mul(side, w)), add(add(base, mul(dir, L * .35)), add(mul(side, w * .85), bend)), add(add(base, mul(dir, L * .7)), add(mul(side, wt * 1.1), bend)), add(tip, mul(side, wt))));
    if (lvl > 0) {
      const n = lvl === 2 ? 3 : 2, az0 = R() * 360;
      for (let k = 0; k < n; k++) {
        const az = az0 + k * 360 / n + (R() - .5) * 50, tilt = (lvl === 2 ? 34 : 30) + R() * 14;
        const r0 = unit(rotAxis(dir, unit(rotAxis(side, dir, az * D)), tilt * D)), nd = unit([r0[0], r0[1] + .15, r0[2] * .55]);
        branch(tip, nd, L * (.7 + R() * .12), w * .6, lvl - 1);
      }
    }
    P.add(bez(add(tip, mul(side, -wt)), add(add(base, mul(dir, L * .7)), add(mul(side, -wt * 1.1), bend)), add(add(base, mul(dir, L * .35)), add(mul(side, -w * .85), bend)), add(base, mul(side, -w))));
  };
  P.add(seg(P.last, [.1, -1, 0]));
  branch([0, -1, 0], [0, 1, 0], .8, .1, 2);
  // kruin: wolkcontour met bollingen van wisselende grootte, golvend in de diepte
  const W = []; let tot = 0; for (let k = 0; k < 11; k++) { const w = .7 + R() * .6; W.push(w); tot += w; }
  const crown = [], a0 = -90 + (R() - .5) * 20; let acc = 0;
  W.forEach((w, k) => {
    const amp = .11 * (.75 + R() * .5), n = 26;
    for (let j = (k ? 1 : 0); j <= n; j++) {
      const th = (a0 + 360 * (acc + w * j / n) / tot) * D, bump = 1 + amp * Math.pow(Math.max(0, Math.sin(Math.PI * j / n)), .7);
      crown.push([cc[0] + RX * bump * Math.cos(th), cc[1] + RY * bump * Math.sin(th), cc[2] + RZ * .45 * Math.sin(2 * th + 1) * bump]);
    }
    acc += w;
  });
  P.jump(crown);
  // binnenin: bladerpartijen als twee bolletjes, op verschillende diepte
  for (let k = 0; k < 3; k++) {
    const az = (k / 3) * 360 + R() * 40, c = add(cc, [Math.cos(az * D) * .38, (R() - .3) * .3, Math.sin(az * D) * .38]), r = .17 + R() * .07;
    const u = unit(rotY(X, -az * .3)), r2 = r * (.6 + R() * .25);
    P.jump(arc(c, u, Y, r, 172, 18));
    P.add(arc(add(c, mul(u, (r + r2) * .82)), u, Y, r2, 168, 22));
  }
  // blaadjes aan de rand van de kruin
  const nl = 5 + Math.round(clampN(d, 1, 10) * .6);
  for (let k = 0; k < nl; k++) {
    const i = Math.floor((k + R() * .6) / nl * crown.length) % crown.length, p0 = crown[i];
    const out = unit(sub(p0, cc)), t = unit(add(out, [(R() - .5) * .6, -.35, (R() - .5) * .6]));
    P.jump(leaf(p0, t, R() * 6, .13));
  }
  [[-.82, -.42, .2, .9], [.74, -.66, -.1, 2.4], [-.46, -.9, .3, 4.1]].forEach(([x, y, z, r]) =>   // dwarrelende blaadjes
    P.jump(leaf([x, y, z], [Math.cos(r), Math.sin(r) * .6, Math.sin(r * 1.3) * .5], r * 1.7, .17)));
  return P;
} };

// Kale boom, naar de 2D-tekening "boom loslaten" (vaak gebruikt bij verlies):
// een korte stam met drie takken die zich wijd vertakken, hier en daar nog een
// blaadje, en een paar blaadjes die met de wind meegaan. "Detail" bepaalt
// hoeveel blaadjes er nog aan de boom zitten; de vorm blijft gelijk.
MODELS.boomkaal = { name: 'Kale boom met vallend blad', tilt: [6, -20], build(d) {
  const P = new Pen(), R = rnd(19), leafP = .3 + Math.max(1, Math.min(10, +d || 5)) * .05;
  // blad: amandelvorm met nerf, licht gebogen; begint en eindigt bij de steel b
  const leaf = (b, t, roll, sz) => {
    t = unit(t); let u = cross(t, Y); if (len(u) < .2) u = cross(t, X); u = unit(rotAxis(unit(u), t, roll));
    const n = unit(cross(t, u)), p = (q, w) => add(add(b, mul(t, q * sz)), add(mul(u, w * sz), mul(n, .16 * q * q * sz)));
    const A = [], B = [];
    for (let k = 0; k <= 16; k++) { const q = k / 16, w = .34 * Math.sin(Math.PI * Math.pow(q, .75)); A.push(p(q, w)); B.push(p(q, -w)); }
    const mid = []; for (let k = 0; k <= 10; k++) mid.push(p(.78 * k / 10, 0));
    return [...A, ...B.reverse().slice(1), ...mid.slice(1), ...mid.reverse().slice(1)];
  };
  P.add(arc([0, -1, 0], X, Z, .55, 200, 560));                                // grond
  const branch = (base, dir, L, w, lvl, top) => {
    const tip = add(base, mul(dir, L)), wt = w * (lvl ? .6 : .45);
    let side = cross(dir, Z); if (len(side) < .2) side = cross(dir, X); side = unit(side);
    const bend = mul(cross(dir, side), (R() - .5) * L * .35);
    P.add(bez(add(base, mul(side, w)), add(add(base, mul(dir, L * .35)), add(mul(side, w * .85), bend)), add(add(base, mul(dir, L * .7)), add(mul(side, wt * 1.1), bend)), add(tip, mul(side, wt))));
    if (lvl > 0) {
      const n = top ? 3 : (R() < .25 ? 3 : 2), az0 = R() * 360;
      for (let k = 0; k < n; k++) {
        const az = az0 + k * 360 / n + (R() - .5) * (top ? 30 : 60), tilt = (top ? 36 : 28) + R() * 16;
        const r0 = unit(rotAxis(dir, unit(rotAxis(side, dir, az * D)), tilt * D)), nd = unit([r0[0], r0[1] + .15, r0[2] * .7]);
        branch(tip, nd, L * (top ? .95 + R() * .2 : .62 + R() * .16), w * (top ? .62 : .6), lvl - 1, false);
      }
    } else {
      const pr = R(), roll = (R() - .5) * 1.4, sz = .13 + R() * .02;            // altijd evenveel trekkingen: vorm blijft gelijk
      if (pr < leafP) {
        let h = [dir[0], 0, dir[2]]; h = len(h) < .1 ? X : unit(h);
        const t = unit(add(mul(dir, .8), add(mul(h, .8), [0, -.15, 0])));
        P.add(seg(P.last, tip)); P.add(leaf(add(tip, mul(t, .015)), t, roll, sz)); P.add(seg(P.last, tip));
      }
    }
    P.add(bez(add(tip, mul(side, -wt)), add(add(base, mul(dir, L * .7)), add(mul(side, -wt * 1.1), bend)), add(add(base, mul(dir, L * .35)), add(mul(side, -w * .85), bend)), add(base, mul(side, -w))));
  };
  P.add(seg(P.last, [.09, -1, 0]));
  branch([0, -1, 0], [0, 1, 0], .5, .09, 3, true);
  // twee blaadjes die met de wind meegaan, en één dat bijna de grond raakt
  [[.86, .02, .12, .16, .5], [1.08, -.32, -.06, .13, 2.2], [.62, -.84, .2, .12, 3.6]].forEach(([x, y, z, sz, r]) =>
    P.jump(leaf([x, y, z], [Math.cos(r), Math.sin(r) * .7, Math.sin(r * 1.4) * .5], r * 1.9, sz)));
  return P;
} };

MODELS.diamant = { name: 'Diamant', tilt: [16, -16], build() {
  const P = new Pen(), yt = .42, rt = .48, yg = .1, rg = 1, yc = -1.05;
  const T = k => at(22.5 + 45 * k, yt, rt), Gp = j => at(22.5 * j, yg, rg), Gl = j => at(22.5 * j, yg - .07, rg);
  P.add(poly([0, 1, 2, 3, 4, 5, 6, 7, 0].map(T)));                           // tafel
  const zig = []; for (let k = 0; k <= 8; k++) { zig.push(T(k % 8)); if (k < 8) zig.push(Gp(2 * k + 1)); }
  P.add(poly(zig));                                                           // kroon
  P.add(seg(T(0), Gp(1)));
  P.add(poly(Array.from({ length: 17 }, (_, j) => Gp((j + 1) % 16))));       // rondist
  P.add(seg(Gp(1), Gl(1)));
  P.add(poly(Array.from({ length: 17 }, (_, j) => Gl((j + 1) % 16))));
  const pav = []; for (let k = 0; k < 8; k++) { pav.push(Gl(2 * k + 1)); pav.push([0, yc, 0]); } pav.push(Gl(1));
  P.add(poly(pav));                                                           // paviljoen
  return P;
} };

MODELS.vraagteken = { name: 'Vraagteken', tilt: [8, -34], build() {
  const P = new Pen(), z = .1;
  const c = [0, .42], r = .4, pts = [];
  for (let a = 165; a >= -40; a -= 2) pts.push([c[0] + r * Math.cos(a * D), c[1] + r * Math.sin(a * D)]);
  const e = pts[pts.length - 1];
  const tail = bez([e[0], e[1], 0], [e[0] - .12, e[1] - .12, 0], [0, .08, 0], [0, -.05, 0]).map(p => [p[0], p[1]]);
  const all = pts.concat(tail.slice(1), [[0, -.28]]);
  const f = poly(all.map(p => [p[0], p[1], z])), b = poly(all.map(p => [p[0], p[1], -z]));
  P.add(f); P.add(seg(f[f.length - 1], b[b.length - 1])); P.add(b.slice().reverse()); P.add(seg(b[0], f[0]));
  P.jump(revolve(t => [Math.sin(t * Math.PI) * .11, -.55 - Math.cos(t * Math.PI) * .11], 5, 400, 90)); // punt als bolletje
  return P;
} };

MODELS.herstel = { name: 'Herstel (veer die tot rust komt)', tilt: [10, -38], build(d) {
  const P = new Pen(), turns = 7 + d, n = 1600;
  P.add(bez([-1.15, .85, 0], [-1.15, .3, 0], [-1.1, .0, 0], [-1.0, .5, 0]));
  const o = []; for (let k = 0; k <= n; k++) { const t = k / n, x = -1 + 1.6 * t, r = .5 * Math.pow(1 - t, 1.3) + .03, a = 90 + turns * 360 * t; o.push([x, r * Math.sin(a * D), r * Math.cos(a * D)]); }
  P.add(o); P.add(bez(o[o.length - 1], [.75, .03, 0], [.95, .02, 0], [1.15, .12, 0]));
  return P;
} };

MODELS.zandloper = { name: 'Zandloper', tilt: [14, -22], build(d) {
  const P = new Pen();
  const band = (yTop, yBot, R, bulge, a0) => revolve(t => [R + bulge * Math.sin(t * Math.PI), yTop + (yBot - yTop) * t], 3, 540, a0);
  // bovenplaat met bolle rand en een knop
  P.add(ring(1.0, .66, 90)); P.add(band(1.0, .86, .66, .08, 90)); P.add(ring(.86, .66, 90));
  P.jump(ball([0, 1.08, 0], .06, 4));
  // drie gedraaide palen met kralen
  const post = ang => {
    const c = at(ang, 0, .56), beads = [.6, 0, -.6], rb = .05;
    P.jump(seg(add(c, [0, .86, 0]), add(c, [0, beads[0] + rb, 0])));
    beads.forEach((b, i) => {
      const cb = add(c, [0, b, 0]);                                              // sierring: twee ringen
      P.add(seg(add(cb, [0, rb, 0]), add(cb, [0, rb * .4, .045]))); P.add(arc(add(cb, [0, rb * .4, 0]), Z, X, .045, 0, 360)); P.add(seg(add(cb, [0, rb * .4, .045]), add(cb, [0, -rb * .4, .045]))); P.add(arc(add(cb, [0, -rb * .4, 0]), Z, X, .045, 0, 360)); P.add(seg(add(cb, [0, -rb * .4, .045]), add(cb, [0, -rb, 0])));
      P.add(seg(add(c, [0, b - rb, 0]), add(c, [0, i < 2 ? beads[i + 1] + rb : -.86, 0])));
    });
  };
  post(30); post(150); post(270);
  // onderplaat
  P.jump(ring(-.86, .66, 90)); P.add(band(-.86, -1.0, .66, .08, 90)); P.add(ring(-1.0, .66, 90));
  // glas: meridianen op en neer
  const gr = y => .06 + .5 * y * y;
  const mer = (a, up) => { const o = []; for (let k = 0; k <= 90; k++) { const y = up ? -.84 + 1.68 * k / 90 : .84 - 1.68 * k / 90; o.push(at(a, y, gr(y))); } return o; };
  P.jump(ring(.84, gr(.84), 0));
  let top = true;
  for (let k = 0; k < 8; k++) {
    const a = k * 45;
    P.add(mer(a, !top)); top = !top;
    P.add(arc([0, top ? .84 : -.84, 0], X, Z, gr(.84), a, a + 45));
  }
  P.jump(ring(-.84, gr(.84), 0));
  // zand: bovenste laag, straaltje, hoopje
  const ys = .32;
  P.jump(revolve(t => [gr(ys) * (1 - t) + .02 * t, ys - .24 * t * t], 3, 360, 90));
  P.add(seg([0, ys - .24, .02], [0, -.56, .02]));
  P.add(revolve(t => [.02 + .4 * t, -.56 - .26 * t], 4, 520, 90));
  return P;
} };

MODELS.anker = { name: 'Anker', tilt: [6, -32], build() {
  const P = new Pen(), c = [0, -.2, 0], Ro = .8, Ri = .68;
  const po = a => add(c, [Ro * Math.cos(a * D), Ro * Math.sin(a * D), 0]), pi = a => add(c, [Ri * Math.cos(a * D), Ri * Math.sin(a * D), 0]);
  const ai = 270 + Math.asin(.05 / Ri) / D, aiL = 270 - Math.asin(.05 / Ri) / D;
  P.add(poly([pi(200), [-.7, -.32, 0], [-.97, -.13, 0], po(200)]));           // linker ankerblad
  P.add(arc(c, X, Y, Ro, 200, 340));
  P.add(poly([po(340), [.97, -.13, 0], [.7, -.32, 0], pi(340)]));             // rechter ankerblad
  P.add(arc(c, X, Y, Ri, 340, ai));
  P.add(seg(pi(ai), [.05, .72, 0]));                                           // schacht
  P.add(seg([.05, .72, 0], [0, .72, .5])); P.add(ball([0, .72, .56], .06, 4)); // dwarsstok met bolle uiteinden
  P.add(seg([0, .72, .5], [0, .72, -.5])); P.add(ball([0, .72, -.56], .06, 4));
  P.add(seg([0, .72, -.5], [.05, .72, 0]));
  P.add(seg([.05, .72, 0], [.05, .83, 0]));
  P.add(arc([0, 1.0, 0], X, Y, .19, -75, 255)); P.add(seg([-.049, .816, 0], [-.031, .885, 0])); P.add(arc([0, 1.0, 0], X, Y, .118, 255, -75)); P.add(seg([.031, .885, 0], [.05, .83, 0])); // oog
  P.jump(seg([-.05, .83, 0], pi(aiL)));
  P.add(arc(c, X, Y, Ri, aiL, 200));
  chain([.15, 1.07, 0], [.78, .5, .05], 5, .075).forEach(l => P.jump(l));      // ketting
  P.jump(coil([0, .52, 0], [0, -.3, 0], .085, 7));                             // touw om de schacht
  return P;
} };

MODELS.boek = { name: 'Open boek', tilt: [36, -16], build() {
  const P = new Pen(), L = .95, W = .66, lerp1 = (a, b, t) => a + (b - a) * t;
  const pg = (x, lift) => lift + .2 * Math.sin(Math.min(1, Math.abs(x) / L) * Math.PI / 2) - .05 * Math.exp(-((x / .1) ** 2));
  const edge = (x0, x1, z, lift) => { const o = []; for (let k = 0; k <= 70; k++) { const x = lerp1(x0, x1, k / 70); o.push([x, pg(x, lift), z]); } return o; };
  // twee bladzijden met de rug in het midden
  P.add(edge(0, -L, W, .1)); P.add(seg([-L, pg(-L, .1), W], [-L, pg(-L, .1), -W])); P.add(edge(-L, 0, -W, .1));
  P.add(seg([0, pg(0, .1), -W], [0, pg(0, .1), W]));
  P.add(edge(0, L, W, .1)); P.add(seg([L, pg(L, .1), W], [L, pg(L, .1), -W])); P.add(edge(L, 0, -W, .1));
  // dikte van het papier
  [.068, .036, .004].forEach(lift => { P.jump(edge(-.14, -L + .02, W, lift)); P.jump(edge(.14, L - .02, W, lift)); });
  // kaft eronder
  P.jump(edge(-L - .06, L + .06, W + .05, -.05)); P.add(seg([L + .06, pg(L, -.05), W + .05], [L + .06, pg(L, -.05), -W - .05]));
  P.add(edge(L + .06, -L - .06, -W - .05, -.05)); P.add(seg([-L - .06, pg(L, -.05), -W - .05], [-L - .06, pg(L, -.05), W + .05]));
  // tekstregels (woorden) op beide bladzijden
  for (const side of [-1, 1]) for (let r = 0; r < 6; r++) {
    const z = .46 - r * .17; let x = .2;
    while (x < .82) {
      const wl = .08 + ((r * 7 + x * 13) % 1) * .12, o = [];
      for (let k = 0; k <= 24; k++) { const xx = side * (x + wl * k / 24); o.push([xx, pg(xx, .1) + .006, z + .014 * Math.sin(k * .8)]); }
      P.jump(o); x += wl + .05;
    }
  }
  // leeslint over de rug, hangt aan de voorkant naar beneden
  P.jump(seg([.02, pg(0, .1) + .01, -W + .08], [.02, pg(0, .1) + .01, W - .02]));
  P.add(bez([.02, pg(0, .1) + .01, W - .02], [.03, -.02, W + .08], [.05, -.18, W + .1], [.08, -.36, W + .06]));
  return P;
} };

MODELS.boeken = { name: 'Boekenplank', tilt: [10, -26], build() {
  const P = new Pen(), yb = -.85;
  P.add(box([-1.45, yb - .1, -.5], [1.6, yb, .56]));                          // plank
  const books = [[-1.35, .2, 1.45, .82], [-1.13, .16, 1.24, .74], [-.95, .27, 1.64, .86], [-.66, .18, 1.32, .78], [-.46, .22, 1.52, .8], [-.22, .15, 1.18, .72]];
  books.forEach(([x, w, h, dd], i) => {
    const f = dd / 2;
    P.jump(box([x, yb, -f], [x + w, yb + h, f]));
    P.jump(seg([x, yb + h * .86, f], [x + w, yb + h * .86, f]));
    P.jump(seg([x, yb + h * .12, f], [x + w, yb + h * .12, f]));
    const t = []; for (let k = 0; k <= 60; k++) t.push([x + w / 2 + w * .16 * Math.sin(k * .55 + i), yb + h * (.3 + .45 * k / 60), f]);
    P.jump(t);                                                                  // titel op de rug
    if (i % 2 === 0) P.jump(rrect([x + w / 2, yb + h * .2, f + .001], X, Y, w * .55, h * .05, .012));
  });
  const piv = [.24, yb, 0], tf = p => add(piv, rotZ(sub(p, piv), 22));           // schuin leunend boek
  P.jump(box([.02, yb, -.42], [.24, yb + 1.42, .42], tf)); P.jump(seg(tf([.02, yb + 1.15, .42]), tf([.24, yb + 1.15, .42])));
  [[.62, 0, .16, .82, .7], [.66, .16, .13, .76, .64], [.6, .29, .14, .8, .68]].forEach(([x, y0, hh, ww, dd]) => {
    P.jump(box([x, yb + y0, -dd / 2], [x + ww, yb + y0 + hh, dd / 2]));          // liggende stapel
    P.jump(seg([x, yb + y0 + hh / 2, dd / 2], [x + ww, yb + y0 + hh / 2, dd / 2]));
  });
  return P;
} };

MODELS.lego = { name: 'Legostenen', tilt: [24, -30], build() {
  const P = new Pen(), U2 = .4, H = .48;
  const bricks = [
    { c: [-.3, -1, 0], nx: 4, nz: 2, ry: 0 }, { c: [.1, -.52, 0], nx: 4, nz: 2, ry: 0 }, { c: [.1, -.04, 0], nx: 2, nz: 2, ry: 40 },
    { c: [.1, .44, 0], nx: 2, nz: 1, ry: 40 }, { c: [.35, -1, 1.1], nx: 4, nz: 1, ry: -18 }, { c: [-1.35, -1, .8], nx: 2, nz: 2, ry: 28 },
    { c: [-1.35, -.52, .8], nx: 2, nz: 1, ry: 28 }, { c: [1.35, -1, -.2], nx: 2, nz: 2, ry: -35 }];
  const local = (b, p) => add(rotY([p[0] - b.nx * U2 / 2, p[1], p[2] - b.nz * U2 / 2], b.ry), b.c);
  const inv = (b, q) => { const r = rotY(sub(q, b.c), -b.ry); return [r[0] + b.nx * U2 / 2, r[1], r[2] + b.nz * U2 / 2]; };
  bricks.forEach(b => {
    const w = b.nx * U2, dd = b.nz * U2;
    P.jump(box([0, 0, 0], [w, H, dd], p => local(b, p)));
    for (let i = 0; i < b.nx; i++) for (let j = 0; j < b.nz; j++) {
      const sp = local(b, [(i + .5) * U2, H, (j + .5) * U2]);
      const covered = bricks.some(o => o !== b && Math.abs(o.c[1] - (b.c[1] + H)) < .02 && (() => { const q = inv(o, sp); return q[0] > 0 && q[0] < o.nx * U2 && q[2] > 0 && q[2] < o.nz * U2; })());
      if (covered) continue;
      const base = arc(sp, X, Z, .12, 90, 450), topR = arc(add(sp, [0, .1, 0]), X, Z, .12, 90, 450);
      P.jump(base); P.add(seg(base[base.length - 1], topR[0])); P.add(topR);
    }
  });
  return P;
} };

// Rustig gehouden: alleen de zichtbare kant (voor, rechts, boven) krijgt vakjes,
// en de achterste ribben vallen weg. De lagen staan iets verdraaid ten opzichte van elkaar.
MODELS.rubiks = { name: "Rubik's kubus", tilt: [26, -34], build() {
  const P = new Pen(), s = .9, g = .05, cell = 2 * s / 3, angs = [-5, 6, 22];
  for (let L = 0; L < 3; L++) {
    const y0 = -s + L * cell + g / 2, y1 = -s + (L + 1) * cell - g / 2, tf = p => rotY(p, angs[L]), ym = (y0 + y1) / 2, sz = cell * .7, hh = (y1 - y0) * .7;
    const c = (x, y, z) => tf([x, y, z]);
    // omtrek van de laag: bovenrand voor, rib rechtsachter, onderrand voor, rib linksvoor
    P.jump(poly([c(-s, y1, s), c(s, y1, s), c(s, y1, -s), c(s, y0, -s), c(s, y0, s), c(-s, y0, s), c(-s, y1, s)]));
    P.jump(poly([c(s, y1, s), c(s, y0, s)]));                                   // voorste rib
    if (L === 2) P.jump(poly([c(-s, y1, s), c(-s, y1, -s), c(s, y1, -s)]));       // bovenvlak helemaal
    [[Z, X], [X, [0, 0, -1]]].forEach(([n, u]) => {
      for (let j = -1; j <= 1; j++) { const m = add(mul(n, s + .003), mul(u, j * cell)); m[1] = ym; P.jump(rrect(m, u, Y, sz, hh, .06).map(tf)); }
    });
    if (L === 2) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) P.jump(rrect([i * cell, y1 + .003, j * cell], X, Z, sz, sz, .06).map(tf));
  }
  return P;
} };

MODELS.taart = { name: 'Taart', tilt: [24, -16], build() {
  const P = new Pen();
  const tier = (r, y0, y1) => {
    const nb = Math.round(r * 46), beads = []; for (let k = 0; k <= nb * 40; k++) { const t = k / (nb * 40) * 2 * Math.PI, a = t * nb, rr = r + .03 + .028 * Math.cos(a); beads.push([rr * Math.cos(t), y0 + .03 + .028 * Math.sin(a), rr * Math.sin(t)]); }
    P.jump(beads);                                                              // parelrand
    P.add(seg([r, y0 + .06, 0], [r, y1 - .07, 0]));
    const drip = []; for (let k = 0; k <= 900; k++) { const t = k / 900 * 2 * Math.PI, dd = .1 * Math.pow(Math.max(0, Math.sin(t * 7)), 4) + .04 * Math.pow(Math.max(0, Math.sin(t * 11 + 1)), 6); drip.push([r * Math.cos(t), y1 - .07 - dd, r * Math.sin(t)]); }
    P.add(drip);                                                                // druipende slagroom
    P.add(seg([r, y1 - .07, 0], [r, y1, 0])); P.add(ring(y1, r, 0));
    [120, 240].forEach(a => P.jump(seg(at(a, y0 + .06, r), at(a, y1 - .09, r))));
  };
  tier(.95, -.8, -.3); tier(.58, -.3, .12);
  [90, 210, 330].forEach(a => {                                                 // kaarsjes met vlammetjes
    const b = at(a, .12, .3), tp = add(b, [0, .32, 0]), fl = add(tp, [0, .06, 0]), f2 = add(fl, [0, .22, 0]);
    P.jump(arc(b, X, Z, .045, 0, 360)); P.add(coil(b, tp, .045, 3)); P.add(arc(tp, X, Z, .045, 0, 360));
    P.add(seg(tp, fl));
    P.add(bez(fl, add(fl, [.07, .05, 0]), add(fl, [.03, .17, 0]), f2)); P.add(bez(f2, add(fl, [-.03, .17, 0]), add(fl, [-.07, .05, 0]), fl));
    P.add(bez(fl, add(fl, [0, .05, .07]), add(fl, [0, .17, .03]), f2)); P.add(bez(f2, add(fl, [0, .17, -.03]), add(fl, [0, .05, -.07]), fl));
  });
  const pc = [.2, -.8, 1.35];                                                  // bordje met een taartpunt
  P.jump(arc(pc, X, Z, .46, 0, 360)); P.add(arc(add(pc, [0, .03, 0]), X, Z, .38, 0, 360));
  const wtf = p => add(rotY(p, -115), add(pc, [-.12, .035, .08]));
  const aT = arc([0, .4, 0], X, Z, .58, -24, 24), aB = arc([0, 0, 0], X, Z, .58, -24, 24), aM = arc([0, .2, 0], X, Z, .58, -24, 24);
  P.jump(poly([[0, .4, 0], aT[0]]).map(wtf)); P.add(aT.map(wtf)); P.add(poly([aT[aT.length - 1], [0, .4, 0], [0, 0, 0], aB[0]]).map(wtf)); P.add(aB.map(wtf)); P.add(seg(aB[aB.length - 1], [0, 0, 0]).map(wtf));
  P.jump(seg(aB[0], aT[0]).map(wtf)); P.jump(seg(aB[aB.length - 1], aT[aT.length - 1]).map(wtf));
  P.jump(poly([[0, .2, 0], aM[0]]).map(wtf)); P.add(aM.map(wtf)); P.add(seg(aM[aM.length - 1], [0, .2, 0]).map(wtf));
  P.jump(ball(wtf([.4, .47, 0]), .06, 4));                                     // kersje
  return P;
} };

MODELS.sleutel = { name: 'Steeksleutel', tilt: [32, -24], build() {
  const P = new Pen(), z = .05, hc = [.8, 0], hr = .3, rc = [-.8, 0], rr = .27, tilt = 15;
  const joinA = Math.asin(.1 / hr) / D, rj = Math.asin(.085 / rr) / D;
  const dir = [Math.cos(tilt * D), Math.sin(tilt * D)], nrm = [-dir[1], dir[0]];
  const jp = (along, side) => [hc[0] + dir[0] * along + nrm[0] * side, hc[1] + dir[1] * along + nrm[1] * side];
  const o = [[rc[0] + rr * Math.cos(rj * D), .085], [hc[0] - hr * Math.cos(joinA * D), .1]];
  for (let a = 180 - joinA; a > tilt + 40; a -= 4) o.push([hc[0] + hr * Math.cos(a * D), hr * Math.sin(a * D)]);
  o.push([hc[0] + hr * Math.cos((tilt + 40) * D), hr * Math.sin((tilt + 40) * D)], jp(.08, .115), jp(-.04, .11), jp(-.09, 0), jp(-.04, -.11), jp(.08, -.115), [hc[0] + hr * Math.cos((tilt - 40) * D), hr * Math.sin((tilt - 40) * D)]);
  for (let a = tilt - 40; a > -180 + joinA; a -= 4) o.push([hc[0] + hr * Math.cos(a * D), hr * Math.sin(a * D)]);
  o.push([hc[0] - hr * Math.cos(joinA * D), -.1], [rc[0] + rr * Math.cos(rj * D), -.085]);
  for (let a = -rj; a > -360 + rj; a -= 4) o.push([rc[0] + rr * Math.cos(a * D), rr * Math.sin(a * D)]);
  o.push(o[0]);
  const f = poly(o.map(p => [p[0], p[1], z])), b = poly(o.map(p => [p[0], p[1], -z]));
  P.add(f); P.add(seg(f[f.length - 1], b[b.length - 1])); P.add(b.slice().reverse());
  const star = zz => { const s = []; for (let k = 0; k <= 24; k++) { const a = k * 15 * D, r = k % 2 ? .13 : .165; s.push([rc[0] + r * Math.cos(a), r * Math.sin(a), zz]); } return poly(s); };
  P.jump(star(z)); P.jump(star(-z));                                            // ringkant met 12 punten
  P.jump(rrect([-.05, 0, z + .002], X, Y, .82, .075, .035));                   // groef in de steel
  [jp(.08, .115), jp(.08, -.115), [rc[0] - rr, 0], [hc[0], hr], [hc[0], -hr]].forEach(p => P.jump(seg([p[0], p[1], z], [p[0], p[1], -z])));
  return P;
} };

MODELS.weegschaal = { name: 'Weegschaal', tilt: [12, -22], build() {
  const P = new Pen(), by = .64;
  // getrapte voet met een koepeltje
  P.add(ring(-1, .56, 90)); P.add(seg(at(90, -1, .56), at(90, -.95, .56))); P.add(ring(-.95, .56, 90));
  P.add(seg(at(90, -.95, .56), at(90, -.95, .44))); P.add(ring(-.95, .44, 90)); P.add(seg(at(90, -.95, .44), at(90, -.9, .44))); P.add(ring(-.9, .44, 90));
  for (let k = 0; k < 4; k++) { const a = 90 + k * 90; const m = []; for (let j = 0; j <= 30; j++) { const u = j / 30; m.push(at(a, -.9 + .08 * Math.sin(u * Math.PI / 2), .44 * (1 - u) + .05 * u)); } P.jump(m); }
  // zuil: drie staven met sierringen
  [0, 120, 240].forEach(a => P.jump(seg(at(a, -.83, .04), at(a, .62, .04))));
  [-.6, -.1, .42].forEach(y => { P.jump(ring(y + .025, .075, 90)); P.add(seg(at(90, y + .025, .075), at(90, y - .025, .075))); P.add(ring(y - .025, .075, 90)); });
  P.jump(seg([0, .62, 0], [0, .63, 0]));
  P.add(ball([0, .7, 0], .07, 4)); P.add(seg([0, .77, 0], [0, .86, 0])); P.add(ball([0, .89, 0], .028, 3));
  const beam = s => { const o = []; for (let k = 0; k <= 80; k++) { const x = -1 + 2 * k / 80; o.push([x, by + .06 * (1 - x * x) + s, 0]); } return o; };
  P.jump(beam(.022)); P.add(arc([1.04, by + .0, 0], X, Y, .042, 120, -200)); P.add(beam(-.022).reverse()); P.add(arc([-1.04, by, 0], X, Y, .042, -60, 260)); // gebogen balk met krullen
  [-.95, .95].forEach(x => {
    const hp = [x, by - .03, 0], pc = [x, -.25, 0], r = .34;
    [90, 210, 330].forEach(a => chain(hp, add(pc, [r * Math.cos(a * D), 0, r * Math.sin(a * D)]), 6, .05).forEach(l => P.jump(l)));
    P.jump(arc(pc, X, Z, r, 90, 450));                                          // schaal: rand, bodem en vier lijnen
    for (let k = 0; k < 4; k++) { const a = 90 + k * 90, m = []; for (let j = 0; j <= 30; j++) { const u = j / 30; m.push(add(pc, at(a, -.13 * Math.sin(u * Math.PI / 2), r * (1 - u) + .1 * u))); } if (k % 2 === 0) { P.add(m); P.add(arc(add(pc, [0, -.13, 0]), X, Z, .1, a, a + 90)); } else { P.add(m.slice().reverse()); P.add(arc(pc, X, Z, r, a, a + 90)); } }
  });
  return P;
} };

const shapeCache = new Map();
// ═══════════════════════════════════════════════════════════════════════
// Voorwerpen rond geestelijke verzorging: verlies en rouw, nabijheid,
// ethiek en zingeving. Concreet en herkenbaar, niet zweverig.
// ═══════════════════════════════════════════════════════════════════════
// ── Geestelijke verzorging: verlies en rouw ─────────────────────────────
// staafje als smalle omtrek (heen aan de ene kant, terug aan de andere)
function rod(a, b, w, side) {
  const d = unit(sub(b, a)); let s = side ? unit(side) : unit(cross(d, Z)); if (len(cross(d, Z)) < .2 && !side) s = unit(cross(d, X));
  const o = mul(s, w / 2);
  return [...seg(add(a, o), add(b, o)), ...arc(b, s, d, w / 2, 0, 180).slice(1), ...seg(sub(b, o), sub(a, o)).slice(1), ...arc(a, s, d, w / 2, 180, 360).slice(1)];
}
// ellips in het vlak (u, v)
const ell = (c, u, v, ru, rv, a0, a1, n) => { a0 = a0 ?? 90; a1 = a1 ?? a0 + 360; n = n || 90; const o = []; for (let k = 0; k <= n; k++) { const a = (a0 + (a1 - a0) * k / n) * D; o.push(add(c, add(mul(u, ru * Math.cos(a)), mul(v, rv * Math.sin(a))))); } return o; };

MODELS.kaars = { name: 'Kaars', group: 'verlies', tilt: [16, -20], build() {
  const P = new Pen(), R = .3, yb = -.97, yt = .42;
  // schoteltje: bodem, gebogen rand
  P.add(ring(-1, .48, 90)); P.add(revolve(t => [.48 + .2 * Math.sin(t * Math.PI / 2), -1 + .12 * t], 1, 240, 90)); P.add(ring(-.88, .68, 90));
  // kaarslijf met drie druppels was langs de rand
  const drips = [[70, .34], [150, .16], [255, .26]];
  const dd = a => drips.reduce((s, [c, L]) => { let x = ((a - c + 540) % 360) - 180; return s + L * Math.exp(-Math.pow(x / 9, 2)); }, 0);
  P.jump(ring(yb, R, 90)); P.add(seg(at(90, yb, R), at(90, yt - dd(90), R)));
  const rim = []; for (let k = 0; k <= 720; k++) { const a = 90 + k / 2; rim.push(at(a, yt - dd(a), R)); } P.add(rim);
  [210, 330].forEach(a => P.jump(seg(at(a, yt - dd(a), R), at(a, yb, R))));
  P.jump(ring(yt - .05, R * .78, 90));                                           // ingezakte bovenkant
  // lont en vlam (twee gekruiste druppelvormen, met een klein binnenvlammetje)
  const w0 = [0, yt - .05, 0], fl = [.012, yt + .08, 0], f2 = add(fl, [0, .44, 0]);
  P.jump(bez(w0, [0, yt, 0], [.01, yt + .05, 0], fl));
  P.add(bez(fl, add(fl, [.15, .09, 0]), add(fl, [.07, .32, 0]), f2)); P.add(bez(f2, add(fl, [-.07, .32, 0]), add(fl, [-.15, .09, 0]), fl));
  P.add(bez(fl, add(fl, [0, .09, .15]), add(fl, [0, .32, .07]), f2)); P.add(bez(f2, add(fl, [0, .32, -.07]), add(fl, [0, .09, -.15]), fl));
  const g = add(fl, [0, .04, 0]), g2 = add(g, [0, .2, 0]);
  P.jump(bez(g, add(g, [.06, .04, 0]), add(g, [.03, .15, 0]), g2)); P.add(bez(g2, add(g, [-.03, .15, 0]), add(g, [-.06, .04, 0]), g));
  return P;
} };

MODELS.stoel = { name: 'Lege stoel', group: 'verlies', tilt: [14, -32], build() {
  const P = new Pen(), sx = .46, sz = .44, w = .065;
  // zitting: plank met dikte
  P.add(rrect([0, 0, 0], X, Z, sx * 2, sz * 2, .07)); P.jump(rrect([0, -.075, 0], X, Z, sx * 2, sz * 2, .07));
  [[sx, sz], [-sx, sz]].forEach(([x, z]) => P.jump(seg([x - .02 * Math.sign(x), 0, z - .02], [x - .02 * Math.sign(x), -.075, z - .02])));
  // poten (voor), achterpoten lopen door als rugstijlen
  const ins = .06, fl = [-sx + ins, -.075, sz - ins], fr = [sx - ins, -.075, sz - ins];
  P.jump(rod(fl, [-sx + ins + .01, -1, sz - ins + .02], w, X)); P.jump(rod(fr, [sx - ins - .01, -1, sz - ins + .02], w, X));
  const bl = [-sx + ins, -1, -sz + ins + .02], br = [sx - ins, -1, -sz + ins + .02], tl = [-sx + ins, 1.08, -sz - .06], tr = [sx - ins, 1.08, -sz - .06];
  P.jump(rod(bl, tl, w, X)); P.jump(rod(br, tr, w, X));
  // dwarslatten tussen de poten
  P.jump(rod([-sx + ins, -.62, sz - ins + .01], [-sx + ins, -.62, -sz + ins + .01], .04, Y)); P.jump(rod([sx - ins, -.62, sz - ins + .01], [sx - ins, -.62, -sz + ins + .01], .04, Y));
  // rugleuning: licht gebogen bovenregel en drie spijlen
  const rail = (y, h) => { const top = [], bot = []; for (let k = 0; k <= 40; k++) { const t = k / 40, x = -sx + ins + (2 * sx - 2 * ins) * t, z = -sz - .06 * (y / 1.08) - .06 * Math.sin(t * Math.PI); top.push([x, y + h / 2, z]); bot.push([x, y - h / 2, z]); } return [...top, ...bot.reverse(), top[0]]; };
  P.jump(rail(.94, .2)); P.jump(rail(.4, .07));
  [-.17, 0, .17].forEach(x => { const z0 = -sz - .025 - .06 * Math.sin((x + sx - ins) / (2 * sx - 2 * ins) * Math.PI); P.jump(rod([x, .44, z0], [x, .84, z0 - .03], .045, X)); });
  return P;
} };

MODELS.fotolijst = { name: 'Fotolijst', group: 'verlies', tilt: [8, -28], build() {
  const P = new Pen(), tf = p => rotX(p, -10);
  const W = 1.3, H = 1.62, fw = .17, dz = .05;
  P.add(rrect([0, 0, dz], X, Y, W, H, .07).map(tf)); P.add(rrect([0, 0, dz], X, Y, W - 2 * fw, H - 2 * fw, .03).map(tf));
  P.jump(rrect([0, 0, -dz], X, Y, W, H, .07).map(tf));
  [[-1, 1], [1, 1], [1, -1]].forEach(([sx, sy]) => P.jump(seg([sx * (W / 2 - .02), sy * (H / 2 - .02), dz], [sx * (W / 2 - .02), sy * (H / 2 - .02), -dz]).map(tf)));
  // foto: hoofd en schouders, met een vleugje haar
  const z = .02;
  P.jump(ell([0, .22, z], X, Y, .19, .24, -90).map(tf));
  P.jump(bez([-.45, -.62, z], [-.42, -.22, z], [-.2, -.14, z], [-.08, -.06, z]).map(tf)); P.add(bez([-.08, -.06, z], [-.06, -.12, z], [.06, -.12, z], [.08, -.06, z]).map(tf)); P.add(bez([.08, -.06, z], [.2, -.14, z], [.42, -.22, z], [.45, -.62, z]).map(tf));
  P.jump(bez([-.17, .32, z], [-.1, .5, z], [.12, .5, z], [.19, .28, z]).map(tf));
  // steun aan de achterkant
  P.jump(rod(tf([0, -.62, -dz]), [0, -.84, -.5], .07, X));
  return P;
} };

MODELS.tissues = { name: 'Doos tissues', group: 'nabijheid', tilt: [24, -26], build() {
  const P = new Pen(), bx = .62, bz = .34, y0 = -.6, y1 = -.02;
  P.add(rrect([0, y1, 0], X, Z, bx * 2, bz * 2, .07)); P.jump(rrect([0, y0, 0], X, Z, bx * 2, bz * 2, .07));
  [[bx, bz], [-bx, bz], [bx, -bz]].forEach(([x, z]) => P.jump(seg([x - .02 * Math.sign(x), y1, z - .02 * Math.sign(z)], [x - .02 * Math.sign(x), y0, z - .02 * Math.sign(z)])));
  P.jump(ell([0, y1 + .003, 0], X, Z, .3, .1, 0));                                // opening
  // golfje als versiering op de voorkant
  const wv = []; for (let k = 0; k <= 80; k++) { const t = k / 80, x = -bx + .1 + (2 * bx - .2) * t; wv.push([x, (y0 + y1) / 2 + .06 * Math.sin(t * Math.PI * 5), bz + .003]); } P.jump(wv);
  // tissue: een gevouwen doekje met twee punten
  const a = [-.27, y1, .01], b = [.27, y1, -.01], pA = [-.32, .5, .1], pB = [.16, .72, -.08];
  P.jump(bez(a, [-.3, .12, .04], [-.36, .35, .1], pA)); P.add(bez(pA, [-.18, .48, .06], [-.05, .66, 0], pB)); P.add(bez(pB, [.22, .5, -.06], [.3, .2, -.03], b));
  P.jump(bez([-.05, y1, .02], [-.08, .2, .06], [-.1, .4, .08], [-.02, .58, .02]));      // vouw
  P.jump(bez([.1, y1, 0], [.12, .25, -.02], [.1, .45, -.05], [.12, .64, -.06]));
  return P;
} };

MODELS.tulpen = { name: 'Vaas met tulpen', group: 'verlies', tilt: [12, -18], build() {
  const P = new Pen();
  const vr = y => { const t = (y + 1) / .95; return .2 + .26 * Math.sin(Math.min(1, t * 1.25) * Math.PI) * (1 - .25 * t) + .06 * Math.exp(-Math.pow((t - 1) / .12, 2)); };
  const ya = -1, yb = -.05, mer = (a, up) => { const o = []; for (let k = 0; k <= 80; k++) { const y = up ? ya + (yb - ya) * k / 80 : yb - (yb - ya) * k / 80; o.push(at(a, y, vr(y))); } return o; };
  P.add(ring(ya, vr(ya), 0)); let up = true;
  for (let k = 0; k < 6; k++) { const a = k * 60; P.add(mer(a, up)); up = !up; P.add(arc([0, up ? ya : yb, 0], X, Z, vr(up ? ya : yb), a, a + 60)); }
  P.jump(ring(yb, vr(yb), 0));
  // drie tulpen: steel, kelk van drie bladen
  const tulip = (head, ax) => {
    ax = unit(ax); const r1 = perp(ax), r2 = cross(ax, r1);
    for (let k = 0; k < 3; k++) {
      const g = k * 120 * D, rad = add(mul(r1, Math.cos(g)), mul(r2, Math.sin(g))), sd = cross(ax, rad), b = head, tip = add(b, add(mul(ax, .3), mul(rad, .04)));
      P.jump(bez(b, add(b, add(mul(ax, .05), add(mul(rad, .1), mul(sd, .08)))), add(b, add(mul(ax, .22), add(mul(rad, .11), mul(sd, .07)))), tip));
      P.add(bez(tip, add(b, add(mul(ax, .22), add(mul(rad, .11), mul(sd, -.07)))), add(b, add(mul(ax, .05), add(mul(rad, .1), mul(sd, -.08)))), b));
    }
  };
  [[[-.42, .78, .1], [-.5, 1, .2]], [[.06, 1.02, -.04], [.02, 1, -.1]], [[.44, .72, .08], [.55, .9, .1]]].forEach(([h, ax], i) => {
    const s0 = [(i - 1) * .04, yb - .25, 0];
    P.jump(bez(s0, [s0[0], .2, 0], [h[0] * .5, h[1] - .3, h[2] * .5], h)); tulip(h, ax);
  });
  // twee lange bladeren
  const leafL = (b, tip, c1, c2, w) => { P.jump(bez(b, add(c1, [0, 0, w]), add(c2, [0, 0, w]), tip)); P.add(bez(tip, add(c2, [0, 0, -w]), add(c1, [0, 0, -w]), b)); };
  leafL([-.05, yb - .1, .02], [-.62, .3, .25], [-.25, .25, .1], [-.55, .35, .2], .06);
  leafL([.05, yb - .1, -.02], [.58, .25, -.15], [.3, .2, -.05], [.5, .35, -.1], .05);
  return P;
} };

MODELS.steenmannetje = { name: 'Steenmannetje', group: 'verlies', tilt: [10, -22], build() {
  const P = new Pen(), R = rnd(5);
  // vijf platte keien op elkaar: elk een omtrek van voren en een rand rondom
  const stones = [[.7, .2, -.06, 0], [.56, .17, .05, 30], [.44, .15, -.04, 70], [.33, .13, .04, 20], [.22, .11, -.02, 110]];
  let y = -1;
  stones.forEach(([rx, ry, ox, rotA]) => {
    const c = [ox, y + ry, 0], rz = rx * (.7 + R() * .12), wob = R() * 6, flat = .55 + R() * .2;
    const k = a => 1 + .07 * Math.sin(3 * a + wob) + .04 * Math.sin(5 * a + wob * 2);
    const tf = p => add(p, c);
    const side = [], eq = [];
    for (let j = 0; j <= 120; j++) { const a = (90 + 3 * j) * D, yy = Math.sin(a) * ry * (Math.sin(a) < 0 ? flat + .3 : 1); side.push(tf([Math.cos(a) * rx * k(a), yy, 0])); }
    for (let j = 0; j <= 120; j++) { const a = (90 + 3 * j) * D; eq.push(tf([Math.cos(a) * rx * k(a) * .99, -ry * .12, Math.sin(a) * rz * k(a)])); }
    P.jump(side); P.add(eq);
    y += ry * (1 + flat + .3) - .02;
  });
  return P;
} };

MODELS.brief = { name: 'Brief in envelop', group: 'verlies', tilt: [10, -26], build() {
  const P = new Pen(), tf = p => rotZ(rotX(p, -8), 4);
  const x0 = .78, yb = -.62, yt = .2, th = .035;
  // envelop (achterkant met de vouwen), dikte en open klep
  P.add(rrect([0, (yb + yt) / 2, th], X, Y, 2 * x0, yt - yb, .03).map(tf)); P.jump(rrect([0, (yb + yt) / 2, -th], X, Y, 2 * x0, yt - yb, .03).map(tf));
  P.jump(poly([[-x0 + .02, yb + .02, th], [0, -.1, th], [x0 - .02, yb + .02, th]]).map(tf));
  P.jump(poly([[-x0 + .02, yt - .01, th], [-.12, -.16, th]]).map(tf)); P.jump(poly([[x0 - .02, yt - .01, th], [.12, -.16, th]]).map(tf));
  const ap = [0, yt + .42 * Math.cos(38 * D), -th - .42 * Math.sin(38 * D)];
  P.jump(poly([[-x0 + .01, yt, -th], ap, [x0 - .01, yt, -th]]).map(tf));
  // hartje als zegel
  const hc = [0, -.13, th + .004], hs = .085;
  P.jump(bez(add(hc, [0, -hs, 0]), add(hc, [-hs * 1.4, 0, 0]), add(hc, [-hs * .7, hs * 1.1, 0]), add(hc, [0, hs * .45, 0])).map(tf));
  P.add(bez(add(hc, [0, hs * .45, 0]), add(hc, [hs * .7, hs * 1.1, 0]), add(hc, [hs * 1.4, 0, 0]), add(hc, [0, -hs, 0])).map(tf));
  // de brief steekt er half uit, met een paar regels handschrift
  const lt = p => tf(rotZ(p, -3)), lx = .62, ly1 = .9;
  P.jump(poly([[-lx, yt - .02, 0], [-lx, ly1, 0], [lx, ly1, 0], [lx, yt - .02, 0]]).map(lt));
  [[.74, .9], [.6, 1], [.46, .55]].forEach(([y, f]) => {
    const o = []; for (let k = 0; k <= 160; k++) { const t = k / 160, x = -lx + .1 + (2 * lx - .2) * f * t, ph = t * Math.PI * 2 * 9 * f; o.push([x + .018 * Math.cos(ph), y + .028 * Math.sin(ph) + .01 * Math.sin(t * 7), .004]); }
    P.jump(o.map(lt));
  });
  return P;
} };

MODELS.bootje = { name: 'Papieren bootje', group: 'verlies', tilt: [16, -30], build() {
  const P = new Pen();
  const tipL = [-1, -.1, 0], tipR = [1, -.1, 0], kL = [-.5, -.52, 0], kR = [.5, -.52, 0];
  const rim = s => bez(tipL, [-.45, -.1, .28 * s], [.45, -.1, .28 * s], tipR);
  // romp: twee zijkanten die in een kiel samenkomen
  P.add(rim(1)); P.add(poly([tipR, kR, kL, tipL])); P.add(rim(-1));
  P.jump(poly([[-.3, -.1, .2], [-.18, -.52, 0]])); P.jump(poly([[.3, -.1, .2], [.18, -.52, 0]]));
  // zeil: twee lagen die bovenin samenkomen
  const top = [0, .78, 0];
  P.jump(poly([[-.44, -.1, .12], top, [.44, -.1, .12]])); P.jump(poly([[-.44, -.1, -.12], top, [.44, -.1, -.12]]));
  P.jump(poly([[0, -.1, .2], [0, .5, .04]]));
  // water: golvende kringen
  [[1.25, .5, -.56], [1.55, .62, -.6]].forEach(([rx, rz, y], j) => { const o = []; for (let k = 0; k <= 240; k++) { const a = (90 + 1.5 * k) * D; o.push([rx * Math.cos(a), y + .025 * Math.sin(a * 9 + j), rz * Math.sin(a)]); } P.jump(o); });
  return P;
} };

// puzzelstuk: vierkant met nop (1), gat (-1) of rechte kant (0) per zijde
function puzzleOutline(s, edges) {
  const corners = [[-s, -s], [s, -s], [s, s], [-s, s]], o = [];
  edges.forEach((e, i) => {
    const a = corners[i], b = corners[(i + 1) % 4], d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(d[0], d[1]), u = [d[0] / L, d[1] / L], n = [u[1], -u[0]];
    const P2 = (t, off) => [a[0] + d[0] * t + n[0] * off, a[1] + d[1] * t + n[1] * off];
    o.push(P2(0, 0));
    if (!e) return;
    const g = .1 / (2 * s), nL = P2(.5 - g, 0), nR = P2(.5 + g, 0), c = P2(.5, e * .14), r = Math.hypot(nL[0] - c[0], nL[1] - c[1]);
    o.push(P2(.5 - g - .08, 0), nL);
    let aL = Math.atan2(nL[1] - c[1], nL[0] - c[0]), aR = Math.atan2(nR[1] - c[1], nR[0] - c[0]);
    // de lange weg om, aan de buitenkant (nop) of binnenkant (gat)
    let span = aR - aL; const outA = Math.atan2(n[1] * e, n[0] * e), mid = aL + span / 2;
    if (Math.cos(mid - outA) < 0) span = span > 0 ? span - 2 * Math.PI : span + 2 * Math.PI;
    for (let k = 1; k < 30; k++) { const aa = aL + span * k / 30; o.push([c[0] + r * Math.cos(aa), c[1] + r * Math.sin(aa)]); }
    o.push(nR, P2(.5 + g + .08, 0));
  });
  o.push(o[0]);
  return o;
}
MODELS.puzzel = { name: 'Twee puzzelstukjes', group: 'ethiek', tilt: [22, -18], build() {
  const P = new Pen(), dz = .06;
  const piece = (edges, tf) => {
    const ol = puzzleOutline(.36, edges);
    P.jump(poly(ol.map(([x, y]) => [x, y, dz])).map(tf)); P.jump(poly(ol.map(([x, y]) => [x, y, -dz])).map(tf));
    [[-.36, -.36], [.36, -.36], [.36, .36], [-.36, .36]].forEach(([x, y]) => P.jump(seg([x, y, dz], [x, y, -dz]).map(tf)));
  };
  piece([0, 1, -1, 0], p => add(rotY(rotX(p, -50), 6), [-.48, -.1, 0]));
  piece([1, 0, 0, -1], p => add(rotZ(rotY(rotX(p, -38), -14), 9), [.56, .2, .1]));
  return P;
} };

MODELS.bril = { name: 'Bril', group: 'ethiek', tilt: [12, -36], build() {
  const P = new Pen();
  const lens = s => {
    const c = [s * .4, 0, 0];
    P.jump(rrect(c, X, Y, .66, .5, .2)); P.jump(rrect(c, X, Y, .56, .4, .16));
    P.jump(seg(add(c, [-.14 * s, .07, .01]), add(c, [-.04 * s, .15, .01]))); P.jump(seg(add(c, [-.18 * s, -.01, .01]), add(c, [-.02 * s, .13, .01]))); // glans
  };
  lens(-1); lens(1);
  P.jump(bez([-.08, .12, 0], [-.04, .2, 0], [.04, .2, 0], [.08, .12, 0]));            // brug
  [-1, 1].forEach(s => {                                                           // neuspadjes
    P.jump(ell([s * .12, -.06, -.06], Y, Z, .07, .03, 0));
    // poten: naar achteren, met een haakje over het oor
    const a = [s * .73, .1, 0], b = [s * .78, .1, -1.05], e = [s * .76, -.24, -1.3];
    P.jump(rod(a, b, .045, Y)); P.add(bez(b, add(b, [0, 0, -.12]), add(e, [0, .1, .05]), e));
  });
  return P;
} };

MODELS.deur = { name: 'Deur op een kier', group: 'ethiek', tilt: [8, -24], build() {
  const P = new Pen(), W = .52, yb = -1.05, yt = 1.05;
  // kozijn met diepte
  P.add(poly([[-W - .1, yb, 0], [-W - .1, yt + .1, 0], [W + .1, yt + .1, 0], [W + .1, yb, 0]]));
  P.jump(poly([[-W, yb, 0], [-W, yt, 0], [W, yt, 0], [W, yb, 0]]));
  P.jump(poly([[-W, yt, 0], [-W, yt, -.16], [W, yt, -.16], [W, yt, 0]])); P.jump(seg([W, yt, -.16], [W, yb, -.16]));
  // deur, een stukje open (draait om de linkerkant)
  const ang = 32, hinge = [-W, 0, 0], tf = p => add(rotY(sub(p, hinge), ang), hinge), dw = 2 * W - .02, t = .05;
  P.jump(poly([[-W, yb + .02, 0], [-W + dw, yb + .02, 0], [-W + dw, yt - .02, 0], [-W, yt - .02, 0], [-W, yb + .02, 0]]).map(tf));
  P.jump(poly([[-W + dw, yb + .02, 0], [-W + dw, yb + .02, t], [-W + dw, yt - .02, t], [-W + dw, yt - .02, 0]]).map(tf));
  P.jump(poly([[-W + dw, yt - .02, t], [-W + .02, yt - .02, t]]).map(tf));
  [[.48, .62], [-.42, .9]].forEach(([cy, h]) => P.jump(rrect([-W + dw / 2, cy, t + .003], X, Y, dw - .26, h, .05).map(tf)));
  const hp = [-W + dw - .12, 0, t + .01];
  P.jump(ell(hp, X, Y, .045, .07, 90).map(tf)); P.add(rod(add(hp, [0, 0, .07]), add(hp, [-.17, 0, .08]), .04, Y).map(tf));
  // licht dat door de kier op de vloer valt
  const g1 = tf([-W + dw, yb, 0]), g0 = [W, yb, 0];
  P.jump(poly([g0, [W + .35, yb, .95], [g1[0] + .2, yb, 1.05], g1]));
  return P;
} };

MODELS.brug = { name: 'Brug', group: 'ethiek', tilt: [14, -30], build() {
  const P = new Pen(), L = 1.15, H = .32, Wz = .3, rail = .3;
  const deckY = x => -.25 + H * Math.cos(x / L * Math.PI / 2);
  const line = (z, dy) => { const o = []; for (let k = 0; k <= 80; k++) { const x = -L + 2 * L * k / 80; o.push([x, deckY(x) + dy, z]); } return o; };
  [Wz, -Wz].forEach((z, i) => {
    P.jump(line(z, 0)); P.add(seg([L, deckY(L), z], [L, deckY(L) + rail * .8, z])); P.add(line(z, rail).reverse()); P.add(seg([-L, deckY(-L) + rail, z], [-L, deckY(-L), z]));
    for (let k = 1; k < 6; k++) { const x = -L + 2 * L * k / 6; P.jump(seg([x, deckY(x), z], [x, deckY(x) + rail, z])); }
  });
  [-L, L].forEach(x => P.jump(seg([x, deckY(x), Wz], [x, deckY(x), -Wz])));
  // boog eronder, aan de voorkant
  const arch = []; for (let k = 0; k <= 60; k++) { const a = Math.PI * k / 60; arch.push([-.85 * Math.cos(a), -.72 + .62 * Math.sin(a), Wz]); } P.jump(arch);
  // water
  [0, 1].forEach(j => { const o = []; for (let k = 0; k <= 120; k++) { const x = -1.3 + 2.6 * k / 120; o.push([x, -.78 - j * .1 + .025 * Math.sin(x * 14 + j * 2), .1 + j * .25]); } P.jump(o); });
  return P;
} };

MODELS.spiegel = { name: 'Handspiegel', group: 'ethiek', tilt: [10, -30], build() {
  const P = new Pen(), tf = p => rotZ(rotX(p, -14), 14), c = [0, .3, 0];
  P.add(ell(c, X, Y, .56, .7, 270).map(tf)); P.jump(ell(add(c, [0, 0, .02]), X, Y, .46, .6, 270).map(tf));
  P.jump(ell(add(c, [0, 0, -.06]), X, Y, .56, .7, 270).map(tf));
  [-1, 1].forEach(s => P.jump(seg([s * .56, .3, 0], [s * .56, .3, -.06]).map(tf)));
  P.jump(seg([-.2, .62, .03], [.02, .84, .03]).map(tf)); P.jump(seg([-.27, .5, .03], [.08, .84, .03]).map(tf));   // glans
  // handgreep met een ringetje onderaan
  const h0 = [0, -.38, -.03], h1 = [0, -1.2, -.03];
  P.jump(bez(add(h0, [-.1, 0, 0]), add(h0, [-.06, -.3, 0]), add(h1, [-.07, .3, 0]), add(h1, [-.06, 0, 0])).map(tf));
  P.add(arc(add(h1, [0, -.06, 0]), X, Y, .06, 90, -270).map(tf));
  P.add(bez(add(h1, [.06, 0, 0]), add(h1, [.07, .3, 0]), add(h0, [.06, -.3, 0]), add(h0, [.1, 0, 0])).map(tf));
  return P;
} };

MODELS.lantaarn = { name: 'Lantaarn', group: 'zingeving', tilt: [12, -28], build() {
  const P = new Pen(), s = .34, yb = -.92, yt = .42;
  // voet: plaat met dikte
  P.add(rrect([0, -1, 0], X, Z, .84, .84, .06)); P.jump(rrect([0, yb, 0], X, Z, .84, .84, .06));
  [[.42, .42], [-.42, .42], [.42, -.42]].forEach(([x, z]) => P.jump(seg([x - .02 * Math.sign(x), -1, z - .02 * Math.sign(z)], [x - .02 * Math.sign(x), yb, z - .02 * Math.sign(z)])));
  // vier stijlen en een bovenrand
  [[s, s], [-s, s], [s, -s], [-s, -s]].forEach(([x, z]) => P.jump(rod([x, yb, z], [x, yt, z], .05, X)));
  P.jump(rrect([0, yt, 0], X, Z, 2 * s + .1, 2 * s + .1, .04));
  P.jump(seg([-s, -.25, s], [s, -.25, s]));                                      // dwarsroede voor
  P.jump(seg([-.2, .1, s + .01], [-.05, .3, s + .01])); P.jump(seg([-.24, -.02, s + .01], [.0, .3, s + .01]));   // glans op het glas
  // dak: piramide met knop en draagring
  const ap = [0, .82, 0], cs = [[s + .06, s + .06], [-s - .06, s + .06], [-s - .06, -s - .06], [s + .06, -s - .06]];
  cs.forEach(([x, z]) => P.jump(seg([x, yt, z], ap)));
  P.jump(ring(.86, .07, 90)); P.jump(arc([0, 1.06, 0], X, Y, .14, -60, 240));
  // kaarsje met vlammetje binnenin
  const cr = .1, c0 = yb, c1 = -.42;
  P.jump(ring(c0, cr, 90)); P.add(seg(at(90, c0, cr), at(90, c1, cr))); P.add(ring(c1, cr, 90)); P.jump(seg(at(270, c1, cr), at(270, c0, cr)));
  const fl = [0, c1 + .04, 0], f2 = add(fl, [0, .26, 0]);
  P.jump(bez(fl, add(fl, [.09, .05, 0]), add(fl, [.04, .18, 0]), f2)); P.add(bez(f2, add(fl, [-.04, .18, 0]), add(fl, [-.09, .05, 0]), fl));
  P.add(bez(fl, add(fl, [0, .05, .09]), add(fl, [0, .18, .04]), f2)); P.add(bez(f2, add(fl, [0, .18, -.04]), add(fl, [0, .05, -.09]), fl));
  return P;
} };

MODELS.rugzak = { name: 'Rugzak', group: 'zingeving', tilt: [10, -38], build() {
  const P = new Pen(), hw = .48, yb = -.88, yt = .82, dz = .26;
  const outline = z => { const o = []; for (let k = 0; k <= 30; k++) o.push([hw - .1 + .1 * Math.cos(-k / 30 * Math.PI / 2), yb + .1 - .1 * Math.sin(k / 30 * Math.PI / 2) - .0, z].map((v, i) => i === 0 ? v : v)); return o; };
  // romp: voorkant en achterkant als afgeronde vorm
  const body = (z, sc) => { const o = []; const yr = yt - hw * sc;
    for (let k = 0; k <= 20; k++) { const a = -Math.PI / 2 + k / 20 * Math.PI / 2; o.push([(hw - .12) * sc + .12 * Math.cos(a), yb + .12 + .12 * Math.sin(a), z]); }
    for (let k = 0; k <= 50; k++) { const a = k / 50 * Math.PI; o.push([hw * sc * Math.cos(a), yr + hw * sc * Math.sin(a) * .9, z]); }
    for (let k = 0; k <= 20; k++) { const a = Math.PI + k / 20 * Math.PI / 2; o.push([-(hw - .12) * sc + .12 * Math.cos(a), yb + .12 + .12 * Math.sin(a), z]); }
    o.push(o[0]); return poly(o); };
  P.add(body(dz, 1)); P.jump(body(-dz, 1));
  [[hw, -.2], [-hw, -.2]].forEach(([x, y]) => P.jump(seg([x, y, dz], [x, y, -dz])));
  P.jump(seg([0, yt - .02, dz], [0, yt - .02, -dz]));
  // klep over de bovenkant, met twee riempjes en gespen
  const fz = dz + .02, flap = []; for (let k = 0; k <= 40; k++) { const t = k / 40, x = -hw + .02 + (2 * hw - .04) * t; flap.push([x, .42 - .26 * Math.sin(t * Math.PI), fz + .03 * Math.sin(t * Math.PI)]); } P.jump(flap);
  [-.2, .2].forEach(x => { P.jump(rrect([x, .02, fz + .02], X, Y, .09, .4, .03)); P.jump(rrect([x, -.12, fz + .04], X, Y, .13, .1, .02)); });
  // voorvak
  P.jump(rrect([0, -.55, dz + .1], X, Y, .7, .5, .1)); P.jump(rrect([0, -.55, dz + .01], X, Y, .7, .5, .1));
  P.jump(bez([-.33, -.36, dz + .1], [-.1, -.42, dz + .12], [.1, -.42, dz + .12], [.33, -.36, dz + .1]));
  // draaglus bovenop en twee schouderbanden aan de achterkant
  P.jump(bez([-.12, yt - .03, 0], [-.1, yt + .16, 0], [.1, yt + .16, 0], [.12, yt - .03, 0]));
  [-1, 1].forEach(s => { P.jump(bez([s * .2, .55, -dz], [s * .3, .3, -dz - .12], [s * .34, -.4, -dz - .1], [s * .32, -.72, -dz])); P.add(bez([s * .32, -.72, -dz], [s * .26, -.4, -dz - .07], [s * .2, .2, -dz - .08], [s * .1, .55, -dz])); });
  return P;
} };

MODELS.kiemplant = { name: 'Plantje in een potje', group: 'zingeving', tilt: [16, -22], build() {
  const P = new Pen(), R = rnd(4);
  const r0 = .3, r1 = .44, y0 = -1, y1 = -.3, rr = .5, y2 = -.12;
  P.add(ring(y0, r0, 90)); P.add(seg(at(90, y0, r0), at(90, y1, r1))); P.add(ring(y1, r1, 90));
  P.add(seg(at(90, y1, r1), at(90, y1, rr))); P.add(ring(y1, rr, 90)); P.add(seg(at(90, y1, rr), at(90, y2, rr))); P.add(ring(y2, rr, 90));
  [210, 330].forEach(a => { P.jump(seg(at(a, y0, r0), at(a, y1, r1))); P.jump(seg(at(a, y1, rr), at(a, y2, rr))); });
  // aarde: een licht hobbelige rand binnenin
  const soil = []; for (let k = 0; k <= 180; k++) { const a = (90 + 2 * k) * D; soil.push([.45 * Math.cos(a), y2 - .06 + .02 * Math.sin(a * 7) + .012 * Math.sin(a * 13), .45 * Math.sin(a)]); } P.jump(soil);
  // kiemplantje: steeltje met twee blaadjes en een knopje
  const base = [0, y2 - .06, 0], top = [.04, .5, .02];
  P.jump(bez(base, [.06, .05, 0], [-.05, .3, .02], top));
  const leaf = (t, s) => { const n = unit(cross(t, Z)), tip = add(top, mul(t, .55)); P.add(bez(top, add(top, add(mul(t, .15), mul(n, .16 * s))), add(top, add(mul(t, .42), mul(n, .14 * s))), tip)); P.add(bez(tip, add(top, add(mul(t, .38), mul(n, -.05 * s))), add(top, add(mul(t, .12), mul(n, -.04 * s))), top)); P.add(bez(top, add(top, mul(t, .2)), add(top, mul(t, .35)), add(top, mul(t, .45)))); P.add(bez(add(top, mul(t, .45)), add(top, mul(t, .35)), add(top, mul(t, .2)), top)); };
  leaf(unit([-1, .55, .25]), 1); leaf(unit([1, .5, -.2]), -1);
  P.add(bez(top, add(top, [.03, .06, 0]), add(top, [.05, .1, 0]), add(top, [.02, .16, .01]))); P.add(bez(add(top, [.02, .16, .01]), add(top, [-.04, .1, 0]), add(top, [-.02, .05, 0]), top));
  return P;
} };

MODELS.koffie = { name: 'Kopje koffie', group: 'nabijheid', tilt: [20, -24], build() {
  const P = new Pen();
  // schoteltje
  P.add(ring(-1, .32, 90)); P.add(revolve(t => [.32 + .55 * t, -1 + .08 * t * t], 1, 260, 90)); P.add(ring(-.92, .87, 90));
  P.jump(ring(-.955, .36, 90));
  // kopje: naar boven toe wijder, met dikke rand
  const cr = y => .3 + .2 * Math.pow((y + .94) / .74, .8), yA = -.94, yB = -.2;
  const mer = (a, up) => { const o = []; for (let k = 0; k <= 50; k++) { const y = up ? yA + (yB - yA) * k / 50 : yB - (yB - yA) * k / 50; o.push(at(a, y, cr(y))); } return o; };
  P.jump(ring(yA, cr(yA), 90)); P.add(mer(90, true)); P.add(ring(yB, cr(yB), 90)); P.jump(ring(yB - .02, cr(yB) - .04, 90));
  [210, 330].forEach(a => P.jump(mer(a, false)));
  P.jump(ring(-.32, cr(-.32) - .05, 90));                                        // koffie
  // oor
  const h0 = [cr(-.36) - .01, -.36, 0], h1 = [cr(-.72) - .01, -.72, 0];
  P.jump(bez(h0, [.78, -.32, 0], [.82, -.74, 0], h1)); P.jump(bez(add(h0, [0, -.07, 0]), [.68, -.4, 0], [.7, -.67, 0], add(h1, [0, .07, 0])));
  // damp: twee kringelende sliertjes
  [[-.12, .02, 0], [.12, -.04, .5]].forEach(([x, z, ph]) => { const o = []; for (let k = 0; k <= 80; k++) { const t = k / 80; o.push([x + .07 * Math.sin(t * Math.PI * 3 + ph), -.16 + .78 * t, z + .04 * Math.cos(t * Math.PI * 2)]); } P.jump(o); });
  return P;
} };

MODELS.bankje = { name: 'Bankje', group: 'nabijheid', tilt: [14, -30], build() {
  const P = new Pen(), L = 1.05, ys = -.36, w = .06;
  // twee zijstukken: achterpoot loopt door als rugstijl, voorpoot tot de armleuning
  [-1, 1].forEach(s => {
    const x = s * (L - .06), bar = (p, q, ww) => P.jump(rod([x, p[0], p[1]], [x, q[0], q[1]], ww || w, unit(cross(unit(sub([x, q[0], q[1]], [x, p[0], p[1]])), X))));
    bar([-1, -.36], [.62, -.5]); bar([-1, .36], [-.1, .38]); bar([ys - .07, .38], [ys - .07, -.4], .05);
    bar([-.08, -.44], [-.1, .32], .05); P.add(arc([x, -.15, .38], Z, Y, .065, 90, -210));
  });
  // latten van de zitting en de rugleuning
  [.28, .1, -.08, -.26].forEach(z => P.jump(rrect([0, ys, z], X, Z, 2 * L, .14, .03)));
  const bd = unit([0, 1.62, -.14]);
  [.08, .3, .52].forEach(t => { const c = [0, ys + .1 + (.62 - ys) * t, -.4 - .1 * t]; P.jump(rrect(c, X, bd, 2 * L, .15, .03)); });
  return P;
} };

MODELS.kom = { name: 'Gelijmde kom (kintsugi)', group: 'zingeving', tilt: [26, -20], build() {
  const P = new Pen(), R = rnd(9);
  const br = y => .3 + .66 * Math.sin(Math.min(1, (y + .66) / .86) * Math.PI / 2), yR = .2, yF = -.66;
  P.add(ring(-.76, .28, 90)); P.add(seg(at(90, -.76, .28), at(90, yF, .3)));
  const mer = (a, up) => { const o = []; for (let k = 0; k <= 50; k++) { const y = up ? yF + (yR - yF) * k / 50 : yR - (yR - yF) * k / 50; o.push(at(a, y, br(y))); } return o; };
  P.add(ring(yF, .3, 90)); let up = true;
  for (let k = 0; k < 8; k++) { const a = 90 + k * 45; P.add(mer(a, up)); up = !up; P.add(arc([0, up ? yF : yR, 0], X, Z, br(up ? yF : yR), a, a + 45)); }
  P.jump(ring(yR, br(yR), 90)); P.jump(ring(yR - .005, br(yR) - .07, 90));
  const crack = (a0, y0, y1, n, wob) => { const o = []; let a = a0; for (let k = 0; k <= n; k++) { const y = y0 + (y1 - y0) * k / n; a += (k % 2 ? 1 : -1) * wob * (.5 + R()); o.push(at(a, y, br(y) + .006)); } return o; };
  const c1 = crack(112, yR, -.6, 9, 7); P.jump(c1);
  const mid = c1[4], ma = Math.atan2(mid[2], mid[0]) / D; P.jump([mid, ...crack(ma, mid[1], -.3, 4, 8).slice(1)]);
  P.jump(crack(48, yR, -.15, 6, 6));
  return P;
} };

// Opengeslagen laptop: een dunne onderkant met toetsenbord en touchpad, en een
// scherm dat iets naar achteren helt (scharnieren aan de achterrand).
MODELS.laptop = { name: 'Opengeslagen laptop', tilt: [22, -26], build() {
  const P = new Pen(), bx = 1, bz = .66, y0 = -.6, y1 = -.52, ys = y1 + .003;
  // onderkant: bovenvlak, ondervlak en de drie zichtbare hoekribben
  P.add(rrect([0, y1, 0], X, Z, 2 * bx, 2 * bz, .07)); P.jump(rrect([0, y0, 0], X, Z, 2 * bx, 2 * bz, .07));
  [[bx, bz], [-bx, bz], [bx, -bz]].forEach(([x, z]) => P.jump(seg([x - .02 * Math.sign(x), y1, z - .02 * Math.sign(z)], [x - .02 * Math.sign(x), y0, z - .02 * Math.sign(z)])));
  P.jump(ell([0, ys, bz - .002], X, Z, .13, .035, 180, 360, 40));                  // duimgreep aan de voorrand
  [.08, .3].forEach(z => P.jump(rrect([bx + .002, (y0 + y1) / 2, z], Z, Y, .12, .026, .012)));   // poortjes aan de zijkant
  // toetsenbord: drie rijen toetsen en een rij met de spatiebalk
  const kx = .86, gap = .035, kh = .1, row = (z, widths) => {
    const tot = widths.reduce((s, w) => s + w, 0), unitW = (2 * kx - gap * (widths.length - 1)) / tot; let x = -kx;
    widths.forEach(w => { const ww = w * unitW; P.jump(rrect([x + ww / 2, ys, z], X, Z, ww, kh, .016)); x += ww + gap; });
  };
  row(-.5, Array(10).fill(1)); row(-.365, Array(10).fill(1)); row(-.23, [1.4, 1, 1, 1, 1, 1, 1, 1, 1.6]); row(-.095, [1, 1, 5, 1, 1]);
  P.jump(rrect([0, ys, .3], X, Z, .66, .36, .045));                                 // touchpad
  // scharnieren: twee rolletjes aan de achterrand
  const hz = -bz + .05, hy = y1 + .035, hr = .035;
  [[-.78, -.5], [.5, .78]].forEach(([x0, x1]) => {
    P.jump(arc([x0, hy, hz], Z, Y, hr, 90, 450)); P.add(seg([x0, hy + hr, hz], [x1, hy + hr, hz]));
    P.add(arc([x1, hy, hz], Z, Y, hr, 90, 630)); P.add(seg([x1, hy - hr, hz], [x0, hy - hr, hz]));
  });
  // scherm: helt 14° naar achteren, met dikte, rand en een cameraatje bovenin
  const v = rotX(Y, -14), n = rotX(Z, -14), W = 2 * bx - .04, H = 1.34, t = .045;
  const L = (x, s, d) => add([x, hy, hz], add(mul(v, s), mul(n, d)));
  const lc = d => L(0, .03 + H / 2, d);
  P.jump(rrect(lc(t / 2), X, v, W, H, .07)); P.jump(rrect(lc(-t / 2), X, v, W, H, .07));
  [[-1, 1], [1, 1], [1, -1]].forEach(([sx, sy]) => P.jump(seg(L(sx * (W / 2 - .02), .03 + H / 2 + sy * (H / 2 - .02), t / 2), L(sx * (W / 2 - .02), .03 + H / 2 + sy * (H / 2 - .02), -t / 2))));
  const sc = L(0, .03 + H / 2 - .015, t / 2 + .003);
  P.jump(rrect(sc, X, v, W - .16, H - .2, .025));                                    // beeldscherm in de rand
  P.jump(arc(L(0, .03 + H - .05, t / 2 + .003), X, v, .016, 90, 450));               // cameraatje
  // glans op het scherm
  P.jump(seg(L(-.72, .03 + H * .62, t / 2 + .004), L(-.5, .03 + H * .86, t / 2 + .004)));
  P.jump(seg(L(-.74, .03 + H * .48, t / 2 + .004), L(-.38, .03 + H * .88, t / 2 + .004)));
  return P;
} };

// ═══════════════════════════════════════════════════════════════════════
// Zorg voor mensen met een verstandelijke beperking: concrete, tastbare
// voorwerpen bij verlies, ethiek en zingeving, te begrijpen zonder veel woorden.
// ═══════════════════════════════════════════════════════════════════════
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// lijn zonder de stukken die achter een vorm vallen (vooraanzicht, x/y)
function clipOut(pts, tests) {
  const runs = []; let cur = [], first = null;
  pts.forEach((p, k) => {
    if (tests.some(f => f(p))) { if (cur.length > 1) runs.push(cur); cur = []; }
    else { if (!k) first = cur; cur.push(p); }
  });
  if (cur.length > 1) runs.push(cur);
  if (runs.length > 1 && runs[0] === first && runs[runs.length - 1] === cur && len(sub(pts[0], pts[pts.length - 1])) < 1e-6) { const l = runs.pop(); runs[0] = [...l, ...first.slice(1)]; }
  return runs;
}
const inEll = (c, rx, ry, rot) => { const cr = Math.cos((rot || 0) * D), sr = Math.sin((rot || 0) * D); return p => { const dx = p[0] - c[0], dy = p[1] - c[1], a = (dx * cr + dy * sr) / rx, b = (dy * cr - dx * sr) / ry; return a * a + b * b < 1; }; };
// strook langs een lijn, in het vlak loodrecht op 'up'; breedte w of w(t)
function band(pts, w, up) {
  const n = pts.length - 1, A = [], B = [];
  pts.forEach((p, k) => { const d = unit(sub(pts[Math.min(n, k + 1)], pts[Math.max(0, k - 1)])), s = mul(unit(cross(d, up || Z)), (typeof w === 'function' ? w(k / n) : w) / 2); A.push(add(p, s)); B.push(sub(p, s)); });
  return [...A, ...B.reverse(), A[0]];
}

// Knuffelbeer: troost en houvast, ook bij rouw.
MODELS.knuffel = { name: 'Knuffelbeer', group: 'verlies', tilt: [6, -20], build() {
  const P = new Pen(), hc = [0, .5, 0], hr = .36, eo = .35, er = .13;
  const th = Math.acos((eo * eo + hr * hr - er * er) / (2 * eo * hr)) / D, ph = 180 - Math.acos((eo * eo + er * er - hr * hr) / (2 * eo * er)) / D;
  const eC = a => [eo * Math.cos(a * D), hc[1] + eo * Math.sin(a * D), 0];
  // hoofd en oren als één omtrek
  P.add(arc(hc, X, Y, hr, -90, 48 - th)); P.add(arc(eC(48), X, Y, er, 48 - ph, 48 + ph));
  P.add(arc(hc, X, Y, hr, 48 + th, 132 - th)); P.add(arc(eC(132), X, Y, er, 132 - ph, 132 + ph));
  P.add(arc(hc, X, Y, hr, 132 + th, 270));
  const inHead = inEll(hc, hr, hr);
  [48, 132].forEach(a => clipOut(arc(add(eC(a), [0, 0, .01]), X, Y, .068, 0, 360), [inHead]).forEach(r => P.jump(r)));
  // snuit, neus, mond en ogen
  const fz = .1;
  P.jump(ell([0, .38, fz], X, Y, .16, .12, 90));
  P.jump(ell([0, .44, fz + .02], X, Y, .055, .033, 90)); P.add(ell([0, .44, fz + .02], X, Y, .025, .014, 90));
  P.jump(seg([0, .407, fz + .02], [0, .36, fz + .02])); P.add(bez([0, .36, fz + .02], [-.02, .32, fz + .02], [-.07, .32, fz + .02], [-.09, .36, fz + .02]));
  P.jump(bez([0, .36, fz + .02], [.02, .32, fz + .02], [.07, .32, fz + .02], [.09, .36, fz + .02]));
  [-1, 1].forEach(s => { P.jump(arc([s * .14, .58, fz], X, Y, .032, 90, 450)); P.add(arc([s * .14, .58, fz], X, Y, .013, 90, 450)); });
  // lijf met de armen en voeten ervoor
  const arms = [-1, 1].map(s => ({ s, c: [s * .43, -.16, .08], rx: .31, ry: .13, rot: -52 * s }));
  const feet = [-1, 1].map(s => ({ s, c: [s * .27, -.86, .28], rx: .17, ry: .19 }));
  const inArm = arms.map(a => inEll(a.c, a.rx, a.ry, a.rot)), inFoot = feet.map(f => inEll(f.c, f.rx, f.ry));
  clipOut(ell([0, -.34, 0], X, Y, .47, .5, 90, 450, 260), [inHead, ...inArm, ...inFoot]).forEach(r => P.jump(r));
  clipOut(ell([0, -.44, .1], X, Y, .25, .27, 90, 450, 140), inFoot).forEach(r => P.jump(r));             // buik
  arms.forEach(a => {
    const u = rotZ(X, a.rot), v = rotZ(Y, a.rot);
    clipOut(ell(a.c, u, v, a.rx, a.ry, 90, 450, 140), [inHead]).forEach(r => P.jump(r));
    P.jump(ell(add(add(a.c, mul(u, a.s * .19)), [0, 0, .01]), u, v, .085, .07, 90, 450, 60));           // pootkussen
  });
  feet.forEach(f => {
    P.jump(bez([f.s * .42, -.56, 0], [f.s * .48, -.66, .08], [f.s * .47, -.78, .2], [f.s * .44, -.86, .28]));   // been naar voren
    P.jump(ell(f.c, X, Y, f.rx, f.ry, 90, 450, 120)); P.jump(ell(add(f.c, [0, -.04, .01]), X, Y, .09, .085, 90, 450, 60));
    [-1, 0, 1].forEach(k => P.jump(arc(add(f.c, [k * .07, .1 - Math.abs(k) * .015, .01]), X, Y, .027, 90, 450)));
  });
  // strikje
  const bw = [0, .11, .2];
  [-1, 1].forEach(s => { P.jump(bez(bw, add(bw, [s * .08, .13, .02]), add(bw, [s * .24, .12, 0]), add(bw, [s * .23, 0, 0]))); P.add(bez(add(bw, [s * .23, 0, 0]), add(bw, [s * .22, -.11, 0]), add(bw, [s * .08, -.08, .02]), bw)); });
  P.jump(arc(bw, X, Y, .035, 90, 450));
  [-1, 1].forEach(s => P.jump(bez(add(bw, [s * .02, -.03, 0]), add(bw, [s * .06, -.1, .01]), add(bw, [s * .05, -.17, .02]), add(bw, [s * .11, -.25, .02]))));
  return P;
} };

// Herinneringsdoos: bij rouw tastbaar herinneren (een foto, een veertje).
MODELS.herinneringsdoos = { name: 'Herinneringsdoos', group: 'verlies', tilt: [24, -24], build() {
  const P = new Pen(), bx = .78, bz = .46, y0 = -.92, y1 = -.4, ym = (y0 + y1) / 2;
  P.add(rrect([0, y1, 0], X, Z, 2 * bx, 2 * bz, .05)); P.jump(rrect([0, y0, 0], X, Z, 2 * bx, 2 * bz, .05));
  [[bx, bz], [-bx, bz], [bx, -bz]].forEach(([x, z]) => P.jump(seg([x - .015 * Math.sign(x), y1, z - .015 * Math.sign(z)], [x - .015 * Math.sign(x), y0, z - .015 * Math.sign(z)])));
  P.jump(rrect([0, y1, 0], X, Z, 2 * bx - .07, 2 * bz - .07, .03));                                     // wanddikte
  // naamkaartje met een regel handschrift
  P.jump(rrect([0, ym, bz + .004], X, Y, .66, .24, .04));
  const hw = []; for (let k = 0; k <= 140; k++) { const t = k / 140, a = t * Math.PI * 14; hw.push([-.24 + .48 * t + .016 * Math.cos(a), ym + .024 * Math.sin(a) + .01 * Math.sin(t * 8), bz + .007]); } P.jump(hw);
  // deksel staat open (scharnier aan de achterrand), met een hartje aan de binnenkant
  const v = rotX(Y, -14), n = rotX(Z, -14), hg = [0, y1, -bz], dl = .11, Ld = (x, s, d) => add(hg, add([x, 0, 0], add(mul(v, s), mul(n, d))));
  P.jump(rrect(Ld(0, bz, 0), X, v, 2 * bx + .03, 2 * bz + .03, .05)); P.jump(rrect(Ld(0, bz, dl), X, v, 2 * bx + .03, 2 * bz + .03, .05));
  [[-1, 1], [1, 1], [1, -1]].forEach(([sx, sy]) => P.jump(seg(Ld(sx * bx, bz + sy * bz, 0), Ld(sx * bx, bz + sy * bz, dl))));
  P.jump(rrect(Ld(0, bz, dl), X, v, 2 * bx - .04, 2 * bz - .04, .03));
  const hp = (x, y) => Ld(x * .19, bz + .03 + y * .19, .02);
  P.jump(bez(hp(0, -1), hp(-1.4, 0), hp(-.7, 1.1), hp(0, .45))); P.add(bez(hp(0, .45), hp(.7, 1.1), hp(1.4, 0), hp(0, -1)));
  // inhoud: wat in de doos zit, valt achter de wand
  const put = pts => clipOut(pts, [p => p[1] < y1 + .004]).forEach(r => P.jump(r));
  const ft = p => add(rotY(rotX(p, -16), 12), [-.34, y0 + .04, -.16]), pw = .62, ph = 1.1;
  put(rrect([0, ph / 2, 0], X, Y, pw, ph, .03).map(ft)); put(rrect([0, ph / 2 + .05, .003], X, Y, pw - .1, ph - .24, .02).map(ft));
  put(ell([0, .86, .005], X, Y, .085, .1, -90).map(ft));                                                 // foto: hoofd en schouders
  put([...bez([-.2, .58, .005], [-.19, .68, .005], [-.1, .7, .005], [-.04, .73, .005]), ...bez([-.04, .73, .005], [-.02, .71, .005], [.02, .71, .005], [.04, .73, .005]).slice(1), ...bez([.04, .73, .005], [.1, .7, .005], [.19, .68, .005], [.2, .58, .005]).slice(1)].map(ft));
  const fb = [.34, y0 + .08, .1], fe = [.7, .36, -.12], fd = unit(sub(fe, fb)), fs = unit(cross(Z, fd)), fl = len(sub(fe, fb)), fp = (t, w) => add(fb, add(mul(fd, t * fl), mul(fs, w)));
  put(seg(fp(0, 0), fp(1, 0)));                                                                          // veertje
  put([...bez(fp(.32, 0), fp(.4, .13), fp(.85, .12), fp(1, 0)), ...bez(fp(1, 0), fp(.9, -.1), fp(.75, -.12), fp(.68, -.11)).slice(1), fp(.64, -.05), ...bez(fp(.62, -.12), fp(.5, -.13), fp(.38, -.1), fp(.32, 0))]);
  return P;
} };

// Ballon: bij een afscheid samen iets loslaten.
MODELS.ballon = { name: 'Ballon', group: 'verlies', tilt: [6, -20], build() {
  const P = new Pen(), yc = .36, H = .64, R = .54;
  const pr = t => { const q = t * Math.PI; return [R * Math.sin(q) * (1 - .15 * Math.cos(q)), yc - H * Math.cos(q) - .06 * Math.exp(-Math.pow(q / .45, 2))]; };
  const mer = (a, up) => { const o = []; for (let k = 0; k <= 120; k++) { const [r, y] = pr(up ? k / 120 : 1 - k / 120); o.push(at(a, y, r)); } return o; };
  P.add(mer(0, true)); P.add(mer(180, false));                                                          // omtrek
  P.add(mer(122, true)); P.add(mer(58, false));                                                         // twee lijnen over de voorkant
  const gl = []; for (let k = 0; k <= 30; k++) { const [r, y] = pr(.6 + .2 * k / 30); gl.push(at(150 - 14 * k / 30, y, r * 1.01)); } P.jump(gl);   // glans
  // knoopje en een touwtje dat meewaait
  const b = [0, yc - H - .06, 0];
  P.jump(poly([b, [-.05, b[1] - .07, .01], [.05, b[1] - .07, -.01], b])); P.add(seg(b, [0, b[1] - .07, 0]));
  const s = []; for (let k = 0; k <= 160; k++) { const t = k / 160; s.push([.12 * t + .07 * Math.sin(t * Math.PI * 3) * t, b[1] - .07 - .82 * t, .12 * t + .03 * Math.sin(t * Math.PI * 2)]); } P.add(s);
  return P;
} };

// Bed met bedhekken: veiligheid of vrijheid? (vrijheidsbeperking)
MODELS.bedhekken = { name: 'Bed met bedhekken', group: 'ethiek', tilt: [16, -34], build() {
  const P = new Pen(), L = 1.05, W = .46, mt = -.28, fy = -.46, fl = -.92;
  // matras op het onderstel, poten met wieltjes
  P.add(rrect([0, mt, 0], X, Z, 2 * L, 2 * W, .08)); P.jump(rrect([0, fy, 0], X, Z, 2 * L, 2 * W, .08));
  [[L, W], [-L, W], [L, -W]].forEach(([x, z]) => P.jump(seg([x - .023 * Math.sign(x), mt, z - .023 * Math.sign(z)], [x - .023 * Math.sign(x), fy, z - .023 * Math.sign(z)])));
  [[1, 1], [-1, 1], [1, -1]].forEach(([sx, sz]) => { const x = sx * (L - .1), z = sz * (W - .06); P.jump(seg([x, fy, z], [x, fl + .12, z])); P.add(arc([x, fl + .06, z], X, Y, .06, 90, 450)); });
  // hoofd- en voeteneinde
  const end = (x, ytop) => {
    const h = ytop - fy + .1, c = [x, ytop - h / 2, 0], o = [.05 * Math.sign(x), 0, 0];
    P.jump(rrect(c, Z, Y, 2 * W + .12, h, .1)); P.jump(rrect(add(c, o), Z, Y, 2 * W + .12, h, .1));
    [-1, 1].forEach(sz => { const p = [x, ytop - .03, sz * (W + .03)]; P.jump(seg(p, add(p, o))); });
  };
  end(-L - .04, .4); end(L + .04, .02);
  // bedhekken aan beide kanten (hoofdeind), voor met spijlen
  const rail = (z, spijlen) => {
    const xa = -.8, xb = .3, yA = .18, yB = -.02;
    P.jump(rod([xa, yA, z], [xb, yA, z], .04, Y)); P.jump(seg([xa, yB, z], [xb, yB, z]));
    [xa, xb].forEach(x => P.jump(rod([x, fy, z], [x, yA, z], .035, X)));
    if (spijlen) for (let k = 1; k < 4; k++) { const x = xa + (xb - xa) * k / 4; P.jump(seg([x, yB, z], [x, yA, z])); }
  };
  rail(W + .05, true); rail(-W - .05, false);
  // kussen en omgeslagen deken
  P.jump(rrect([-.74, mt + .06, 0], Z, X, .76, .4, .15));
  P.jump(bez([-.3, mt + .005, -W + .04], [-.28, mt + .04, -W * .3], [-.32, mt + .04, W * .3], [-.3, mt + .005, W - .01])); P.add(seg([-.3, mt + .005, W - .01], [-.3, fy + .03, W + .003]));
  return P;
} };

// Sleutelbos: een eigen sleutel, een eigen huis; en wie doet de deur op slot?
MODELS.sleutelbos = { name: 'Sleutelbos', group: 'ethiek', tilt: [12, -24], build() {
  const P = new Pen(), C = [-.05, .55, 0], Rr = .34, th = .022, under = [];
  // iets dat aan de ring hangt: gat op de ring (hoek a), uitgewaaierd in richting phi
  const hang = (a, phi) => {
    const A = [C[0] + Rr * Math.cos(a * D), C[1] + Rr * Math.sin(a * D), 0], d = [Math.cos(phi * D), Math.sin(phi * D), 0], s = [-d[1], d[0], 0];
    return { m: p => add(A, add(mul(d, p[0]), add(mul(s, p[1]), [0, 0, p[2]]))), loc: p => [dot(sub(p, A), d), dot(sub(p, A), s)] };
  };
  const plate = (o2, m) => { const f = poly(o2.map(([x, y]) => m([x, y, th]))), b = poly(o2.map(([x, y]) => m([x, y, -th]))); P.jump(f); P.add(seg(f[f.length - 1], b[b.length - 1])); P.add(b.slice().reverse()); };
  const hole = (m, r) => P.jump(arc([0, 0, th], X, Y, r, 0, 360).map(m));
  // sleutel: ronde kop met gat (gat in de oorsprong), steel en baard met tanden
  const key = (h, Rb, ln, hw, teeth) => {
    const cx = Rb - .08, ja = Math.asin(hw / Rb) / D, xe = cx + Rb + ln, o = [];
    for (let a = -ja; a >= -360 + ja; a -= 6) o.push([cx + Rb * Math.cos(a * D), Rb * Math.sin(a * D)]);
    o.push([cx + Rb * Math.cos(ja * D), hw], [xe - .03, hw], [xe, hw - .03], [xe, -hw]);
    teeth.forEach(([dx, dep]) => o.push([xe - dx, -hw - dep]));
    o.push([cx + Rb * Math.cos(ja * D), -hw]);
    plate(o, h.m); hole(h.m, .05);
    P.jump(seg(h.m([cx + Rb + .05, 0, th + .002]), h.m([xe - .07, 0, th + .002])));                     // groef
    under.push(p => { const [x, y] = h.loc(p); return y < 0 && (x - cx) ** 2 + y * y < Rb * Rb && x * x + y * y > .0025; });
  };
  key(hang(-140, -128), .2, .62, .055, [[0, .13], [.05, .13], [.08, .07], [.12, .07], [.15, .14], [.2, .14], [.23, .08], [.28, .11], [.31, .11], [.34, 0]]);
  key(hang(-90, -92), .16, .5, .045, [[0, .09], [.04, .12], [.08, .06], [.12, .1], [.16, .05], [.2, .1], [.24, .04], [.27, 0]]);
  // label met een huisje
  const tg = hang(-40, -50);
  P.jump(rrect([.21, 0, th], X, Y, .56, .36, .08).map(tg.m)); P.add(seg(tg.m([.21, -.18, th]), tg.m([.21, -.18, -th]))); P.add(rrect([.21, 0, -th], X, Y, .56, .36, .08).map(tg.m));
  hole(tg.m, .04);
  const hs = pts => P.jump(poly(pts.map(([hx, hy]) => tg.m([.27 - hy, hx, th + .002]))));
  hs([[-.09, -.09], [.09, -.09], [.09, .03], [0, .11], [-.09, .03], [-.09, -.09]]); hs([[-.025, -.09], [-.025, -.02], [.025, -.02], [.025, -.09]]);
  under.push(p => { const [x, y] = tg.loc(p); return y < 0 && Math.abs(x - .21) < .28 && Math.abs(y) < .18 && x * x + y * y > .0016; });
  // sleutelring (twee windingen): door de gaatjes, aan één kant onder de sleutel langs
  [[0, 0], [.014, .006]].forEach(([dz, dr]) => clipOut(arc([C[0], C[1], dz], X, Y, Rr + dr, -90, 270), under).forEach(r => P.jump(r)));
  return P;
} };

// Weekdoos voor medicijnen: medicatie, toestemming en eigen regie.
MODELS.medicijnen = { name: 'Medicijndoos voor de week', group: 'ethiek', tilt: [32, -22], build() {
  const P = new Pen(), n = 7, cw = .28, Wt = n * cw, x0 = -Wt / 2, zd = .27, y0 = -.32, y1 = 0, yl = y1 + .015, dp = 2 * zd - .03, open = 3;
  P.add(rrect([0, y1, 0], X, Z, Wt, 2 * zd, .05)); P.jump(rrect([0, y0, 0], X, Z, Wt, 2 * zd, .05));
  [[Wt / 2, zd], [-Wt / 2, zd], [Wt / 2, -zd]].forEach(([x, z]) => P.jump(seg([x - .015 * Math.sign(x), y1, z - .015 * Math.sign(z)], [x - .015 * Math.sign(x), y0, z - .015 * Math.sign(z)])));
  // dagletters op de voorkant (maandag t/m zondag)
  const LT = { M: [[-1, -1], [-1, 1], [0, -.2], [1, 1], [1, -1]], W: [[-1, 1], [-.5, -1], [0, .4], [.5, -1], [1, 1]], V: [[-1, 1], [0, -1], [1, 1]], Z: [[-1, 1], [1, 1], [-1, -1], [1, -1]],
    D: [[-.8, -1], [-.8, 1], ...Array.from({ length: 13 }, (_, k) => { const a = (90 - k * 15) * D; return [-.8 + 1.6 * Math.cos(a), Math.sin(a)]; }).slice(1)] };
  'MDWDVZZ'.split('').forEach((ch, k) => {
    const cx = x0 + (k + .5) * cw, ym = (y0 + y1) / 2 - .01;
    P.jump(poly(LT[ch].map(([x, y]) => [cx + x * .05, ym + y * .075, zd + .004])));
    if (k) P.jump(seg([x0 + k * cw, y1 - .01, zd + .002], [x0 + k * cw, y0 + .03, zd + .002]));       // groefje tussen de vakjes
    if (k !== open) { P.jump(rrect([cx, yl, 0], X, Z, cw - .035, dp, .04)); P.add(arc([cx, yl, dp / 2], X, Z, .045, 180, 0)); return; }
    // dit vakje staat open: deksel omhoog, de pillen liggen ervoor klaar
    const hg = [cx, yl, -dp / 2], v = rotX(Z, -105);
    P.jump(rrect(add(hg, mul(v, dp / 2)), X, v, cw - .035, dp, .04)); P.add(arc(add(hg, mul(v, dp)), X, v, .045, 180, 0));
    P.jump(rrect([cx, y1 + .003, 0], X, Z, cw - .07, 2 * zd - .07, .03));
    const tb = [cx - .08, y0, zd + .26];
    P.jump(ell(tb, X, Z, .065, .065, 90)); P.add(ell(add(tb, [0, .03, 0]), X, Z, .065, .065, 90)); P.jump(seg(add(tb, [-.055, .031, 0]), add(tb, [.055, .031, 0])));
    const ca = [cx + .08, y0 + .035, zd + .36], cb = [cx + .22, y0 + .035, zd + .2], cd = unit(sub(cb, ca)), cs = unit(cross(cd, Y)), cm = lerp3(ca, cb, .5);
    P.jump(rod(ca, cb, .06, cs)); P.jump(seg(add(cm, mul(cs, .03)), sub(cm, mul(cs, .03))));
  });
  return P;
} };

// Dagritmebord met picto's: houvast en voorspelbaarheid door de dag heen.
MODELS.dagritme = { name: 'Dagritmebord met picto\'s', group: 'zingeving', tilt: [6, -22], build() {
  const P = new Pen(), W = 2.1, H = .82, yc = -.2, t = .03, yT = yc + H / 2;
  P.add(arc([0, .64, .02], X, Y, .035, 90, 450));                                                       // spijker
  P.jump(poly([[-.7, yT, t], [0, .62, .01], [.7, yT, t]]));                                              // touwtje
  P.jump(rrect([0, yc, t], X, Y, W, H, .06)); P.jump(rrect([0, yc, -t], X, Y, W, H, .06));
  [[-1, 1], [1, 1], [1, -1]].forEach(([sx, sy]) => P.jump(seg([sx * (W / 2 - .018), yc + sy * (H / 2 - .018), t], [sx * (W / 2 - .018), yc + sy * (H / 2 - .018), -t])));
  // vier kaartjes: opstaan, ontbijt, eten, slapen
  const cy = yc - .05, z = t + .012, cs = [-.75, -.25, .25, .75], q = (i, x, y) => [cs[i] + x, cy + y, z + .003];
  cs.forEach(cx => P.jump(rrect([cx, cy, z], X, Y, .42, .52, .05)));
  P.jump(arc(q(0, 0, 0), X, Y, .085, 90, 450));                                                          // zon
  for (let k = 0; k < 8; k++) { const a = k * 45 * D; P.jump(seg(q(0, .125 * Math.cos(a), .125 * Math.sin(a)), q(0, .175 * Math.cos(a), .175 * Math.sin(a)))); }
  P.jump(bez(q(1, -.1, .07), q(1, -.1, -.03), q(1, -.07, -.08), q(1, 0, -.08))); P.add(bez(q(1, 0, -.08), q(1, .07, -.08), q(1, .1, -.03), q(1, .1, .07))); P.add(seg(q(1, .1, .07), q(1, -.1, .07)));   // kopje
  P.jump(arc(q(1, .105, -.005), X, Y, .042, 80, -80)); P.jump(seg(q(1, -.15, -.11), q(1, .15, -.11)));
  P.jump(bez(q(1, -.03, .1), q(1, -.06, .14), q(1, 0, .17), q(1, -.03, .21))); P.jump(bez(q(1, .04, .1), q(1, .01, .14), q(1, .07, .17), q(1, .04, .21)));
  P.jump(arc(q(2, 0, 0), X, Y, .11, 90, 450)); P.jump(arc(q(2, 0, 0), X, Y, .07, 90, 450));               // bord met vork en mes
  P.jump(poly([q(2, -.165, -.14), q(2, -.165, .04), q(2, -.195, .06), q(2, -.195, .14)])); P.jump(seg(q(2, -.165, .04), q(2, -.165, .14))); P.jump(poly([q(2, -.165, .04), q(2, -.135, .06), q(2, -.135, .14)]));
  P.jump(poly([q(2, .165, -.14), q(2, .165, .14), q(2, .195, .07), q(2, .195, -.02), q(2, .165, -.02)]));
  const ix = .07, E = [.12 * Math.cos(50 * D), .12 * Math.sin(50 * D)], ri = Math.hypot(E[0] - ix, E[1]), ia = Math.atan2(E[1], E[0] - ix) / D;   // maan en sterretje
  P.jump(arc(q(3, -.02, 0), X, Y, .12, 50, 310)); P.add(arc(q(3, -.02 + ix, 0), X, Y, ri, 360 - ia, ia));
  P.jump(seg(q(3, .07, .12), q(3, .13, .12))); P.jump(seg(q(3, .1, .09), q(3, .1, .15)));
  // pijltje: hier zijn we nu
  P.jump(seg(q(1, 0, .42), q(1, 0, .31))); P.jump(poly([q(1, -.05, .36), q(1, 0, .3), q(1, .05, .36)]));
  return P;
} };

// Bubbelzuil uit de snoezelruimte: beleven met je zintuigen, rust en verwondering.
MODELS.bubbelzuil = { name: 'Bubbelzuil (snoezelen)', group: 'zingeving', tilt: [12, -20], build() {
  const P = new Pen(), Rn = rnd(12), R = .25, Rb = .38, yb = -1, y0 = -.72, y1 = .86, yt = .98;
  P.add(ring(yb, Rb, 90)); P.jump(ring(y0, Rb, 90)); [0, 180].forEach(a => P.jump(seg(at(a, yb, Rb), at(a, y0, Rb))));   // voet
  P.jump(arc(at(90, (yb + y0) / 2, Rb + .004), X, Y, .035, 90, 450));                                   // knopje
  P.jump(ring(y0, R, 90)); P.jump(ring(y1, R, 90)); [0, 180].forEach(a => P.jump(seg(at(a, y0, R), at(a, y1, R))));   // buis
  P.jump(ring(y1, R + .04, 90)); P.jump(ring(yt, R + .04, 90)); [0, 180].forEach(a => P.jump(seg(at(a, y1, R + .04), at(a, yt, R + .04))));
  P.jump(ell([0, yt, 0], X, Y, R + .04, .07, 0, 180));                                                  // deksel
  P.jump(seg(at(122, -.45, R + .004), at(122, .6, R + .004)));                                           // glans
  // een visje en bellen die opstijgen
  const f = [-.07, .16, .1];
  P.jump(ell(f, X, Y, .085, .045, 0)); P.add(poly([add(f, [.085, 0, 0]), add(f, [.14, .045, 0]), add(f, [.14, -.045, 0]), add(f, [.085, 0, 0])]));
  P.jump(arc(add(f, [-.045, .01, .002]), X, Y, .01, 90, 450));
  for (let k = 0; k < 13; k++) {
    const r = .022 + .028 * Rn() + .02 * k / 12, y = y0 + .1 + k * (y1 - y0 - .2) / 12, x = Math.max(-R + r + .03, Math.min(R - r - .03, .09 * Math.sin(k * 1.4 + 1) + (Rn() - .5) * .06));
    if (Math.hypot(x - f[0] - .03, y - f[1]) < .12 + r) continue;
    P.jump(arc([x, y, .05 * Math.cos(k * 1.1)], X, Y, r, 90, 450));
  }
  return P;
} };

// Trommel (djembe): samen muziek maken, ritme en meedoen.
MODELS.djembe = { name: 'Trommel (djembe)', group: 'zingeving', tilt: [18, -22], build() {
  const P = new Pen(), yb = -1, yt = .62, sm = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const r = y => { const t = (y - yb) / (yt - yb); return .2 + .15 * Math.exp(-Math.pow(t / .18, 2)) + .34 * sm((t - .38) / .5) - .04 * sm((t - .85) / .15); };
  const yA = yt - .07, yB = .04, nz = 14;
  // vel met een rand, touwen in een zigzag en een ring halverwege
  P.add(ring(yt, r(yt), 90)); P.add(seg(at(90, yt, r(yt)), at(90, yA, r(yA) + .015))); P.add(ring(yA, r(yA) + .015, 90));
  const zz = [];
  for (let k = 0; k < nz * 2; k++) for (let j = k ? 1 : 0; j <= 10; j++) { const u = j / 10, ya = k % 2 ? yB : yA, yz = k % 2 ? yA : yB, y = ya + (yz - ya) * u; zz.push(at(90 + (k + u) * 180 / nz, y, r(y) + .015)); }
  P.add(zz); P.jump(ring(yB, r(yB) + .015, 90));
  // voet
  const mer = a => { const o = []; for (let k = 0; k <= 60; k++) { const y = yB - (yB - yb) * k / 60; o.push(at(a, y, r(y))); } return o; };
  [0, 60, 120, 180].forEach(a => P.jump(mer(a)));
  P.jump(ring(-.38, r(-.38) + .005, 90)); P.jump(ring(yb + .07, r(yb + .07) + .005, 90)); P.jump(ring(yb, r(yb), 90));
  return P;
} };

// Gieter: dagbesteding in de tuin; ergens voor zorgen, ertoe doen.
MODELS.gieter = { name: 'Gieter', group: 'zingeving', tilt: [14, -18], build() {
  const P = new Pen(), cx = -.34, yb = -1, yt = -.2, rb = .42, rt = .37, rr = y => rb + (rt - rb) * (y - yb) / (yt - yb), A = (a, y) => add([cx, 0, 0], at(a, y, rr(y)));
  P.add(arc([cx, yb, 0], X, Z, rb, 90, 450)); P.jump(arc([cx, yb + .08, 0], X, Z, rr(yb + .08) + .006, 90, 450)); P.jump(arc([cx, yt, 0], X, Z, rt, 90, 450));
  [0, 180].forEach(a => P.jump(seg(A(a, yb), A(a, yt))));
  P.jump(ell([cx - .06, yt + .05, -.05], X, Z, .17, .13, 90)); P.jump(ell([cx - .06, yt, -.05], X, Z, .19, .15, 90));   // vulopening
  P.jump(band(bez([cx - .3, yt + .01, 0], [cx - .34, yt + .72, 0], [cx + .26, yt + .72, 0], [cx + .3, yt + .01, 0]), .07, Z));   // handvat
  // tuit met sproeikop
  const S = [cx + rr(-.78) - .03, -.78, 0], T = [.86, .14, 0], tp = bez(S, add(S, [.3, .22, 0]), sub(T, [.26, .26, 0]), T);
  P.jump(band(tp, t => .13 - .08 * t, Z));
  const d = unit(sub(T, tp[tp.length - 4])), q = unit(cross(d, Z)), rc = add(T, mul(d, .07)), rf = add(rc, mul(d, .03));
  P.jump(seg(add(T, mul(q, .025)), add(rc, mul(q, .11)))); P.add(ell(rc, q, Z, .11, .11, 0)); P.add(seg(add(rc, mul(q, .11)), add(rf, mul(q, .11)))); P.add(ell(rf, q, Z, .11, .11, 0));
  P.jump(seg(add(T, mul(q, -.025)), add(rc, mul(q, -.11))));
  [[0, 0], [.055, 0], [-.055, 0], [0, .055], [0, -.055]].forEach(([a, b]) => P.jump(arc(add(rf, add(mul(q, a), mul(Z, b))), q, Z, .014, 0, 360)));
  // druppels
  const drop = (c, s) => { const tp2 = add(c, [0, 1.25 * s, 0]); P.jump(bez(tp2, add(c, [.55 * s, .15 * s, 0]), add(c, [.8 * s, -.9 * s, 0]), add(c, [0, -.9 * s, 0]))); P.add(bez(add(c, [0, -.9 * s, 0]), add(c, [-.8 * s, -.9 * s, 0]), add(c, [-.55 * s, .15 * s, 0]), tp2)); };
  [[.2, -.18, .04], [.32, -.38, .035], [.12, -.48, .04], [.26, -.66, .035]].forEach(([x, y, s]) => drop(add(rf, [x, y, 0]), s));
  return P;
} };


function build(name, detail) {
  const key = name + ':' + detail;
  if (shapeCache.has(key)) return shapeCache.get(key);
  const m = MODELS[name]; if (!m) return null;
  const raw = m.build(detail || 5), pen = smoothRuns(raw.p, raw.v, .012, 6);
  let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  pen.p.forEach(p => { for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], p[a]); mx[a] = Math.max(mx[a], p[a]); } });
  const c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
  let ext = 0; pen.p.forEach(p => { ext = Math.max(ext, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])); }); ext = ext * .92 || 1;
  const out = { p: pen.p.map(p => [(p[0] - c[0]) / ext, (p[1] - c[1]) / ext, (p[2] - c[2]) / ext]), v: pen.v.slice() };
  shapeCache.set(key, out);
  return out;
}

// Bibliotheek: welk 3D-model hoort bij welke tekening uit One Line Prezi.
// model = echte 3D-tekening, relief = de 2D-tekening bolt automatisch op,
// text = handgeschreven tekst als 3D-lijn.
const LIBRARY = {
  'anker': { model: 'anker' }, 'appel': { model: 'appel' }, 'autonomie': { relief: 2.4 }, 'bed': { relief: 2.2 },
  'boek': { model: 'boek' }, 'boeken': { model: 'boeken' }, 'boom-loslaten': { model: 'boomkaal' }, 'bullitpoints': { model: 'opsomming' },
  'diamant-model-leget': { model: 'diamant' }, 'dimensies-nolan': { relief: 2 }, 'gesprek': { relief: 2.4 }, 'gesprek4': { relief: 2.4 },
  'hand': { model: 'helling' }, 'handa': { relief: 2.6 }, 'herstel-na-trauma': { model: 'herstel' }, 'kompas': { model: 'kompas' },
  'lego': { model: 'lego' }, 'palliatief-diagram': { model: 'trap' }, 'rubiks-kubus': { model: 'rubiks' }, 'taartjes': { model: 'taart' },
  'tang': { model: 'sleutel' }, 'tot-ziens': { text: 'Tot ziens', deform: 'cilinder', depth: .9 }, 'twee-handen': { relief: 2.4 },
  'twijfeltafel': { relief: 2.4 }, 'vragen': { model: 'vraagteken' }, 'vuist': { relief: 2.8 }, 'wandelaar': { relief: 2.6 },
  'weegschaal': { model: 'weegschaal' }, 'wegwijzer': { model: 'wegwijzer' }, 'welkom': { text: 'Welkom', deform: 'golf', depth: .9 }, 'zandloper': { model: 'zandloper' }
};
function libraryFor(file) {
  const base = String(file || '').toLowerCase().replace(/\.svg$/, '').replace(/(-\d+)+$/, '');
  return LIBRARY[base] || { relief: 2.2 };
}

const RELIEF = { 'wandelaar': .8, 'gesprek': .7, 'gesprek4': .7, 'twijfeltafel': .7, 'autonomie': .75, 'bed': .7, 'handa': .8, 'twee-handen': .75, 'vuist': .85, 'dimensies-nolan': .6 };
const baseName = file => String(file || '').toLowerCase().replace(/\.svg$/, '').replace(/(-\d+)+$/, '');
const reliefDepth = file => RELIEF[baseName(file)] || 0;
// Thema's (voor de indeling in het 3D-venster)
const GROUPS = [['verlies', 'Verlies en rouw'], ['nabijheid', 'Nabijheid en gesprek'], ['ethiek', 'Ethiek en keuzes'], ['zingeving', 'Zingeving en hoop'], ['overig', 'Overige']];
Object.entries({ boomkaal: 'verlies', zandloper: 'verlies', kompas: 'zingeving', anker: 'zingeving', boom: 'zingeving', herstel: 'zingeving',
  wegwijzer: 'ethiek', weegschaal: 'ethiek', vraagteken: 'ethiek' }).forEach(([k, g]) => { if (MODELS[k] && !MODELS[k].group) MODELS[k].group = g; });
Object.values(MODELS).forEach(m => { if (!m.group) m.group = 'overig'; });
G.OLP3D_MODELS = { MODELS, GROUPS, build, libraryFor, reliefDepth };
// Kleine voorvertoning (SVG-pad, pen omhoog = nieuw stuk) voor knoppen en miniaturen.
G.OLP3D_MODELS.preview = function (name, detail, tx, ty, size) {
  const m = build(name, detail || 5); if (!m) return '';
  const T = MODELS[name].tilt || [12, -26];
  const a = (tx ?? T[0]) * D, b = (ty ?? T[1]) * D, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  const step = Math.max(1, Math.floor(m.p.length / 1200)); let d = '';
  for (let k = 0; k < m.p.length; k += step) {
    const [x, y, z] = m.p[k];
    const y2 = y * ca - z * sa, z1 = y * sa + z * ca, x1 = x * cb + z1 * sb; // eerst om x, dan om y (Euler YXZ)
    let up = !k; for (let j = Math.max(1, k - step + 1); j <= k; j++) if (!m.v[j]) up = true;
    d += (up ? 'M' : 'L') + ((x1 * .46 + .5) * size).toFixed(1) + ' ' + ((-y2 * .46 + .5) * size).toFixed(1);
  }
  return d;
};
})(window);
