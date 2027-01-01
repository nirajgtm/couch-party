// A phone as a controller: shows the screen that the TV asks for, and sends back what is pressed.
(() => {
  'use strict';
  const $ = id => document.getElementById(id), view = $('view');
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const keep = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private window */ } } };
  let name = '', ws = null, tries = 0, opened = false, saying = 0, paper = null, swiped = false, joined = false, editing = false, guard = 0, wasTurn = false;
  const typed = {};   // what was being written, kept for when the phone comes back
  let pid = keep.get('pid');
  if (!pid) { pid = Math.random().toString(36).slice(2) + Date.now().toString(36); keep.set('pid', pid); }
  const send = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
  const say = text => { $('say').textContent = text; clearTimeout(saying); saying = setTimeout(() => { $('say').textContent = ''; }, 2600); };
  // Keep the page inside the part of the screen that the keyboard leaves free, so the question stays in view.
  const seen = window.visualViewport;
  const fit = () => {
    if (seen.scale > 1.01) return;
    document.body.style.top = seen.offsetTop + 'px';
    document.body.style.height = seen.height + 'px';
    document.body.classList.toggle('short', seen.height < 430);
  };
  if (seen) { seen.addEventListener('resize', fit); seen.addEventListener('scroll', fit); fit(); }
  const draw = (cls, ...parts) => { view.className = cls; view.replaceChildren(...parts); view.scrollTop = 0; };
  /** The top of a question: the time left, a short line, and the question. */
  const ask = (m, title) => {
    const bar = make('div', 'bar');
    if (m.left > 0) { const b = make('i'); b.style.width = m.left / m.whole * 100 + '%'; b.style.animationDuration = m.left + 's'; bar.append(b); }
    return [bar, make('p', 'kick', m.step || ''), make('h2', '', title || m.title)];
  };
  const message = (title, text) => draw('mid', make('h1', '', title), make('p', '', text || ''));

  function enter(problem, back) {
    const form = make('form'), n = make('input'), go = make('button', '', 'Join');
    form.style.cssText = 'display:flex;flex-direction:column;gap:12px';
    n.placeholder = 'Your name'; n.maxLength = 12; n.autocomplete = 'off'; n.value = keep.get('name');
    form.append(n, go);
    if (back) { const no = make('button', 'o', 'Cancel'); no.type = 'button'; no.style.textAlign = 'center'; no.onclick = () => { editing = false; back(); }; form.append(no); }
    form.onsubmit = e => {
      e.preventDefault();
      if (!n.value.trim()) { say('Type your name'); return; }
      name = n.value.trim();
      editing = false;
      keep.set('name', name);
      document.activeElement.blur();
      message('Joining…');
      tries = 0;
      connect();
    };
    $('me').textContent = '';
    draw('mid', make('h1', '', 'Couch Party'), make('p', '', problem || 'Your phone is the controller.'), form);
  }

  function connect() {
    if (ws) { ws.onclose = null; ws.close(); }
    opened = false;
    ws = new WebSocket('ws://' + location.host + '/play');
    ws.onopen = () => { opened = true; tries = 0; send({ t: 'join', pid, name }); };
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'view') show(m);
      if (m.t === 'say') say(m.text);
      if (m.t === 'hurry') { const b = view.querySelector('.bar'); if (b) { const i = make('i'); i.style.width = '30%'; i.style.animationDuration = m.left + 's'; b.replaceChildren(i); } say('Everyone is waiting for you!'); if (navigator.vibrate) navigator.vibrate(200); }
      if ((m.t === 'ink' || m.t === 'clear') && paper) paper(m);
      if (m.t === 'buzz' && navigator.vibrate) navigator.vibrate(200);
      if (m.t === 'full') { ws.onclose = null; message('The room is full', 'Eight can play at once.'); }
    };
    ws.onclose = () => {
      if (!opened && ++tries > 3 && !joined) { enter("Couldn't join. Check that the game is open on the TV, and that you're on the same Wi-Fi."); return; }
      // In a game the question stays on the screen meanwhile.
      if (joined) { clearTimeout(saying); $('say').textContent = 'Reconnecting…'; view.style.pointerEvents = 'none'; } else message('Reconnecting…', 'Keep the game open on the TV.');
      setTimeout(connect, 1000);
    };
  }
  setInterval(() => { if (ws && ws.readyState === 1) ws.send('-'); }, 5000);
  // Phones cut pages off while the screen is locked.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && name && ws && ws.readyState > 1) { ws.onclose = null; connect(); } });

  function show(m) {
    if (!joined || $('say').textContent === 'Reconnecting…') $('say').textContent = '';
    joined = true;
    // Somebody else coming in must not wipe a name that is being typed.
    if (editing && m.lobby) { editing = () => show(m); return; }
    editing = false;
    // The second half of a double tap must not answer the next question.
    clearTimeout(guard);
    view.style.pointerEvents = '';
    if ((['pick', 'hand', 'menu', 'scores'].includes(m.v)) && m.mine === undefined) { view.style.pointerEvents = 'none'; guard = setTimeout(() => { view.style.pointerEvents = ''; }, m.end ? 1200 : 350); }
    const turn = m.v === 'hand' && !!m.turn;
    document.body.classList.toggle('turn', turn);
    if (turn && !wasTurn) { document.body.classList.remove('flash'); void document.body.offsetWidth; document.body.classList.add('flash'); }
    wasTurn = turn;
    const me = $('me'), dot = make('i');
    dot.style.background = m.me.color;
    me.replaceChildren(dot, m.me.name, make('span', '', m.me.score ? String(m.me.score) : ''));
    if (m.lobby) { const b = make('button', '', 'Change name'); b.onclick = () => { editing = () => show(m); enter('', () => 0); const go = editing; view.querySelector('.o').onclick = () => { const again = typeof editing === 'function' ? editing : go; editing = false; again(); }; }; me.append(b); }
    if (m.playing) { const b = make('button', 'quit', 'Quit'); b.onclick = leave; me.append(b); } else $('sure').replaceChildren();
    paper = null;
    SCREENS[m.v](m);
  }
  /** Asks before ending the game for everyone. It stays open when the game moves on underneath. */
  function leave() {
    const box = make('div'), yes = make('button', 'stop', 'Quit the game'), no = make('button', '', 'Keep playing'), shut = () => $('sure').replaceChildren();
    yes.onclick = () => { shut(); send({ t: 'quit' }); };
    no.onclick = shut;
    box.append(make('h2', '', 'Quit the game?'), make('p', '', 'It ends for everyone and goes back to the menu.'), yes, no);
    if (document.activeElement) document.activeElement.blur();
    $('sure').replaceChildren(box);
  }
  /** What to do after a game. Anyone may choose. */
  function ending() {
    const box = make('div', 'end'), again = make('button', '', 'Play again'), other = make('button', 'o', 'Pick another game');
    for (const [b, yes] of [[again, true], [other, false]]) b.onclick = () => { again.disabled = other.disabled = true; send({ t: 'next', again: yes }); };
    other.style.textAlign = 'center';
    box.append(again, other);
    return box;
  }
  function card(c, tag, cls) {
    const e = make(tag, 'card' + (c.red ? ' red' : '') + (c.bg ? ' ink' : '') + (c.dark ? ' dark' : '') + (cls ? ' ' + cls : ''), c.top);
    if (c.bg) e.style.background = c.bg;
    if (c.text) e.append(make('b', '', c.text));
    if (c.note) e.append(make('small', '', c.note));
    return e;
  }
  const SCREENS = {
    wait: m => message(m.title, m.text),
    menu: m => draw('ask menu', make('h2', 'kick', 'Pick a game'), ...m.games.map(g => {
      const b = make('button', 'g', g.name);
      b.append(make('small', '', g.ok ? g.about : 'Needs ' + g.min + ' players'));
      b.style.background = g.color;
      b.disabled = !g.ok;
      b.onclick = () => send({ t: 'start', g: g.id });
      return b;
    })),
    scores: m => draw('ask', make('h1', 'kick', m.title), ...m.list.map(p => {
      const r = make('div', 'row' + (p.me ? ' mine' : '')), dot = make('i');
      dot.style.background = p.color;
      r.append(make('b', '', String(m.list.filter(x => x.score > p.score).length + 1)), dot, p.name, make('span', '', String(p.score)));
      return r;
    }), ...(m.end ? [ending()] : [])),
    pick: m => draw('ask picks' + (m.over || m.options.some(x => x.good) ? ' over' : ''), ...ask(m), ...(m.card ? [card(m.card, 'div', 'shown')] : []), ...(m.text ? [make('p', 'hint', m.text)] : []), ...m.options.map((o, i) => {
      const b = make('button', 'o fill' + (o.color === undefined ? '' : ' c' + o.color), o.text + (o.off ? m.offText || ' (yours)' : ''));
      const over = m.options.some(x => x.good), mine = m.mine === i;
      b.disabled = !!o.off || m.mine !== undefined;
      if (mine || o.good) b.classList.add('keep');
      if (over && (mine || o.good)) b.prepend(o.good ? '✓ ' : '✗ ');
      if (o.note) b.append(make('small', '', o.note));
      b.onclick = () => { view.querySelectorAll('button').forEach(x => { x.disabled = true; }); b.classList.add('keep'); send({ t: 'pick', n: m.n, i }); };
      return b;
    })),
    // Cards in the hand, with buttons under them.
    hand: m => {
      const cards = make('div', 'cards' + (m.small ? ' tiny' : '')), box = make('div', 'end'), press = (b, i) => { b.onclick = () => { view.querySelectorAll('button').forEach(x => { x.disabled = true; }); b.classList.add('keep'); send({ t: 'pick', n: m.n, i }); }; };
      m.cards.forEach((c, i) => { const b = card(c, 'button', c.play ? 'play' : ''); b.disabled = !!c.off || !m.turn || m.mine !== undefined; press(b, i); cards.append(b); });
      if (m.turn && m.mine === undefined) (m.actions || []).forEach((a, i) => { const b = make('button', a.quiet ? 'o' : '', a.text); if (a.quiet) b.style.textAlign = 'center'; press(b, 100 + i); box.append(b); });
      if (m.mine >= 100) box.append(make('p', '', m.actions[m.mine - 100].text));
      draw('ask hand' + (m.turn ? ' mine-now' : ''), ...ask(m), ...(m.table ? [card(m.table, 'div', 'shown')] : []), ...(m.text ? [make('p', 'hint', m.text)] : []), cards, ...(m.more || []).flatMap(x => { const c = make('div', 'cards'); c.append(...x.cards.map(y => card(y, 'div', 'play'))); return [make('p', 'kick small', x.title), c]; }), box);
    },
    ticket: m => {
      const has = new Set(m.marks), rows = m.rows.join(), old = view.querySelector('.ticket');
      const ball = make('div', 'ball', m.now ? String(m.now) : '…'), calls = make('div', 'calls', m.called.length ? m.called.join(' · ') : m.now ? '' : 'Tap your numbers when they are called'), prizes = make('div', 'chips');
      prizes.append(...m.prizes.map(p => make('span', p.by ? 'won' : '', p.name + (p.by ? ' · ' + p.by : ' ' + p.n))));
      // The ticket itself stays, so that no tap is lost when the next number comes.
      if (old && old.dataset.rows === rows) {
        for (const b of old.querySelectorAll('.num')) b.classList.toggle('got', has.has(+b.textContent));
        view.querySelector('.ball').replaceWith(ball); view.querySelector('.calls').replaceWith(calls); view.querySelector('.chips').replaceWith(prizes);
        return;
      }
      const t = make('div', 'ticket');
      t.dataset.rows = rows;
      m.rows.flat().forEach(x => { const b = make(x ? 'button' : 'div', x ? 'num' + (has.has(x) ? ' got' : '') : 'gap', x ? String(x) : ''); if (x) b.onclick = () => { b.classList.add('got'); send({ t: 'mark', i: x }); }; t.append(b); });
      draw('ask tambola', ball, calls, t, prizes);
    },
    write: m => {
      const form = make('form'), i = make('input'), b = make('button', '', m.button);
      form.className = 'write';
      i.placeholder = 'Your answer';
      i.maxLength = m.max; i.autocomplete = 'off'; i.setAttribute('autocorrect', 'off'); i.enterKeyHint = 'send';
      form.append(i, b);
      const key = m.title + m.step;
      if (typed.key === key) i.value = typed.text; else { typed.key = key; typed.text = ''; }
      i.oninput = () => { typed.text = i.value; };
      form.onsubmit = e => { e.preventDefault(); if (!i.value.trim()) return; send({ t: 'text', s: i.value }); if (m.again) typed.text = i.value = ''; i.focus(); };
      if (m.see) {
        const c = make('canvas', 'see'), g = c.getContext('2d');
        let last = null;
        c.width = 800; c.height = 600;
        g.lineCap = g.lineJoin = 'round';
        paper = s => {
          if (s.t === 'clear') { g.clearRect(0, 0, 800, 600); return; }
          if (s.new || !last) last = [s.p[0], s.p[1]];
          g.strokeStyle = s.c; g.lineWidth = s.w; g.beginPath(); g.moveTo(...last);
          for (let k = 0; k + 1 < s.p.length; k += 2) { last = [s.p[k], s.p[k + 1]]; g.lineTo(...last); }
          g.stroke();
        };
        draw('ask guess', ...ask(m), c, form);
        return;   // the keyboard waits for a tap, so the drawing is seen first
      }
      draw('ask' + (m.big ? ' bigger' : ''), ...ask(m), ...(m.text ? [make('p', 'hint', m.text)] : []), form);
      i.focus();
    },
    draw: m => {
      const c = make('canvas'), g = c.getContext('2d'), tools = make('div', 'tools'), more = make('div', 'tools');
      let color = '#000000', wide = 8, last = null, batch = [], fresh = true, done = [];   // done: every line so far, for undo
      const stroke = s => { g.strokeStyle = s.c; g.lineWidth = s.w; g.beginPath(); g.moveTo(s.p[0], s.p[1]); for (let k = 0; k + 1 < s.p.length; k += 2) g.lineTo(s.p[k], s.p[k + 1]); g.stroke(); };
      // After a lost connection the TV sends back what was drawn.
      paper = s => { if (s.t !== 'ink') return; if (s.new || !done.length) done.push({ c: s.c, w: s.w, p: [...s.p] }); else done[done.length - 1].p.push(...s.p); stroke(done[done.length - 1]); };
      c.width = 800; c.height = 600;
      g.lineCap = g.lineJoin = 'round';
      const flush = () => { if (!batch.length) return; send({ t: 'ink', p: batch, c: color, w: wide, new: fresh }); fresh = false; batch = []; };
      const timer = setInterval(() => { if (!c.isConnected) clearInterval(timer); else flush(); }, 50);
      const spot = e => { const r = c.getBoundingClientRect(); return [Math.round(Math.max(0, Math.min(800, (e.clientX - r.left) / r.width * 800))), Math.round(Math.max(0, Math.min(600, (e.clientY - r.top) / r.height * 600)))]; };
      const line = to => { g.strokeStyle = color; g.lineWidth = wide; g.beginPath(); g.moveTo(...(last || to)); g.lineTo(...to); g.stroke(); last = to; batch.push(...to); done[done.length - 1].p.push(...to); if (batch.length > 300) flush(); };
      c.onpointerdown = e => { if (last) return; e.preventDefault(); c.setPointerCapture(e.pointerId); flush(); fresh = true; done.push({ c: color, w: wide, p: [] }); const p = spot(e); line(p); line(p); };
      c.onpointermove = e => { if (last && e.isPrimary) for (const x of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) line(spot(x)); };
      c.onpointerup = c.onpointercancel = e => { if (e.isPrimary) { flush(); last = null; } };
      const tool = (box, label, back, on, go) => { const b = make('button', on ? 'on' : '', label); b.style.background = back; b.onclick = () => { for (const x of box.children) x.classList.remove('on'); b.classList.add('on'); flush(); go(); }; box.append(b); return b; };
      for (const k of ['#000000', '#e02b3c', '#ff9500', '#ffd60a', '#2fb344', '#1f6feb', '#8e44ad', '#8b5a2b']) tool(tools, '', k, k === color, () => { color = k; if (wide > 30) wide = 8; });
      tool(more, 'Thin', '#cfc6f5', false, () => { wide = 5; }); tool(more, 'Thick', '#cfc6f5', false, () => { wide = 20; }); tool(more, 'Eraser', '#cfc6f5', false, () => { color = '#ffffff'; wide = 45; });
      const extra = (label, back, go) => { const b = make('button', '', label); b.style.background = back; b.onclick = () => go(b); more.append(b); };
      extra('Undo', '#fff', () => { flush(); if (!done.pop()) return; g.clearRect(0, 0, 800, 600); done.forEach(stroke); send({ t: 'undo' }); });
      extra('Clear', '#ff9db5', b => { if (b.textContent === 'Clear') { b.textContent = 'Sure?'; setTimeout(() => { b.textContent = 'Clear'; }, 2500); return; } b.textContent = 'Clear'; g.clearRect(0, 0, 800, 600); batch = []; done = []; send({ t: 'clear' }); });
      const kit = make('div', 'kit');
      kit.append(tools, more);
      draw('paint', ask(m)[0], make('h2', '', 'Draw: ' + m.title), c, kit);
    },
    // The whole screen takes swipes. One finger can turn again and again without being lifted.
    pad: () => {
      const p = make('div', 'pad', swiped ? '' : 'Swipe to turn');
      let from = null, last = '';
      p.onpointerdown = e => { if (from) return; e.preventDefault(); try { p.setPointerCapture(e.pointerId); } catch (x) { /* gone already */ } from = { id: e.pointerId, x: e.clientX, y: e.clientY }; last = ''; };
      p.onpointermove = e => {
        if (!from || e.pointerId !== from.id) return;
        const x = e.clientX - from.x, y = e.clientY - from.y;
        if (Math.max(Math.abs(x), Math.abs(y)) < 22) return;
        const d = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up';
        from.x = e.clientX; from.y = e.clientY;
        if (d === last) return;
        last = d;
        send({ t: 'turn', d });
        if (navigator.vibrate) navigator.vibrate(12);
        swiped = true;
        p.textContent = '';
      };
      p.onpointerup = p.onpointercancel = e => { if (from && e.pointerId === from.id) from = null; };
      // Keeps the browser from scrolling, or going back from a swipe at the edge.
      p.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
      draw('', p);
    },
  };
  // Someone who has played before is in at once.
  name = keep.get('name');
  if (name) { message('Joining…'); connect(); } else enter();
})();
