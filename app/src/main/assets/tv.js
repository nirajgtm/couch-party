// The games, on the TV. Phones only show the screen they are given here and send back what was pressed.
(() => {
  'use strict';
  const query = new URLSearchParams(location.search), FAST = +query.get('fast') || 1;   // tests run the clock faster
  const app = document.getElementById('app'), COLORS = ['#ffd23f', '#3ddc97', '#4cc9f0', '#ff8a5b', '#ff6fa3', '#b794ff', '#c6f135', '#ffffff'];
  const MAX = 8;
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const mix = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const plain = s => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '').replace(/^(the|an|a)(?=.{3})/, '');
  const one = s => plain(s).replace(/(?<=.{3})s$/, '');   // one or many of it is the same answer
  /** [n] of a list, none again until all have been used. With [kinds], [[name, how many], ...], at most [most] of a kind, so that it stays varied. */
  function fresh(name, list, n, kinds, most) {
    const kind = i => { for (const [k, many] of kinds) { if (i < many) return k; i -= many; } return ''; }, had = {};
    let used = [];
    try { used = JSON.parse(localStorage.getItem(name)) || []; } catch (e) { /* none */ }
    let left = list.map((_, i) => i).filter(i => !used.includes(i));
    if (left.length < n) { used = []; left = list.map((_, i) => i); }
    const all = mix(left), some = kinds ? all.filter(i => { const k = kind(i); had[k] = (had[k] || 0) + 1; return k === 'hand' || had[k] <= most; }) : all;
    const pick = mix(some.concat(all.filter(i => !some.includes(i))).slice(0, n));
    localStorage.setItem(name, JSON.stringify(used.concat(pick)));
    return pick.map(i => list[i]);
  }

  // ---- Sound: short notes, made here
  let audio = null;
  function note(hz, at = 0, long = 0.12, loud = 0.12) {
    try {
      audio = audio || new AudioContext();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
      o.type = 'triangle'; o.frequency.value = hz;
      g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.001, t + long);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + long);
    } catch (e) { /* silent */ }
  }
  const sound = { in: () => { note(520); note(780, 0.09); }, done: () => note(660), good: () => [523, 659, 784].forEach((h, i) => note(h, i * 0.09, 0.2)), end: () => [392, 523, 659, 784, 1047].forEach((h, i) => note(h, i * 0.12, 0.3)), crash: () => note(90, 0, 0.35, 0.25), tick: () => note(440, 0, 0.08) };

  // ---- Players
  const players = [];            // {pid, name, color, score, conn, view}
  let ws, hello = { address: '' }, session = null, at = 0, turn = 0, kids = null;   // kids: the remote-only games, when open they own the screen
  const on = () => players.filter(p => p.conn);
  const leader = () => on()[0];
  /** Puts a screen on a phone; [after] sends what else belongs to it, also when the phone comes back. */
  function show(p, view, after) {
    p.view = view;
    p.after = after;
    view.n = ++turn;
    view.from = performance.now();
    tell(p);
  }
  function tell(p) {
    if (!p.conn) return;
    const whole = (p.view.secs || 0) / FAST, left = Math.max(0, whole - (performance.now() - p.view.from) / 1000);
    ws.send(p.conn + ' ' + JSON.stringify(Object.assign({ t: 'view', playing: !!session && !session.end, me: { name: p.name, color: p.color, score: p.score } }, p.view, { whole, left })));
    if (p.after) p.after();
  }
  const raw = (p, m) => { if (p.conn) ws.send(p.conn + ' ' + JSON.stringify(m)); };
  function rest(p, title = 'Get ready…', text = '') { show(p, { v: 'wait', title, text }); }
  /** The same question again, with the answer that was given marked. */
  function lock(p, mine, step) { show(p, Object.assign({}, p.view, { mine, step, secs: 0 })); }
  function board(p, title, list, end) { show(p, { v: 'scores', title, end, list: [...list].sort((a, c) => c.score - a.score).map(x => ({ name: x.name, color: x.color, score: x.score, me: x === p })) }); }
  function chip(p) {
    const c = make('div', 'who' + (p.conn ? '' : ' off'));
    c.append(make('span', 'nm', p.name));
    c.style.setProperty('--c', p.color);
    c.dataset.l = p.name.slice(0, 1).toUpperCase();
    return c;
  }
  function people(list, scores) { const b = make('div', 'people'); for (const p of list) { const c = chip(p); if (scores) c.append(make('em', '', String(p.score))); c.player = p; b.append(c); } return b; }

  function connect() {
    ws = new WebSocket('ws://' + location.host + '/host?k=' + query.get('k'));
    ws.onmessage = e => {
      if (e.data[0] === '{') {
        const m = JSON.parse(e.data);
        if (m.t === 'hello') { hello = m; if (!session && !(kids && kids.active())) lobby(); }
        if (m.t === 'close') { const p = players.find(x => x.conn === m.c); if (p) { p.conn = 0; changed(); } }
        return;
      }
      const space = e.data.indexOf(' '), conn = +e.data.slice(0, space);
      let m;
      try { m = JSON.parse(e.data.slice(space + 1)); } catch (x) { return; }
      if (m && typeof m === 'object') heard(conn, m);
    };
    ws.onclose = () => { for (const p of players) p.conn = 0; setTimeout(connect, 1000); };
  }
  function heard(conn, m) {
    if (m.t === 'join') {
      const pid = String(m.pid || '').slice(0, 40), name = String(m.name || '').replace(/\s+/g, ' ').trim().slice(0, 12);
      if (!pid || !name) return;
      let p = players.find(x => x.pid === pid);
      if (!p) {
        // Places of people who left go to new ones, between games.
        if (players.length >= MAX && !session) { const gone = players.findIndex(x => !x.conn); if (gone >= 0) players.splice(gone, 1); }
        if (players.length >= MAX) { ws.send(conn + ' ' + JSON.stringify({ t: 'full' })); return; }
        p = { pid, score: 0, color: COLORS.find(c => !players.some(x => x.color === c)) };
        players.push(p);
        sound.in();
      }
      let free = name;
      for (let i = 2; players.some(x => x !== p && x.name === free); i++) free = name.slice(0, 10) + ' ' + i;
      p.name = free;
      p.conn = conn;
      if (kids && kids.active()) rest(p, 'Kids games are on the TV', 'Played with the TV remote. Party games come back after.');
      else if (session && !p.view) rest(p, 'You\'re in!', GAMES[at].once ? 'This game has started. You\'ll play in the next one.' : 'You\'ll play from the next round.');
      // Somebody who was away when this question came would only see an old one.
      else if (session && !session.end && session.who && !session.who.includes(p)) rest(p, 'Welcome back!', 'You\'ll play from the next question.');
      else if (p.view) tell(p);
      changed();
      return;
    }
    const p = players.find(x => x.conn === conn);
    if (!p) return;
    if (!session && !(kids && kids.active()) && m.t === 'start' && p === leader()) { begin(GAMES.findIndex(g => g.id === m.g)); return; }
    if (session && session.end && m.t === 'next') { quit(); if (m.again) begin(at); return; }
    // Anyone may stop a game. Their phone has asked them if they are sure.
    if (m.t === 'quit') { if (session && !session.end) { quit(); toast(p.name + ' ended the game'); for (const x of on()) if (x !== p) raw(x, { t: 'say', text: p.name + ' ended the game' }); } return; }
    if (session && session.heard) session.heard(p, m);
  }
  /** Somebody came or went. */
  function changed() {
    if (kids && kids.active()) return;   // a phone joining must not take the TV from a kid mid-game
    if (!session) lobby(); else if (session.changed) session.changed();
  }

  // ---- A game going on. Leaving it makes every wait in it fail, which ends it.
  class Quit extends Error { }
  function wait(s) {
    const mine = session;
    return new Promise((ok, no) => {
      const stop = () => { clearTimeout(t); no(new Quit()); };
      const t = setTimeout(() => { mine.stops.delete(stop); ok(); }, s * 1000 / FAST);
      mine.stops.add(stop);
    });
  }
  /**
   * Waits until each of [who] has answered, or [secs] have passed. take(p, m) gives what counts as the answer,
   * or undefined. Resolves to a map of player: {v, left}, left being the share of the time still to go.
   */
  function gather(who, secs, take, marks, patient) {
    const mine = session, got = new Map(), from = performance.now();
    let t = 0, hurried = false;
    return new Promise((ok, no) => {
      const clean = () => { clearTimeout(t); mine.stops.delete(stop); mine.heard = mine.changed = mine.who = null; };
      const end = () => { clean(); const b = app.querySelector('.bar div'); if (b) b.style.animationPlayState = 'paused'; ok(got); };
      const stop = () => { clean(); no(new Quit()); };
      t = setTimeout(end, secs * 1000 / FAST);
      mine.who = who.length > 1 ? who : null;
      mine.stops.add(stop);
      const check = () => {
        const here = who.filter(p => p.conn), slow = here.filter(p => !got.has(p));
        if (here.length && !slow.length) { end(); return; }
        // Nobody should have to wait long for one person.
        if (patient || hurried || slow.length !== 1 || here.length < 3 || secs - (performance.now() - from) * FAST / 1000 < 11) return;
        hurried = true;
        clearTimeout(t);
        t = setTimeout(end, 10000 / FAST);
        const bar = app.querySelector('.bar');
        if (bar && bar.firstChild) { const b = make('div'); b.style.width = 1000 / secs + '%'; b.style.animationDuration = 10 / FAST + 's'; bar.replaceChildren(b); }
        raw(slow[0], { t: 'hurry', left: 10 / FAST });
      };
      mine.changed = check;
      mine.heard = (p, m) => {
        if (!who.includes(p) || got.has(p)) return;
        const v = take(p, m);
        if (v === undefined) return;
        got.set(p, { v, left: Math.max(0, 1 - (performance.now() - from) * FAST / secs / 1000) });
        sound.done();
        if (marks) for (const c of marks.children) if (c.player === p) c.classList.add('done');
        check();
      };
    });
  }
  function quit() {
    const s = session;
    if (!s) return;
    session = null;
    s.over = true;
    for (const stop of [...s.stops]) stop();
    lobby();
  }
  async function begin(i) {
    const g = GAMES[i];
    if (!g || session) return;
    if (g.remote) { at = i; kids.open(); for (const p of on()) rest(p, 'Kids games are on the TV', 'Played with the TV remote. Party games come back after.'); return; }
    if (on().length < g.min) { toast(on().length ? g.name + ' needs ' + g.min + ' players. Scan the code to join.' : 'Scan the code with a phone first.'); return; }
    at = i;
    const mine = session = { stops: new Set() };
    for (const p of players) { p.score = 0; p.view = null; }
    try {
      const who = on(), marks = people(who), secs = Math.max(8, Math.min(14, Math.round(g.how.length / 9)));
      app.replaceChildren(middle(make('div', 'sign', g.sign), make('h1', 'name', g.name), make('p', 'how', g.how), make('p', 'dim', 'To stop early, tap Quit on a phone or press Back on the remote.')), marks);
      crowd();
      for (const p of who) show(p, { v: 'pick', secs, step: g.name, title: g.how, options: [{ text: 'Got it', color: 3 }] });
      const views = new Map(who.map(p => [p, p.view.n]));
      sound.good();
      await gather(who, secs, (p, m) => { if (m.t !== 'pick' || m.n !== views.get(p) || m.i !== 0) return undefined; rest(p, g.name, 'Waiting for the others…'); return 1; }, marks, true);
      await g.play();
      await podium();
    } catch (e) {
      if (!(e instanceof Quit)) { console.error(e); if (session === mine) toast('That game had a problem and was stopped.'); }
    }
    if (session === mine) { session = null; lobby(); }
  }

  // ---- Screens
  function screen(...parts) { const b = make('div', 'grow'); b.append(...parts); app.replaceChildren(b); return b; }
  /** A round's screen: its heading, a clock of [secs], then [parts]. */
  function stage(title, right, secs, ...parts) {
    const head = make('div', 'head'), bar = make('div', 'bar');
    const names = make('div', 'title'), game = GAMES[at].name;
    if (game !== title) names.append(make('small', '', game));
    names.append(make('h2', '', title));
    head.append(names, make('div', 'dim', right), make('div', 'tally'));
    if (!secs) bar.classList.add('none');
    if (secs) { const b = make('div'); b.style.animationDuration = secs / FAST + 's'; bar.append(b); }
    app.replaceChildren(head, bar, ...parts);
    if (session && !session.end) tally();
    crowd();
  }
  /** Smaller names and answers when there are many. */
  function crowd() {
    for (const b of app.querySelectorAll('.people')) b.classList.toggle('many', b.children.length > 4);
    for (const b of app.querySelectorAll('.opts')) b.classList.toggle('many', b.children.length > 4);
  }
  const middle = (...parts) => { const b = make('div', 'grow mid'); b.append(...parts); return b; };
  let toasting = 0;
  function toast(text) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const t = make('div', 'toast', text);
    document.body.append(t);
    clearTimeout(toasting);
    toasting = setTimeout(() => t.remove(), 4000);
  }
  function scores(list) {
    const b = make('div');
    if (list.length > 5) b.className = 'tight';
    [...list].sort((a, c) => c.score - a.score).forEach((p, i) => {
      const place = list.filter(x => x.score > p.score).length + 1, r = make('div', 'score' + (place > 1 ? '' : ' first'));
      r.style.setProperty('--c', p.color);
      r.style.animationDelay = (list.length - 1 - i) * 0.3 + 's';
      r.append(make('u', '', String(place)), p.name, make('span', '', String(p.score)));
      b.append(r);
    });
    return b;
  }
  const inGame = () => players.filter(p => p.conn || p.score > 0);
  /** Everyone's points, at the top right while a game goes on. */
  function tally() {
    const old = app.querySelector('.tally');
    if (!old) return;
    old.replaceChildren(...[...inGame()].sort((a, b) => b.score - a.score).map(p => { const c = make('span'); c.append(make('i', '', p.name)); c.style.setProperty('--c', p.color); c.append(make('b', '', String(p.score))); return c; }));
    old.classList.toggle('many', old.children.length > 4);
  }
  async function podium() {
    const list = [...inGame()].sort((a, b) => b.score - a.score), best = list.filter(p => p.score === list[0].score);
    session.end = true;
    // From the last place up to the winner.
    const win = make('div', 'big win', list[0] && list[0].score ? '🏆 ' + best.map(p => p.name).join(' and ') + (best.length > 1 ? ' win!' : ' wins!') : 'Nobody scored!');
    win.style.animationDelay = list.length * 0.3 + 's';
    stage('Final scores', 'Continue on your phone', 0, middle(win, scores(list)));
    const mine = session;
    setTimeout(() => { if (session === mine) sound.end(); }, list.length * 300 / FAST);
    for (const p of on()) { const place = list.filter(x => x.score > p.score).length + 1; board(p, place === 1 && p.score ? 'You won! 🏆' : 'You came number ' + place, list, true); }
    await wait(60);
  }

  const code = make('img');
  function lobby() {
    const all = make('div', 'grow lobby'), join = make('div', 'join'), side = make('div', 'side'), games = make('div', 'games');
    if (hello.address) {
      const src = '/qr.svg?k=' + query.get('k') + '&a=' + encodeURIComponent(hello.address);
      if (code.getAttribute('src') !== src) code.src = src;
      code.alt = 'QR code';
      join.append(code, make('div', '', 'Scan to play'), make('div', 'dim small', 'On the same Wi-Fi. Or open'), make('div', 'where', hello.address));
    } else join.append(make('h2', '', 'No network'), make('p', 'dim', 'Connect the TV to your Wi-Fi, so that phones can join.'));
    GAMES.forEach((g, i) => {
      const c = make('div', 'game' + (i === at ? ' on' : ''));
      c.style.background = g.color;
      c.append(make('b', '', g.name), make('small', '', g.remote ? 'No phone needed' : g.min + '–' + MAX + ' players'), make('i', '', g.sign));
      if (on().length && on().length < g.min) c.classList.add('few');
      games.append(c);
    });
    const here = on();
    side.append(here.length ? people(here) : make('div', 'dim people', 'Nobody has joined yet.'), games, make('p', 'about', GAMES[at].about));
    all.append(join, side);
    const top = make('div', 'top');
    top.append(make('h1', '', 'Couch Party'), make('div', 'dim', here.length ? here[0].name + ' picks the game on their phone' : 'Scan the code with your phone to join'));
    app.replaceChildren(top, all);
    const list = GAMES.filter(g => !g.remote).map(g => ({ id: g.id, name: g.name, about: g.about, color: g.color, ok: here.length >= g.min, min: g.min }));
    here.forEach((p, i) => i ? show(p, { v: 'wait', lobby: true, title: 'You\'re in!', text: here[0].name + ' picks the game.' }) : show(p, { v: 'menu', lobby: true, games: list }));
  }
  kids = KIDS({ make, mix, sound, note, app, done: () => lobby() });
  document.addEventListener('keydown', e => {
    if (kids.active()) return;   // kids.js hears the remote itself
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key];
    if (session) { if (e.key === 'Enter') quitAtEnd(); return; }
    if (step) {
      const to = at + step;
      if (to < 0 || to >= GAMES.length || (Math.abs(step) === 1 && Math.floor(to / 3) !== Math.floor(at / 3))) return;
      at = to;
      [...document.querySelectorAll('.game')].forEach((g, i) => g.classList.toggle('on', i === at));
      app.querySelector('.about').textContent = GAMES[at].about;
      sound.tick();
    } else if (e.key === 'Enter') begin(at);
  });
  /** OK on the final scores goes back to the lobby. */
  function quitAtEnd() { if (session.end) quit(); }
  /** The Back button: out of a game, then out of the app. */
  window.back = () => { if (kids.active()) return kids.back(); if (!session) return 'exit'; quit(); return 'stay'; };

  // ---- Quiz Rush
  async function quiz() {
    const list = fresh('quiz4', QUIZ, 15, QUIZ_KINDS, 2);
    for (let i = 0; i < list.length; i++) {
      const [q, ...a] = list[i], order = mix([0, 1, 2, 3]), who = on(), opts = make('div', 'opts'), marks = people(who);
      const title = 'Question ' + (i + 1) + ' of ' + list.length, text = make('div', 'big', q), times = i === list.length - 1 ? 2 : 1, last = times > 1 ? ' · double points!' : '';
      order.forEach((k, n) => opts.append(make('div', 'opt c' + n, a[k])));
      stage(title, last ? 'The last one: double points!' : 'Faster is worth more', 18, middle(text, opts), marks);
      for (const p of who) show(p, { v: 'pick', step: title + last, secs: 18, title: q, options: order.map((k, n) => ({ text: a[k], color: n })) });
      const views = new Map(who.map(p => [p, p.view.n]));
      const got = await gather(who, 18, (p, m) => {
        if (m.t !== 'pick' || m.n !== views.get(p) || !Number.isInteger(m.i) || !(m.i in order)) return undefined;
        lock(p, m.i, 'Locked in');
        return order[m.i];
      }, marks);
      [...opts.children].forEach((o, n) => {
        o.classList.add(order[n] ? 'no' : 'yes');
        const by = who.filter(p => got.has(p) && got.get(p).v === order[n]).map(p => p.name);
        if (by.length) o.append(make('small', '', by.join(', ')));
      });
      let any = false;
      for (const p of who) {
        const mine = got.get(p), right = mine && mine.v === 0, add = right ? (500 + Math.round(mine.left * 50) * 10) * times : 0;
        p.score += add;
        any = any || right;
        show(p, { v: 'pick', step: right ? 'Right! +' + add : mine ? 'Not this time' : 'Too slow', title: q, mine: mine ? order.indexOf(mine.v) : -1, options: order.map((k, n) => ({ text: a[k], color: n, good: !k })) });
      }
      if (any) sound.good(); else sound.crash();
      tally();
      await wait(4.5);
    }
  }

  // ---- Bluff
  /** Whether a lie is really the truth, also with a slip in the spelling or a word around it. */
  const tooTrue = (x, s) => {
    const a = one(x), b = one(s), has = (long, short) => short.length > 3 && (' ' + long.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ').includes(' ' + short.toLowerCase().trim() + ' ');
    return a === b || (Math.min(a.length, b.length) > 4 && close(a, b)) || has(x, s) || has(s, x);
  };
  async function bluff() {
    const list = fresh('facts4', FACTS, 15, FACT_KINDS, 2);
    for (let i = 0; i < list.length; i++) {
      const f = list[i], who = on(), marks = people(who), text = make('div', 'big', f.q.replace('___', '_____')), title = 'Round ' + (i + 1) + ' of ' + list.length, times = i === list.length - 1 ? 2 : 1, last = times > 1 ? ' · double points!' : '';
      stage(title, last ? 'The last one: double points!' : 'Make up an answer that could be true', 60, middle(text), marks);
      for (const p of who) show(p, { v: 'write', step: title + last, secs: 60, title: text.textContent, text: 'Write a fake answer to fool the others', max: 40, button: 'Send' });
      const lies = await gather(who, 60, (p, m) => {
        if (m.t !== 'text') return undefined;
        const s = String(m.s || '').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (!plain(s)) return undefined;
        if ([f.a, ...(f.also || [])].some(x => tooTrue(x, s))) { raw(p, { t: 'say', text: "That's the real answer! Write something false." }); return undefined; }
        rest(p, text.textContent, 'You said: ' + s + '. Waiting for the others…');
        return s;
      }, marks);
      const options = [{ text: f.a, real: true, by: [] }];
      for (const [p, { v }] of lies) { const same = options.find(o => plain(o.text) === plain(v)); if (same) same.by.push(p); else options.push({ text: v, by: [p] }); }
      for (const d of f.d) if (options.length < 4 && !options.some(o => plain(o.text) === plain(d))) options.push({ text: d, by: [] });
      const mixed = mix(options), voters = on(), opts = make('div', 'opts'), marks2 = people(voters);
      for (const o of mixed) opts.append(make('div', 'opt', o.text));
      text.style.fontSize = '25px';
      stage(title, 'Which one is true?', 30, middle(text, opts), marks2);
      for (const p of voters) show(p, { v: 'pick', step: 'Which one is true?', secs: 30, title: text.textContent, options: mixed.map(o => ({ text: o.text, off: o.by.includes(p) })) });
      const views = new Map(voters.map(p => [p, p.view.n]));
      const votes = await gather(voters, 30, (p, m) => {
        const o = m.t === 'pick' && m.n === views.get(p) && Number.isInteger(m.i) ? mixed[m.i] : null;
        if (!o || o.by.includes(p)) return undefined;
        lock(p, m.i, 'Locked in');
        return o;
      }, marks2);
      for (const p of voters) if (!votes.has(p)) lock(p, -1, 'Time is up');
      const fooled = new Map(), notes = [];
      // The lies that worked first, the truth last.
      for (const o of mixed.filter(x => !x.real && [...votes.values()].some(v => v.v === x)).concat(options[0])) {
        const box = opts.children[mixed.indexOf(o)], by = voters.filter(p => votes.has(p) && votes.get(p).v === o);
        await wait(1.2);
        box.classList.add(o.real ? 'yes' : 'lie');
        if (o.real) for (const x of opts.children) if (x !== box) x.classList.add('no');
        box.append(make('small', '', notes[mixed.indexOf(o)] = o.real ? 'TRUE! ' + (by.map(p => p.name).join(', ') || 'Nobody') + ' got it' : (o.by.map(p => p.name).join(' and ') || 'The TV') + ' fooled ' + by.map(p => p.name).join(', ')));
        if (o.real) { box.classList.add('c3'); by.forEach(p => { p.score += 1000 * times; }); sound.good(); } else { o.by.forEach(p => { p.score += 500 * by.length * times; fooled.set(p, (fooled.get(p) || 0) + by.length); }); sound.crash(); }
        tally();
        // The phones get it all together with the truth.
        if (o.real) for (const p of voters) {
          const found = votes.has(p) && votes.get(p).v.real, step = [found ? 'You found the truth! +' + 1000 * times : '', fooled.has(p) ? 'You fooled ' + fooled.get(p) + '! +' + 500 * fooled.get(p) * times : ''].filter(Boolean).join(' ');
          show(p, { v: 'pick', step: step || 'Not this time', title: text.textContent, mine: votes.has(p) ? mixed.indexOf(votes.get(p).v) : -1, options: mixed.map((x, n) => ({ text: x.text, good: !!x.real, note: notes[n] })) });
        }
        await wait(1.8);
      }
      await wait(3.5);
    }
  }

  // ---- Sketch It
  const close = (a, b) => {
    if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false;
    let i = 0, j = 0, slips = 0;
    while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++slips > 1) return false; if (a.length >= b.length) i++; if (b.length >= a.length) j++; }
    return slips + (a.length - i) + (b.length - j) <= 1;
  };
  /** How a word sounds, for the many ways to spell Hindi and Urdu in English. */
  const sounds = s => plain(s).replace(/w/g, 'v').replace(/ph/g, 'f').replace(/z/g, 'j').replace(/ee|ie|ey/g, 'i').replace(/oo|ou/g, 'u').replace(/([bcdgjkpt])h/g, '$1').replace(/h$/, '').replace(/y/g, 'i').replace(/(.)\1+/g, '$1').replace(/h(?![aeiou])/g, '');
  /** Whether a guess is the answer, give or take the spelling. */
  function alike(guess, answer) {
    const a = plain(guess), b = plain(answer), x = sounds(guess), y = sounds(answer);
    return a === b || (b.length > 7 && close(a, b)) || (x.length > 2 && x === y) || (y.length > 6 && close(x, y));
  }
  const LEVELS = [{ id: 'medium', name: 'Medium', times: 1, color: 3 }, { id: 'hard', name: 'Hard', times: 1.5, color: 2 }, { id: 'expert', name: 'Expert', times: 2, color: 0 }];
  async function sketch() {
    const rounds = on().length < 4 ? 2 : 1, played = new Map();
    for (let r = 0; r < rounds; r++) {
      for (let artist; (artist = on().find(p => (played.get(p) || 0) <= r)); ) {
        if (on().length < 2) {
          toast('Waiting for somebody to come back.');
          for (let n = 0; n < 60 && on().length < 2; n++) await wait(0.5);
          if (on().length < 2) return;
          continue;
        }
        played.set(artist, (played.get(artist) || 0) + 1);
        const choice = LEVELS.map(l => fresh('words-' + l.id, WORDS[l.id], 1)[0]);
        stage(artist.name + ' is picking a word', '', 15, middle(chip(artist)));
        for (const p of on()) if (p !== artist) rest(p, artist.name + ' draws next', 'Get ready to guess.');
        show(artist, { v: 'pick', secs: 15, title: 'What will you draw?', options: choice.map((text, i) => ({ text, color: LEVELS[i].color, note: LEVELS[i].name + (i ? ' · ' + LEVELS[i].times + '× points' : '') })) });
        const n = artist.view.n;
        const pick = await gather([artist], 15, (p, m) => m.t === 'pick' && m.n === n && Number.isInteger(m.i) && m.i in choice ? m.i : undefined);
        if (!artist.conn) { toast(artist.name + ' left. Next!'); await wait(2); continue; }
        const picked = pick.has(artist) ? pick.get(artist).v : 0, word = choice[picked], level = LEVELS[picked], secs = 80, label = artist.name + ' is drawing', worth = level.name + (picked ? ' · ' + level.times + '× points' : '');
        const box = make('div', 'draw'), canvas = make('canvas'), says = make('div', 'says'), side = make('div', 'besides'), ink = canvas.getContext('2d');
        canvas.width = 800; canvas.height = 600;
        ink.lineCap = ink.lineJoin = 'round';
        const words = word.split(' '), blanks = words.map(x => x.replace(/[\p{L}\p{N}]/gu, '_\u00a0')).join('   '), strokes = [];
        side.append(make('div', 'blanks', blanks), make('div', 'dim', words.map(x => x.replace(/[^\p{L}\p{N}]/gu, '').length).join(' + ') + ' letters'), says);
        box.append(canvas, side);
        stage(label, worth, secs, box);
        show(artist, { v: 'draw', secs, title: word }, () => strokes.forEach(s => raw(artist, s)));
        const guessers = on().filter(p => p !== artist);
        for (const p of guessers) show(p, { v: 'write', see: true, secs, step: blanks + '\n' + words.map(x => x.replace(/[^\p{L}\p{N}]/gu, '').length).join(' + ') + ' letters', title: label, text: '', max: 30, button: 'Guess', again: true }, () => strokes.forEach(s => raw(p, s)));
        const mirror = s => { for (const p of guessers) if (p.view.see) raw(p, s); };
        const line = (p, text, hit) => { const d = make('div', hit ? 'hit' : ''); const b = make('b', '', p.name + ' '); b.style.color = p.color; d.append(b, text); says.append(d); while (says.children.length > 12) says.firstChild.remove(); };
        let order = 0;
        const all = [artist, ...guessers], inks = { last: null };
        const paint = s => {
          if (s.new || !inks.last) inks.last = [s.p[0], s.p[1]];
          ink.strokeStyle = s.c; ink.lineWidth = s.w; ink.beginPath(); ink.moveTo(...inks.last);
          for (let k = 0; k + 1 < s.p.length; k += 2) { inks.last = [s.p[k], s.p[k + 1]]; ink.lineTo(...inks.last); }
          ink.stroke();
        };
        const got = new Map();
        // Everyone can speak all the time here, so this listens by itself until all have it or time is up.
        await new Promise((ok, no) => {
          let away = 0;
          const mine = session, end = () => { clearTimeout(t); clearTimeout(away); mine.stops.delete(stop); mine.heard = mine.changed = null; ok(); };
          const stop = () => { clearTimeout(t); clearTimeout(away); mine.heard = mine.changed = null; no(new Quit()); }, from = performance.now();
          const t = setTimeout(end, secs * 1000 / FAST);
          mine.stops.add(stop);
          const check = () => { if (!artist.conn || guessers.every(p => got.has(p) || !p.conn)) end(); };
          mine.changed = () => { clearTimeout(away); away = setTimeout(() => { if (mine.changed) check(); }, 6000 / FAST); };
          mine.heard = (p, m) => {
            if (p === artist) {
              if (m.t === 'clear') { ink.clearRect(0, 0, 800, 600); strokes.length = 0; inks.last = null; mirror({ t: 'clear' }); }
              if (m.t === 'undo') {
                for (let s = strokes.pop(); s && !s.new; ) s = strokes.pop();
                ink.clearRect(0, 0, 800, 600); inks.last = null; mirror({ t: 'clear' });
                strokes.forEach(s => { paint(s); mirror(s); });
                return;
              }
              if (m.t !== 'ink' || !Array.isArray(m.p) || m.p.length > 400) return;
              const xy = m.p.map(Number);
              if (xy.some(v => !(v >= -50 && v <= 850))) return;
              const s = { t: 'ink', c: /^#[0-9a-f]{6}$/.test(m.c) ? m.c : '#000000', w: Math.max(2, Math.min(60, +m.w || 6)), new: !!m.new || !inks.last, p: xy };
              strokes.push(s);
              mirror(s);
              paint(s);
              return;
            }
            if (m.t !== 'text' || !guessers.includes(p) || got.has(p)) return;
            const s = String(m.s || '').replace(/\s+/g, ' ').trim().slice(0, 30);
            if (!plain(s)) return;
            // Long answers may have a slip in the spelling.
            if (alike(s, word)) {
              const left = Math.max(0, 1 - (performance.now() - from) * FAST / secs / 1000), add = Math.round((400 + Math.round(left * 40) * 10 + (order++ ? 0 : 200)) * level.times);
              got.set(p, add);
              p.score += add;
              artist.score += 300 * level.times;
              tally();
              line(p, 'got it!', true);
              sound.good();
              rest(p, 'You got it! +' + add, 'It was ' + word);
              raw(artist, { t: 'say', text: p.name + ' got it!' });
              check();
            } else if (close(plain(s), plain(word))) raw(p, { t: 'say', text: '"' + s + '" is very close!' });
            else { line(p, s); raw(p, { t: 'say', text: 'Not "' + s + '"' }); raw(artist, { t: 'say', text: p.name + ': ' + s }); }
          };
        });
        const head = app.querySelector('.head');
        if (head) { head.querySelector('h2').textContent = 'It was: ' + word; head.querySelector('.dim').textContent = got.size ? got.size + ' got it' : 'Nobody got it'; }
        app.querySelector('.bar').replaceChildren();
        for (const p of all) if (!got.has(p)) rest(p, 'It was ' + word, p === artist && got.size ? '+' + 300 * level.times * got.size : '');
        await wait(5);
      }
    }
  }

  // ---- Light Trails
  const WIDE = 96, HIGH = 54, WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  async function trails() {
    for (let round = 1; round <= 5; round++) {
      // Racing needs two: give anyone whose phone dropped off a moment to come back.
      for (let n = 0; on().length < 2 && n < 20; n++) await wait(0.5);
      if (on().length < 2) return;
      const racers = on();
      const box = make('div', 'arena'), canvas = make('canvas'), word = make('div', 'mid'), c = canvas.getContext('2d');
      canvas.width = WIDE * 10; canvas.height = HIGH * 10;
      box.append(canvas, people(racers, true), word);
      app.replaceChildren(box);
      const taken = new Uint8Array(WIDE * HIGH), order = mix(racers);
      const bikes = order.map((p, i) => {
        // Spread on a ring, each heading across the field.
        const a = i / order.length * Math.PI * 2 + 0.4, x = Math.round(WIDE / 2 + Math.cos(a) * WIDE * 0.36), y = Math.round(HIGH / 2 + Math.sin(a) * HIGH * 0.36);
        const dir = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? (Math.cos(a) > 0 ? 'left' : 'right') : Math.sin(a) > 0 ? 'up' : 'down';
        return { p, x, y, dir, queue: [], alive: true };
      });
      // At the start everyone sees which one is theirs.
      const tags = bikes.map(b => { const d = make('div', 'tag', b.p.name); d.style.left = (b.x + 0.5) / WIDE * 100 + '%'; d.style.top = (b.y + (b.y > HIGH / 2 ? 1 : -4)) / HIGH * 100 + '%'; d.style.color = b.p.color; box.append(d); return d; });
      const dot = (b, bright) => { c.fillStyle = bright ? '#ffffff' : b.p.color; c.fillRect(b.x * 10, b.y * 10, 10, 10); };
      for (const b of bikes) { taken[b.y * WIDE + b.x] = 1; dot(b); }
      for (const p of racers) show(p, { v: 'pad', title: 'Round ' + round + ' of 5' });
      session.heard = (p, m) => {
        const b = bikes.find(x => x.p === p);
        if (!b || m.t !== 'turn' || !Object.hasOwn(WAYS, m.d) || b.queue.length > 2) return;
        b.queue.push(m.d);
      };
      for (const t of ['3', '2', '1', 'Go!']) { word.replaceChildren(make('div', '', t), make('small', '', 'Round ' + round + ' of 5')); sound.tick(); await wait(t === 'Go!' ? 0.4 : 0.8); }
      word.textContent = '';
      tags.forEach(d => d.remove());
      box.classList.add('live');
      const free = (x, y) => x >= 0 && y >= 0 && x < WIDE && y < HIGH && !taken[y * WIDE + x];
      let steps = 0;
      while (bikes.filter(b => b.alive).length > 1) {
        await wait(Math.max(0.045, 0.075 - steps++ * 0.00006));
        const fell = [];
        for (const b of bikes.filter(x => x.alive)) {
          while (b.queue.length) {
            const d = b.queue.shift();
            // Not straight back into its own trail.
            if (!WAYS[d][0] !== !WAYS[b.dir][0]) { b.dir = d; break; }
          }
          dot(b);
          b.nx = b.x + WAYS[b.dir][0];
          b.ny = b.y + WAYS[b.dir][1];
        }
        for (const b of bikes.filter(x => x.alive)) if (!free(b.nx, b.ny) || bikes.some(o => o !== b && o.alive && o.nx === b.nx && o.ny === b.ny)) fell.push(b);
        for (const b of bikes.filter(x => x.alive && !fell.includes(x))) { b.x = b.nx; b.y = b.ny; taken[b.y * WIDE + b.x] = 1; dot(b, true); }
        if (fell.length) {
          sound.crash();
          for (const b of fell) { b.alive = false; c.fillStyle = b.p.color; c.beginPath(); c.arc(b.x * 10 + 5, b.y * 10 + 5, 16, 0, 7); c.fill(); raw(b.p, { t: 'buzz' }); }
          // A point for everyone still going, for each that fell.
          for (const b of bikes.filter(x => x.alive)) b.p.score += 100 * fell.length;
          for (const b of fell) rest(b.p, 'Crashed!', 'Next round soon.');
        }
      }
      session.heard = null;
      box.classList.remove('live');
      const last = bikes.filter(b => b.alive);
      if (last.length === 1) { last[0].p.score += 200; word.textContent = last[0].p.name + ' wins the round!'; sound.good(); } else word.textContent = 'A draw!';
      box.replaceChild(people(racers, true), box.children[1]);
      for (const p of racers) rest(p, last.length === 1 && last[0].p === p ? 'You won the round!' : 'Round over');
      await wait(3.5);
    }
  }

  const GAMES = [
    { id: 'sketch', name: 'Sketch It', about: 'Draw on your phone. The others guess.', how: 'One draws, the rest guess. The sooner, the more points.', min: 2, sign: '✎', color: 'linear-gradient(120deg,#ff5d8f,#ff8a5b)', play: sketch },
    { id: 'bluff', name: 'Bluff', about: 'Make up an answer and fool everyone.', how: 'Invent a fake answer to a strange fact. Then find the true one. You score for every person you fool.', min: 2, sign: '?!', color: 'linear-gradient(120deg,#6a4cff,#b05cff)', play: bluff },
    { id: 'quiz', name: 'Quiz Rush', about: 'Fifteen quick questions. Be fast.', how: 'Pick the right answer on your phone. The faster, the more points.', min: 1, sign: '✓', color: 'linear-gradient(120deg,#0e8f8a,#25b873)', play: quiz },
    { id: 'trails', name: 'Light Trails', about: 'Swipe to steer. Be the last one going.', how: 'Swipe on your phone to turn. Do not hit a wall or a trail.', min: 2, sign: '⌁', color: 'linear-gradient(120deg,#1769e0,#22b8e6)', play: trails },
    ...MORE({ make, mix, fresh, plain, alike, sound, on, show, rest, lock, raw, wait, gather, stage, middle, people, chip, tally, hear: fn => { session.heard = fn; } }),
    { id: 'kids', name: 'Kids Games', about: 'Six simple games with just the TV remote. No phone needed!', min: 0, sign: '🎮', color: 'linear-gradient(120deg,#f46036,#ffd23f)', remote: true },
  ];

  lobby();
  connect();
})();
