import { lookFor, drawCharHi } from './chars.js';
import { layout, route, nodePt, nearestNode, assignSlot, carColor, carType, car, ROOMS, roomAt, inBuilding, dog, drawElev } from './world.js';
import { hash, E, R, blit } from './draw.js';

const SPEED = 54, CAR_SPEED = 80;
const EXPR = { focused: 'focused', happy: 'happy', tired: 'tired', frustrated: 'frustrated', attentive: 'attentive' };
const PRESENT = (s) => s && s !== 'offline' && s !== 'left' && s !== 'lunch';
const outHours = () => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()); const m = +p[0].value * 60 + +p[2].value; return m < 470 || m >= 1080; };
export class Sim {
  constructor() { this.actors = new Map(); this.cars = new Map(); this.taken = new Set(); this.L = null; this.emps = []; this.ceoOnline = false; this.ideas = new Set();
    this.elev = [{ open: 0, until: 0 }, { open: 0, until: 0 }]; this.pet = { x: 850, y: 400, tx: 850, ty: 400, state: 'sleep', next: 0 }; this.now = 0; this.spSleep = false; }
  setEmployees(list) {
    const all = [...list.filter((e) => e.active !== false), { id: 'eloa', name: 'Eloá', role: 'CEO', priority: 'vip', status: this.ceoOnline ? 'working' : 'offline', car: 'Carro Roxo VIP', mood: 'happy', mood_reason: 'Hoje eu mando! 💜', sort: 0 }];
    this.emps = all; this.L = layout(all.filter((e) => e.id !== 'eloa'));
    const ids = new Set(all.map((e) => e.id));
    for (const id of [...this.actors.keys()]) if (!ids.has(id)) { const a = this.actors.get(id); this.taken.delete(a.slot?.id); this.actors.delete(id); this.cars.delete(id); }
    for (const e of all) { let a = this.actors.get(e.id); if (!a) { a = this.mkActor(e); this.actors.set(e.id, a); } a.emp = e; a.look = lookFor(e); a.want = this.desire(a); if (a.present && !a.path.length && a.spot !== a.want?.spot) this.route(a); }
    return this.L;
  }
  mkActor(e) {
    const slot = assignSlot(e.id === 'eloa' ? 'vip' : e.priority, this.taken);
    const a = { id: e.id, emp: e, look: lookFor(e), x: 0, y: 0, present: false, path: [], spot: null, target: null, anim: 'idle', sit: false, face: 's', slot, bubble: null, ov: null, phoneUntil: 0, claim: null, t: Math.random() * 10, exiting: false, alpha: 1, spawnAt: 0 };
    this.cars.set(e.id, { x: slot.x, y: slot.y, state: 'gone', path: [], col: carColor(e.car), type: carType(e.car), slot });
    return a;
  }
  // ---- escolha de lugar por status ----
  claimSpot(kind, a) {
    const list = this.L[kind], key = (i) => `${kind}:${i}`;
    if (a.claim?.startsWith(kind + ':')) return list[+a.claim.split(':')[1]];
    const used = new Set([...this.actors.values()].map((x) => x.claim));
    for (let k = 0; k < list.length; k++) { const i = (hash(a.id) + k) % list.length; if (!used.has(key(i))) { a.claim = key(i); return list[i]; } }
    a.claim = key(hash(a.id) % list.length); return list[hash(a.id) % list.length];
  }
  desire(a) {
    if (a.summon) { a.claim = null; return { spot: this.L.visit, anim: 'talk' }; }
    const s = a.emp.status, seat = this.L.seats[a.id]; const keep = (k) => { if (!a.claim?.startsWith(k)) a.claim = null; };
    switch (s) {
      case 'coffee': keep('coffee'); return { spot: this.claimSpot('coffee', a), anim: 'coffee' };
      case 'lounge': case 'lounge_studying': keep('read'); return { spot: this.claimSpot('read', a), anim: 'read' };
      case 'waiting_leftovers': if (hash(a.id) % 2) { keep('read'); return { spot: this.claimSpot('read', a), anim: 'read' }; } a.claim = null; return { spot: seat, anim: 'read' };
      case 'requesting_leave': a.claim = null; return { spot: this.L.visit, anim: 'hand' };
      case 'meeting': keep('meet'); return { spot: this.claimSpot('meet', a), anim: 'talk' };
      case 'left': a.claim = null; return { spot: 'exit' };
      case 'idle': a.claim = null; return { spot: seat, anim: 'read' };
      default: a.claim = null; return { spot: seat, anim: 'type' };
    }
  }
  route(a) {
    const w = a.want; if (!w?.spot) return;
    if (w.spot === 'exit') { w.spot = this.L.elev[hash(a.id) % 2]; a.exiting = true; } else a.exiting = false;
    const sp = w.spot, pts = [];
    const atSpot = a.spot && Math.hypot(a.x - a.spot.x, a.y - a.spot.y) < 3;
    const start = atSpot && a.spot.node ? (pts.push(...(a.spot.entry || [])), a.spot.node) : nearestNode(a.x, a.y);
    for (const id of route(start, sp.node)) pts.push(nodePt(id));
    pts.push(...[...(sp.entry || [])].reverse(), [sp.x, sp.y]);
    a.path = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.5).map(([x, y]) => ({ x, y }));
    a.target = sp; a.spot = null; a.sit = false;
  }
  // ---- chegada / saída ----
  applyEmployee(e, prev, snap) {
    const a = this.actors.get(e.id); if (!a) return; a.emp = e; const car0 = this.cars.get(e.id), want = PRESENT(e.status);
    a.want = this.desire(a);
    if (want && !a.present && car0.state === 'gone') {
      if (outHours()) return; // fora do expediente ninguém chega de carro
      if (snap) { car0.state = 'parked'; car0.x = a.slot.x; car0.y = a.slot.y; this.place(a); }
      else { this.driveIn(a); }
    } else if (want && !a.present && car0.state === 'out') { a.pendingArrive = true; }
    else if (want && a.present) { if (a.exiting) { a.exiting = false; } this.route(a); }
    else if (!want && a.present && !a.exiting) { this.route(a); }
    else if (!want && !a.present && car0.state === 'in') { /* chegou e já saiu: segue */ }
    if (!snap && prev !== e.status) this.statusBubble(a, prev);
  }
  place(a) { const w = a.want?.spot; a.present = true; a.alpha = 1; if (w && w !== 'exit') { a.x = w.x; a.y = w.y; a.spot = w; a.sit = !!(w.sit || this.L.seats[a.id] === w); a.target = null; a.path = []; } else { const el = this.L.elev[0]; a.x = el.x; a.y = el.y; } }
  driveIn(a) { const c = this.cars.get(a.id), s = a.slot; c.state = 'in'; c.x = -130; c.y = 734; c.path = [[240, 734], [240, 822], [s.x, 822], [s.x, s.y]].map(([x, y]) => ({ x, y })); }
  spawn(a) { const el = this.L.elev[hash(a.id) % 2]; a.present = true; a.x = el.x; a.y = el.y; a.alpha = 0; a.spot = el; a.exiting = false; this.openElev(el.i); this.route(a); }
  openElev(i) { this.elev[i].until = this.now + 2.6; }
  leaveCar(a) { const c = this.cars.get(a.id), s = a.slot; c.state = 'out'; c.x = s.x; c.y = s.y; c.path = [[s.x, 822], [240, 822], [240, 734], [1160, 734]].map(([x, y]) => ({ x, y })); }
  say(id, text, ms = 3800) { const a = this.actors.get(id); if (a && a.present) a.bubble = { text, until: this.now + ms / 1000 }; }
  statusBubble(a, prev) {
    const s = a.emp.status, first = a.emp.name.split(' ')[0];
    const map = { arriving: a.emp.traits?.late_minutes ? 'Cheguei! (atrasadinha 😅)' : 'Bom dia! ☀️', coffee: '☕', lounge: '📖', lounge_studying: '📖 Estudando…', waiting_leftovers: '⏳ Aguardando as sobras das 18:00', requesting_leave: 'Posso ir embora? 🙏', left: 'Tchau! 👋', meeting: '🙋 Posso falar?', working: prev === 'coffee' || prev === 'lounge' ? 'De volta! 💪' : null };
    void first; if (map[s]) this.say(a.id, map[s], 3200);
  }
  summon(id) { const a = this.actors.get(id); if (!a || a.emp.status === 'left') return; a.summon = true; a.want = this.desire(a); if (a.present) this.route(a); else a.spawnAt = this.now + 0.5; }
  phone(id, ms = 7000) { const a = this.actors.get(id); if (a) a.phoneUntil = this.now + ms / 1000; }
  talkTogether(ids, ms = 25000) { for (const id of ids) { const a = this.actors.get(id); if (a?.present) a.ov = { anim: 'talk', until: this.now + ms / 1000 }; } }
  // ---- atualização ----
  update(dt, now, afterHours) {
    this.now = now; this.spSleep = afterHours;
    for (const e of this.elev) e.open += ((this.now < e.until ? 1 : 0) - e.open) * Math.min(1, dt * 5);
    for (const [id, c] of this.cars) {
      if (c.path?.length) { const p = c.path[0], d = Math.hypot(p.x - c.x, p.y - c.y), st = CAR_SPEED * dt; if (d <= st) { c.x = p.x; c.y = p.y; c.path.shift(); } else { c.x += ((p.x - c.x) / d) * st; c.y += ((p.y - c.y) / d) * st; }
        if (!c.path.length) { const a = this.actors.get(id); if (c.state === 'in') { c.state = 'parked'; if (a) a.spawnAt = now + 0.8; } else if (c.state === 'out') { c.state = 'gone'; if (a?.pendingArrive && PRESENT(a.emp.status)) { a.pendingArrive = false; this.driveIn(a); } } } }
    }
    for (const a of this.actors.values()) {
      a.t += dt; if (a.bubble && now > a.bubble.until) a.bubble = null; if (a.ov && now > a.ov.until) a.ov = null;
      if (!a.present) { if (a.spawnAt && now >= a.spawnAt && (PRESENT(a.emp.status) || a.summon)) { a.spawnAt = 0; this.spawn(a); } continue; }
      a.alpha = Math.min(1, a.alpha + dt * 2.5);
      if (a.summon && a.spot === this.L.visit && !a.path.length && Math.hypot(a.x - this.L.visit.x, a.y - this.L.visit.y) < 14) { a.summon = false; this.onArrive?.(a.id); }
      if (a.path.length) {
        const p = a.path[0], dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy), st = SPEED * dt; a.anim = 'walk'; a.sit = false;
        if (Math.abs(dx) > Math.abs(dy) + 0.5) a.face = dx > 0 ? 'e' : 'w'; else if (d > 0.1) a.face = dy < 0 ? 'n' : 's';
        if (d <= st) { a.x = p.x; a.y = p.y; a.path.shift(); } else { a.x += (dx / d) * st; a.y += (dy / d) * st; }
        if (!a.path.length) { a.spot = a.target; a.target = null; if (a.exiting) { a.present = false; this.openElev(a.spot.i ?? 0); this.leaveCar(a); } }
      } else {
        const w = a.want; a.face = 's';
        if (w && w.spot && w.spot !== 'exit' && a.spot !== w.spot) { this.route(a); }
        else { a.sit = !!(a.spot?.sit || (a.spot && this.L.seats[a.id] === a.spot)); a.anim = now < a.phoneUntil ? 'phone' : a.ov ? a.ov.anim : w?.anim || 'idle'; if (a.spot === this.L.visit) a.sit = false; }
      }
    }
    this.updatePet(dt, now);
  }
  updatePet(dt, now) {
    const p = this.pet, bed = { x: 884, y: 426 };
    const anyoneLounge = [...this.actors.values()].some((a) => a.present && roomAt(a.x, a.y) === 'lounge');
    if (this.spSleep || (!anyoneLounge && now > p.next && Math.random() < 0.002)) { p.tx = bed.x; p.ty = bed.y; p.mode = 'bed'; }
    if (now > p.next && !this.spSleep && p.mode !== 'bed') { p.tx = 740 + Math.random() * 200; p.ty = 340 + Math.random() * 90; p.next = now + 5 + Math.random() * 9; p.mode = 'wander'; if (Math.random() < 0.15) { p.tx = 760 + Math.random() * 60; p.ty = 240; } }
    if (!this.spSleep && p.mode === 'bed' && anyoneLounge) { p.mode = 'wander'; p.next = 0; }
    const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
    if (d > 1.5) { const st = 24 * dt; p.x += (dx / d) * Math.min(st, d); p.y += (dy / d) * Math.min(st, d); p.state = 'walk'; p.dir = dx; }
    else p.state = p.mode === 'bed' ? 'sleep' : 'sit';
  }
  occupancy() {
    const occ = {}; let corr = 0, any = 0;
    for (const a of this.actors.values()) { if (!a.present) continue; any++; const r = roomAt(a.x, a.y); if (r) occ[r] = (occ[r] || 0) + 1; else if (inBuilding(a.x, a.y)) corr++; }
    const lp = roomAt(this.pet.x, this.pet.y); void lp;
    return { occ, corr, any };
  }
  // ---- desenho (entra na lista ordenada) ----
  collect(out, t) {
    for (const a of this.actors.values()) {
      if (!a.present) continue;
      out.push({ y: a.y, fn: (c) => drawCharHi(c, a.x, a.y, a.look, { t: a.t + 0, anim: a.anim, sit: a.sit, face: a.face, expr: EXPR[a.emp.mood] || 'focused', alpha: a.alpha }) });
    }
    for (const c of this.cars.values()) if (c.state !== 'gone') out.push({ y: c.y - 2, fn: (cx) => { const s = car(c.type, c.col); blit(cx, s, c.x, c.y); } });
    const p = this.pet; out.push({ y: p.y, fn: (c) => { c.save(); if (p.dir < 0) { c.translate(Math.round(p.x) * 2, 0); c.scale(-1, 1); } dog(p.state === 'sit' ? 'idle' : p.state, t)(c, Math.round(p.x), Math.round(p.y)); c.restore(); } });
  }
  drawElevators(c, items) { for (const it of items) if (it.elevator !== undefined) drawElev(c, it.x, it.y - 3, this.elev[it.elevator].open); }
}
export { E, R };
