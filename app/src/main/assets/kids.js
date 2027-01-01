// Simple games for kids, played with the TV remote alone: no phone, no joining, one line to learn each.
// tv.js gives the tools in [t] and keeps phones and party games out of the way while this is open.
window.KIDS = t => {
  'use strict';
  const { make, mix, sound, note, app } = t;
  const W = 960, H = 540;
  let open_ = false, mode = 'menu', at = 0, game = null, canvas = null, c = null, frame = 0, last = 0, overAt = 0;
  const held = new Set();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const best = id => { try { return +localStorage.getItem('kids-' + id) || 0; } catch (e) { return 0; } };
  const saveBest = (id, n) => { try { if (n > best(id)) localStorage.setItem('kids-' + id, n); } catch (e) { /* no storage, no best */ } return best(id); };

  // ---- Drawing helpers, all big enough to read from the couch
  function text(s, x, y, size, color, align) {
    c.font = '600 ' + size + 'px Outfit, sans-serif'; c.fillStyle = color || '#fff';
    c.textAlign = align || 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y);
  }
  function shadowText(s, x, y, size, color, align) {
    text(s, x, y + 2, size, 'rgba(0,0,0,.5)', align);   // an offset copy, not a blur: cheap on a TV
    text(s, x, y, size, color, align);
  }
  function emoji(s, x, y, size) { c.font = size + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y); }
  function box(x, y, w, h, r, fill) { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
  function sky(top, bottom) { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, bottom); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  /** Score top left, best top right, and anything else the game wants in the middle. */
  function hud(score, middle) {
    box(16, 12, 116, 54, 18, 'rgba(12,6,40,.55)');
    shadowText(String(score), 74, 40, 40, '#fff');
    if (middle) { box(W / 2 - 170, 12, 340, 54, 18, 'rgba(12,6,40,.45)'); shadowText(middle, W / 2, 40, 28); }
    const b = game.cachedBest;
    if (b) { box(W - 150, 12, 134, 54, 18, 'rgba(12,6,40,.55)'); shadowText('Best ' + b, W - 83, 40, 24); }
  }
  function overlay(title, line, foot) {
    c.fillStyle = 'rgba(12,6,40,.62)'; c.fillRect(0, 0, W, H);
    shadowText(title, W / 2, H / 2 - 72, 62);
    if (line) shadowText(line, W / 2, H / 2 + 2, 30, '#ffd23f');
    shadowText(foot, W / 2, H / 2 + 78, 26);
  }

  // ---- The games. Each: init, update(seconds), draw, press(key) for single presses, score.
  const GAMES = [
    {
      id: 'rocket', name: 'Rocket Dodge', sign: '🚀', color: 'linear-gradient(120deg,#1d2a8f,#6a4cff)',
      about: 'Dodge the rocks, grab the stars', hint: 'Hold ◀ ▶  to fly',
      init() { this.x = W / 2; this.hearts = 3; this.score = 0; this.t = 0; this.spawn = 0.5; this.starAt = 0.5; this.rocks = [{x:200,y:60,r:30,v:210,spin:1},{x:760,y:-30,r:34,v:230,spin:3}]; this.stars = [{x:480,y:120,v:215},{x:640,y:20,v:215}]; this.safe = 0; this.pops = []; this.heartsAt = 150; this.twinkle = Array.from({ length: 70 }, () => [Math.random() * W, Math.random() * H, rand(1, 2.6)]); },
      update(dt) {
        this.t += dt; this.safe = Math.max(0, this.safe - dt);
        const dir = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0);
        this.x = clamp(this.x + dir * 560 * dt, 46, W - 46); this.tilt = dir;
        const ramp = Math.min(1, this.t / 48);
        if ((this.spawn -= dt) <= 0) { this.spawn = rand(0.5, 0.85) - ramp * 0.28; this.rocks.push({ x: rand(50, W - 50), y: -50, r: rand(24, 38), v: rand(190, 270) + ramp * 150, spin: rand(0, 6) }); }
        if ((this.starAt -= dt) <= 0) { this.starAt = rand(0.7, 1.2); this.stars.push({ x: rand(50, W - 50), y: -40, v: 210 + ramp * 80 }); }
        for (const s of this.twinkle) { s[1] += (40 + ramp * 90) * dt; if (s[1] > H) { s[1] = 0; s[0] = Math.random() * W; } }
        const y = H - 78;
        this.rocks = this.rocks.filter(r => {
          r.y += r.v * dt; r.spin += dt;
          if (!this.safe && Math.hypot(r.x - this.x, r.y - y) < r.r + 24) {
            this.hearts--; this.safe = 1.4; sound.crash();
            if (this.hearts <= 0) finish(this.score + ' points');
            return false;
          }
          if (r.y > H + 60) { this.score += 1; return false; }
          return true;
        });
        if (mode !== 'play') return;   // dead is dead: no more points
        this.pops = this.pops.filter(p => (p.t -= dt) > 0);
        this.stars = this.stars.filter(s => {
          s.y += s.v * dt;
          if (Math.hypot(s.x - this.x, s.y - y) < 52) { this.score += 10; this.pops.push({ x: s.x, y: s.y, t: 0.8, s: '+10' }); if (this.score >= this.heartsAt) { this.heartsAt += 150; if (this.hearts < 3) { this.hearts++; this.pops.push({ x: this.x, y: y - 70, t: 1.1, s: '❤️ +1' }); } } note(880 + (this.score % 5) * 80, 0, 0.15); return false; }
          return s.y < H + 50;
        });
      },
      draw() {
        sky('#0a1038', '#2a1560');
        c.fillStyle = '#fff'; for (const s of this.twinkle) { c.globalAlpha = 0.5 + s[2] / 5; c.beginPath(); c.arc(s[0], s[1], s[2], 0, 7); c.fill(); } c.globalAlpha = 1;
        for (const s of this.stars) emoji('⭐', s.x, s.y, 40);
        for (const r of this.rocks) { c.save(); c.translate(r.x, r.y); c.rotate(Math.sin(r.spin) * 0.4); emoji('🪨', 0, 0, r.r * 2.1); c.restore(); }
        for (const p of this.pops) shadowText(p.s, p.x, p.y - (0.8 - p.t) * 40, 28, '#ffd23f');
        c.globalAlpha = this.safe && Math.floor(this.safe * 8) % 2 ? 0.35 : 1;
        {
          c.save(); c.translate(this.x, H - 78); c.rotate((this.tilt || 0) * 0.22);
          emoji('🔥', 0, 54, 34); c.rotate(-0.78); emoji('🚀', 0, 0, 80); c.restore();
        }
        c.globalAlpha = 1;
        hud(this.score, '❤️'.repeat(Math.max(0, this.hearts)));
      },
    },
    {
      id: 'hop', name: 'Sky Hop', sign: '🐤', color: 'linear-gradient(120deg,#0e8f8a,#4cc9f0)',
      about: 'Tap OK to flap through the gaps', hint: 'OK  to flap',
      init() { this.y = H / 2; this.v = 0; this.pipes = []; this.score = 0; this.t = 0; this.next = 810; this.clouds = Array.from({ length: 7 }, (_, i) => [i * 160 + rand(0, 70), rand(40, 200)]); },
      press(k) { if (k === 'Enter' || k === 'ArrowUp') { this.v = -408; note(620, 0, 0.08, 0.07); } },
      update(dt) {
        this.t += dt;
        const speed = 188 + Math.min(62, this.score * 4);
        this.v = Math.min(680, this.v + 1030 * dt); this.y += this.v * dt;
        if (this.y < 30) { this.y = 30; this.v = Math.max(this.v, 0); }
        this.next -= speed * dt;
        if (this.next <= W) { const gap = Math.max(190, 218 - this.score * 2); this.pipes.push({ x: this.next + 90, gap, mid: rand(gap / 2 + 56, H - 70 - gap / 2), done: false }); this.next += 330; }
        for (const cl of this.clouds) { cl[0] -= speed * 0.3 * dt; if (cl[0] < -90) { cl[0] = W + 60; cl[1] = rand(40, 200); } }
        for (const p of this.pipes) {
          p.x -= speed * dt;
          if (!p.done && p.x + 58 < 260) { p.done = true; this.score++; sound.done(); }
          // A kind hitbox: the chick is smaller than it looks.
          if (Math.abs(p.x - 260) < 58 && (this.y - 17 < p.mid - p.gap / 2 || this.y + 17 > p.mid + p.gap / 2)) return finish(this.score + (this.score === 1 ? ' gap' : ' gaps'));
        }
        this.pipes = this.pipes.filter(p => p.x > -90);
        if (this.y > H - 62) finish(this.score + (this.score === 1 ? ' gap' : ' gaps'));
      },
      draw() {
        sky('#57c7f2', '#c9f2ff');
        emoji('☀️', 880, 66, 64);
        for (const cl of this.clouds) emoji('☁️', cl[0], cl[1], 66);
        for (const p of this.pipes) {
          const top = p.mid - p.gap / 2, bot = p.mid + p.gap / 2;
          for (const [y, h] of [[-8, top + 8], [bot, H - 46 - bot]]) {
            box(p.x - 44, y, 88, h, 12, '#1f9d63'); box(p.x - 44, y, 26, h, 12, '#3ddc97');
          }
          box(p.x - 52, top - 30, 104, 30, 10, '#177a4c'); box(p.x - 52, bot, 104, 30, 10, '#177a4c');
        }
        c.fillStyle = '#7ec850'; c.fillRect(0, H - 46, W, 46); c.fillStyle = '#5da838'; c.fillRect(0, H - 46, W, 10);
        c.save(); c.translate(260, this.y); c.rotate(clamp(this.v / 900, -0.45, 0.7)); emoji('🐤', 0, 0, 58); c.restore();
        hud(this.score);
      },
    },
    {
      id: 'snake', name: 'Snake Snacks', sign: '🍎', color: 'linear-gradient(120deg,#177a4c,#7ec850)',
      about: 'Eat apples. Walls are friendly!', hint: '◀ ▲ ▼ ▶  to turn',
      init() {
        this.body = [[8, 6], [7, 6], [6, 6]]; this.dir = [1, 0]; this.queue = []; this.score = 0; this.step = 0; this.gold = null; this.goldT = 0; this.apples = 0;
        this.apple = [13, 6];
      },
      spot() { let p; do { p = [Math.floor(Math.random() * 20), Math.floor(Math.random() * 10)]; } while (this.body.some(b => b[0] === p[0] && b[1] === p[1]) || (this.apple && p[0] === this.apple[0] && p[1] === this.apple[1]) || (this.gold && p[0] === this.gold[0] && p[1] === this.gold[1])); return p; },
      press(k) {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
        if (d && this.queue.length < 2) this.queue.push(d);
      },
      update(dt) {
        if (this.gold && (this.goldT -= dt) <= 0) this.gold = null;
        this.step += dt;
        const every = 1 / Math.min(9, 5.6 + this.apples * 0.11);
        while (this.step >= every && mode === 'play') {
          this.step -= every;
          while (this.queue.length) { const d = this.queue.shift(); if ((d[0] !== -this.dir[0] || d[1] !== -this.dir[1]) && (d[0] !== this.dir[0] || d[1] !== this.dir[1])) { this.dir = d; break; } }
          const head = [(this.body[0][0] + this.dir[0] + 20) % 20, (this.body[0][1] + this.dir[1] + 10) % 10];
          const eats = head[0] === this.apple[0] && head[1] === this.apple[1];
          const golden = this.gold && head[0] === this.gold[0] && head[1] === this.gold[1];
          // The tail tip is leaving, so running into it is fine.
          const body = eats || golden ? this.body : this.body.slice(0, -1);
          if (body.some(b => b[0] === head[0] && b[1] === head[1])) return finish(this.score + ' snacks');
          this.body.unshift(head);
          if (eats) { this.score++; this.apples++; sound.done(); this.apple = this.spot(); if (this.apples % 5 === 0 && !this.gold) { this.gold = this.spot(); this.goldT = 6; } }
          else if (golden) { this.score += 5; this.gold = null; sound.good(); }
          else this.body.pop();
        }
      },
      draw() {
        sky('#123a22', '#17452a');
        box(32, 64, 896, 456, 18, '#1c5c33');
        c.fillStyle = 'rgba(255,255,255,.06)';
        for (let x = 0; x < 20; x++) for (let y = 0; y < 10; y++) if ((x + y) % 2) c.fillRect(40 + x * 44, 72 + y * 44, 44, 44);
        const treat = (p, sign) => {
          c.fillStyle = 'rgba(255,255,255,.92)'; c.beginPath();
          c.arc(62 + p[0] * 44, 94 + p[1] * 44, 21 + Math.sin(performance.now() / 180) * 2.5, 0, 7); c.fill();
          emoji(sign, 62 + p[0] * 44, 95 + p[1] * 44, 37);
        };
        treat(this.apple, '🍎');
        if (this.gold && (this.goldT > 1.5 || Math.floor(this.goldT * 6) % 2)) treat(this.gold, '🌟');
        [...this.body].reverse().forEach((b, i) => {
          const n = this.body.length - 1 - i;
          box(42 + b[0] * 44, 74 + b[1] * 44, 40, 40, 14, n ? (n % 2 ? '#3ddc97' : '#25b873') : '#c6f135');
        });
        const h = this.body[0], hx = 62 + h[0] * 44, hy = 94 + h[1] * 44;
        c.fillStyle = '#123d22';
        for (const s of [-1, 1]) { c.beginPath(); c.arc(hx + this.dir[0] * 8 + (this.dir[1] ? s * 9 : 0), hy + this.dir[1] * 8 + (this.dir[0] ? s * 9 : 0), 5, 0, 7); c.fill(); }
        hud(this.score, this.gold ? 'Golden star: +5!' : '');
      },
    },
    {
      id: 'bricks', name: 'Brick Bounce', sign: '🧱', color: 'linear-gradient(120deg,#d7263d,#ff8a5b)',
      about: 'Bounce the ball, smash the bricks', hint: '◀ ▶  to move  ·  OK to launch',
      init() { this.score = 0; this.lives = 3; this.level = 1; this.x = W / 2; this.wall(); this.park(); },
      wall() {
        const colors = ['#ff5d8f', '#ff8a5b', '#ffd23f', '#3ddc97'];
        this.bricks = [];
        for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) this.bricks.push({ x: 66 + i * 142, y: 96 + r * 50, w: 130, h: 40, color: colors[r], points: 3 - r });
      },
      park() { this.ball = { x: this.x, y: H - 72, vx: 0, vy: 0, live: false }; },
      press(k) {
        if (k === 'Enter' && !this.ball.live) {
          const speed = 318 + (this.level - 1) * 38, a = this.x < W / 2 ? 0.35 : -0.35;
          this.ball.vx = Math.sin(a) * speed; this.ball.vy = -Math.cos(a) * speed; this.ball.live = true; sound.tick();
        }
      },
      update(dt) {
        const dir = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0);
        this.x = clamp(this.x + dir * 545 * dt, 94, W - 94);
        const b = this.ball;
        if (!b.live) { b.x = this.x; return; }
        // Small steps, so a fast ball never jumps through a brick or the bat.
        for (let left = dt; left > 0 && b.live; left -= 1 / 240) {
          const s = Math.min(left, 1 / 240);
          b.x += b.vx * s; b.y += b.vy * s;
          if (b.x < 16) { b.x = 16; b.vx = Math.abs(b.vx); }
          if (b.x > W - 16) { b.x = W - 16; b.vx = -Math.abs(b.vx); }
          if (b.y < 16) { b.y = 16; b.vy = Math.abs(b.vy); }
          if (b.vy > 0 && b.y > H - 66 && b.y < H - 30 && Math.abs(b.x - this.x) < 106) {
            const speed = Math.min(445, Math.hypot(b.vx, b.vy) * 1.006);
            // A remote cannot aim finely, so the ball leans toward the nearest brick left.
            let a = clamp((b.x - this.x) / 106, -1, 1) * 1.0;
            if (Math.abs(a) < 0.09) a = a < 0 ? -0.09 : 0.09;
            if (this.bricks.length) { const near = this.bricks.reduce((m, r) => Math.abs(r.x + r.w / 2 - b.x) < Math.abs(m.x + m.w / 2 - b.x) ? r : m); a = a * 0.65 + clamp(Math.atan2(near.x + near.w / 2 - b.x, b.y - near.y), -1, 1) * 0.35; }
            b.vx = Math.sin(a) * speed; b.vy = -Math.cos(a) * speed; b.y = H - 66; note(480, 0, 0.07, 0.08);
          }
          const hit = this.bricks.find(r => b.x + 13 > r.x && b.x - 13 < r.x + r.w && b.y + 13 > r.y && b.y - 13 < r.y + r.h);
          if (hit) {
            this.bricks = this.bricks.filter(r => r !== hit); this.score += hit.points;
            const side = Math.min(b.x + 13 - hit.x, hit.x + hit.w - (b.x - 13)) < Math.min(b.y + 13 - hit.y, hit.y + hit.h - (b.y - 13));
            if (side) b.vx = -b.vx; else b.vy = -b.vy;
            note(660 + hit.points * 90, 0, 0.1);
            if (!this.bricks.length) { this.level++; this.score += 25; sound.good(); this.wall(); this.park(); return; }
          }
          if (b.y > H + 20) {
            this.lives--; sound.crash();
            if (this.lives <= 0) return finish(this.score + ' points');
            this.park(); return;
          }
        }
      },
      draw() {
        sky('#241047', '#3d1560');
        for (const r of this.bricks) { box(r.x, r.y, r.w, r.h, 9, r.color); box(r.x + 6, r.y + 5, r.w - 12, 9, 5, 'rgba(255,255,255,.35)'); }
        box(this.x - 94, H - 52, 188, 20, 10, '#4cc9f0'); box(this.x - 94, H - 52, 188, 7, 4, '#c9f2ff');
        c.fillStyle = '#fff'; c.beginPath(); c.arc(this.ball.x, this.ball.y, 14, 0, 7); c.fill();
        c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(this.ball.x - 4, this.ball.y - 4, 5, 0, 7); c.fill();
        hud(this.score, 'Level ' + this.level + '  ' + '❤️'.repeat(Math.max(0, this.lives)));
        if (!this.ball.live && mode === 'play') shadowText('Press OK to launch!', W / 2, H - 116, 30, '#ffd23f');
      },
    },
    {
      id: 'memory', name: 'Memory Match', sign: '🐼', color: 'linear-gradient(120deg,#b5179e,#ff5d8f)',
      about: 'Two players, pass the remote', hint: 'Move with the arrows  ·  OK flips a card',
      init() {
        const animals = ['🐼', '🦊', '🐸', '🦁', '🐙', '🦉'];
        this.cards = mix([...animals, ...animals]).map(a => ({ a, up: false, won: 0 })); this.note = ''; this.noteT = 0;
        this.at = 0; this.first = -1; this.turn = 1; this.won = [0, 0]; this.lockT = 0; this.score = 0; this.hide = null;
      },
      press(k) {
        const x = this.at % 4, y = Math.floor(this.at / 4);
        if (k === 'ArrowLeft') this.at = y * 4 + (x + 3) % 4;
        else if (k === 'ArrowRight') this.at = y * 4 + (x + 1) % 4;
        else if (k === 'ArrowUp') this.at = ((y + 2) % 3) * 4 + x;
        else if (k === 'ArrowDown') this.at = ((y + 1) % 3) * 4 + x;
        else if (k === 'Enter' && !this.lockT) {
          const card = this.cards[this.at];
          if (card.up) { note(220, 0, 0.07, 0.06); return; }
          card.up = true; sound.tick();
          if (this.first < 0) { this.first = this.at; return; }
          const other = this.cards[this.first];
          if (other.a === card.a) {
            other.won = card.won = this.turn; this.won[this.turn - 1]++; this.first = -1; this.note = 'Match! Go again 🎉'; this.noteT = 1.4; sound.good();
            if (this.cards.every(v => v.won)) {
              const [a, b] = this.won; this.score = Math.max(a, b);
              finish(a === b ? 'A draw, ' + a + ' pairs each!' : 'Player ' + (a > b ? 1 : 2) + ' wins ' + Math.max(a, b) + ' to ' + Math.min(a, b) + '!', true, 'All matched! 🎉');
            }
          } else { this.hide = [other, card]; this.first = -1; this.lockT = 1.5; }
          return;
        } else return;
        note(440, 0, 0.05, 0.05);
      },
      update(dt) {
        this.noteT = Math.max(0, this.noteT - dt);
        if (this.lockT > 0 && (this.lockT -= dt) <= 0) { this.lockT = 0; this.hide.forEach(v => { v.up = false; }); this.hide = null; this.turn = this.turn === 1 ? 2 : 1; }
      },
      draw() {
        sky('#2a0a4a', '#4a1160');
        const colors = ['#ffd23f', '#4cc9f0'];
        [1, 2].forEach(p => {
          const x = p === 1 ? 130 : W - 130, mine = this.turn === p && mode === 'play';
          if (mine) box(x - 104, 14, 208, 58, 18, 'rgba(255,255,255,.16)');
          shadowText('Player ' + p + '  ' + this.won[p - 1], x, 44, 30, colors[p - 1]);
        });
        if (mode === 'play') shadowText(this.noteT > 0 ? this.note : 'Player ' + this.turn + "'s turn", W / 2, 44, 28, colors[this.turn - 1]);
        this.cards.forEach((card, i) => {
          const x = 216 + (i % 4) * 140, y = 104 + Math.floor(i / 4) * 142;
          if (card.up) { box(x, y, 116, 126, 16, card.won ? colors[card.won - 1] : '#fff'); emoji(card.a, x + 58, y + 66, 72); }
          else {
            box(x, y, 116, 126, 16, '#6a4cff'); box(x + 9, y + 9, 98, 108, 12, '#5337dd');
            shadowText('?', x + 58, y + 66, 58, '#b9aee6');
          }
          if (i === this.at && mode === 'play') { c.strokeStyle = '#fff'; c.lineWidth = 6; c.beginPath(); c.roundRect(x - 7, y - 7, 130, 140, 20); c.stroke(); }
        });
      },
    },
    {
      id: 'stack', name: 'Stack Tower', sign: '🏗️', color: 'linear-gradient(120deg,#c77800,#ffd23f)',
      about: 'Drop the blocks. How tall can you go?', hint: 'OK  to drop the block',
      init() {
        this.blocks = [{ x: W / 2 - 170, w: 340 }]; this.score = 0; this.camera = 0; this.flash = 0; this.fall = null;
        this.spawn();
      },
      spawn() {
        const top = this.blocks[this.blocks.length - 1];
        this.moving = { x: Math.random() < 0.5 ? 30 : W - 30 - top.w, w: top.w, dir: 0 };
        this.moving.dir = this.moving.x < W / 2 ? 1 : -1; this.cool = 0.45;   // mashing OK must not drop the next block too
      },
      press(k) {
        if (k !== 'Enter' || this.fall || this.cool > 0) return;
        const top = this.blocks[this.blocks.length - 1], m = this.moving;
        let left = Math.max(top.x, m.x), right = Math.min(top.x + top.w, m.x + m.w);
        if (Math.abs(m.x - top.x) <= 18) { const w = Math.min(340, top.w + 16); left = clamp(top.x + top.w / 2 - w / 2, 16, W - 16 - w); right = left + w; this.flash = 0.8; sound.good(); }
        if (right - left < 18) { this.fall = { x: m.x, w: m.w, y: 0, v: 0 }; sound.crash(); return; }
        if (!this.flash && (m.x < left || m.x + m.w > right)) this.cut = { x: m.x < left ? m.x : right, w: m.x < left ? left - m.x : m.x + m.w - right, i: this.blocks.length, y: 0, v: 60 };
        this.blocks.push({ x: left, w: right - left }); this.score++;
        if (!this.flash) note(520 + (this.score % 8) * 60, 0, 0.14);
        this.spawn();
      },
      update(dt) {
        this.flash = Math.max(0, this.flash - dt); this.cool = Math.max(0, (this.cool || 0) - dt); if (this.cut) { this.cut.v += 1500 * dt; this.cut.y += this.cut.v * dt; if (this.cut.y > 520) this.cut = null; }
        const want = Math.max(0, this.blocks.length * 44 - 300);
        this.camera += (want - this.camera) * Math.min(1, dt * 5);
        if (this.fall) {
          this.fall.v += 1600 * dt; this.fall.y += this.fall.v * dt;
          if (this.fall.y > 420) finish(this.score + (this.score === 1 ? ' block high' : ' blocks high'));
          return;
        }
        const m = this.moving, speed = 232 + Math.min(228, this.score * 15);
        m.x += m.dir * speed * dt;
        if (m.x < 16) { m.x = 16; m.dir = 1; }
        if (m.x + m.w > W - 16) { m.x = W - 16 - m.w; m.dir = -1; }
      },
      draw() {
        sky('#2b6cb0', '#aee3ff');
        emoji('☁️', 130, 80, 70); emoji('☁️', 830, 140, 58); emoji('☀️', 880, 58, 56);
        const colors = ['#ff5d8f', '#ff8a5b', '#ffd23f', '#3ddc97', '#4cc9f0', '#b794ff'];
        const base = H - 26 + this.camera;
        c.fillStyle = '#5da838'; c.fillRect(0, base, W, H);
        const drawBlock = (b, i, dy) => {
          const y = base - (i + 1) * 44 + (dy || 0);
          box(b.x, y, b.w, 42, 8, colors[i % colors.length]);
          box(b.x + 6, y + 5, Math.max(0, b.w - 12), 10, 5, 'rgba(255,255,255,.4)');
          // A little face, so the tower looks alive.
          if (b.w > 70) { c.fillStyle = 'rgba(20,10,50,.75)'; for (const s of [-14, 14]) { c.beginPath(); c.arc(b.x + b.w / 2 + s, y + 20, 4, 0, 7); c.fill(); } c.strokeStyle = 'rgba(20,10,50,.75)'; c.lineWidth = 3; c.beginPath(); c.arc(b.x + b.w / 2, y + 22, 9, 0.3, Math.PI - 0.3); c.stroke(); }
        };
        this.blocks.forEach((b, i) => drawBlock(b, i)); if (this.cut) drawBlock(this.cut, this.cut.i, this.cut.y);
        if (this.fall) drawBlock(this.fall, this.blocks.length, this.fall.y);
        else {
          const y = base - (this.blocks.length + 1) * 44;
          c.strokeStyle = 'rgba(20,10,50,.55)'; c.lineWidth = 3; c.setLineDash([7, 7]);
          c.beginPath(); c.moveTo(this.moving.x + this.moving.w / 2, 0); c.lineTo(this.moving.x + this.moving.w / 2, y); c.stroke(); c.setLineDash([]);
          drawBlock(this.moving, this.blocks.length);
        }
        hud(this.score, this.flash ? 'PERFECT! ✨' : '');
      },
    },
  ];

  let result = '', overTitle = '', cursorAt = 0;
  function finish(line, noBest, title) {
    if (mode !== 'play') return;
    mode = 'over'; overAt = performance.now(); held.clear();
    const b = noBest ? 0 : saveBest(game.id, game.score);
    overTitle = title || 'Great job! 🎉';
    result = line + (b && game.score >= b && game.score > 0 ? '  ·  New best! 🏆' : b ? '  ·  Best ' + b : '');
    sound.end();
  }

  // ---- Screens and the loop
  function menu() {
    mode = 'menu'; game = null; held.clear(); cancelAnimationFrame(frame);
    const top = make('div', 'top');
    top.append(make('h1', '', '🎮 Kids Remote Games'), make('div', 'dim', 'Just the TV remote. Pick one!'));
    const grid = make('div', 'kids');
    GAMES.forEach((g, i) => {
      const card = make('div', 'kid' + (i === at ? ' on' : ''));
      card.style.background = g.color;
      card.append(make('div', 'kid-sign', g.sign), make('b', '', g.name), make('small', '', g.about));
      const b = best(g.id);
      if (b && g.id !== 'memory') card.append(make('em', '', 'Best ' + b));
      grid.append(card);
    });
    app.replaceChildren(top, grid, make('p', 'kids-foot', 'Arrows to pick  ·  OK to play  ·  Back for the party games'));
  }
  function start(i) {
    at = i; game = GAMES[i]; mode = 'ready'; held.clear();
    canvas = make('canvas', 'kids-canvas'); canvas.width = W; canvas.height = H; c = canvas.getContext('2d', { alpha: false }); game.cachedBest = best(game.id);
    app.replaceChildren(canvas);
    game.init();
    last = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(loop);
  }
  function loop(now) {
    if (!open_ || mode === 'menu') return;
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
    try { if (mode === 'play') game.update(dt); game.draw(); } catch (e) { console.error(e); menu(); return; }
    if (mode === 'ready') overlay(game.sign + '  ' + game.name, game.hint, 'Press OK to start  ·  Back for games');
    if (mode === 'paused') overlay('Paused ⏸️', '', 'OK to keep playing  ·  Back for games');
    if (mode === 'over') overlay(overTitle, result, 'OK to play again  ·  Back for games');
    frame = requestAnimationFrame(loop);
  }

  document.addEventListener('keydown', e => {
    if (!open_) return;
    const k = e.key === ' ' ? 'Enter' : e.key;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'].includes(k)) return;
    e.preventDefault();
    // A held D-pad repeats far faster than a kid can follow a cursor.
    if (e.repeat && k !== 'Enter' && (mode === 'menu' || (game && game.id === 'memory'))) {
      if (performance.now() - cursorAt < 170) return;
    }
    if (k !== 'Enter') cursorAt = performance.now();
    if (mode === 'menu') {
      const x = at % 3, y = Math.floor(at / 3);
      if (k === 'ArrowLeft') at = y * 3 + (x + 2) % 3;
      else if (k === 'ArrowRight') at = y * 3 + (x + 1) % 3;
      else if (k === 'ArrowUp' || k === 'ArrowDown') at = (y ? 0 : 3) + x;
      else if (k === 'Enter' && !e.repeat) { sound.good(); return start(at); }
      else return;
      sound.tick(); [...document.querySelectorAll('.kid')].forEach((g, i) => g.classList.toggle('on', i === at)); return;
    }
    if (mode === 'paused') { if (k === 'Enter' && !e.repeat) { mode = 'play'; held.clear(); last = performance.now(); } return; }
    held.add(k);
    if (mode === 'ready') { if (k === 'Enter' && !e.repeat) { mode = 'play'; held.clear(); last = performance.now(); sound.good(); if (game.id === 'hop') game.press('Enter'); } return; }
    // A short pause on the score, so mashing OK does not skip past it.
    if (mode === 'over') { if (k === 'Enter' && !e.repeat && performance.now() - overAt > 700) { const i = at; start(i); mode = 'play'; last = performance.now(); if (game.id === 'hop') game.press('Enter'); } return; }
    // Holding a button is for moving; single presses do not repeat, except walking a cursor.
    if (game.press && (!e.repeat || (game.id === 'memory' && k !== 'Enter'))) game.press(k);
  });
  document.addEventListener('keyup', e => { held.delete(e.key === ' ' ? 'Enter' : e.key); });
  // Nothing may stay stuck down when the TV looks away.
  document.addEventListener('visibilitychange', () => { held.clear(); if (document.hidden && mode === 'play') mode = 'paused'; });
  window.addEventListener('blur', () => held.clear());

  return {
    active: () => open_,
    open() { open_ = true; menu(); },
    /** Back: game to the kids menu, menu back to the party lobby. */
    back() {
      held.clear();
      // One slipped Back pauses; it does not throw the game away.
      if (mode === 'play') { mode = 'paused'; return 'stay'; }
      if (mode !== 'menu') { if (game && game.id !== 'memory') saveBest(game.id, game.score || 0); menu(); return 'stay'; }
      open_ = false; cancelAnimationFrame(frame); t.done(); return 'stay';
    },
  };
};
