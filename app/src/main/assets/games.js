// Ten more games. Each is a function that plays one game to its end; tv.js gives them the tools in [t].
window.MORE = t => {
  'use strict';
  const { make, mix, fresh, plain, alike, sound, on, show, rest, lock, raw, wait, gather, stage, middle, people, tally, hear } = t;
  const any = list => list[Math.floor(Math.random() * list.length)];
  const big = (text, cls) => make('div', 'big' + (cls ? ' ' + cls : ''), text);
  const end = p => p.name + (p.name.endsWith('s') ? "'" : "'s");

  /** Shows each of [who] the screen view(p) and waits for a press. Resolves to a map of player: {v: number of the option or action, left}. */
  async function ask(who, secs, view, marks, quiet, patient) {
    who = who.filter(p => p.conn);
    if (!who.length) { await wait(1); return new Map(); }
    for (const p of who) show(p, Object.assign({ v: 'pick', secs }, view(p)));
    const views = new Map(who.map(p => [p, p.view.n]));
    return gather(who, secs, (p, m) => {
      if (m.t !== 'pick' || m.n !== views.get(p) || !Number.isInteger(m.i)) return undefined;
      const o = m.i >= 100 ? (p.view.actions || [])[m.i - 100] : (p.view.options || p.view.cards || [])[m.i];
      if (!o || o.off) return undefined;
      if (!quiet) lock(p, m.i, 'Locked in');
      return m.i;
    }, marks, patient);
  }
  /** Waits for people to come back when there are fewer than [n]: phones go to sleep. */
  async function enough(n) {
    if (on().length >= n) return true;
    stage('Waiting for somebody to come back', '', 45, middle(big('Unlock your phone to go on')));
    for (const p of on()) rest(p, 'Waiting for the others…', 'Somebody\'s phone is asleep or away.');
    for (let i = 0; i < 90 && on().length < n; i++) await wait(0.5);
    return on().length >= n;
  }
  /** Gives somebody whose turn it is a moment to wake their phone: a good while the first time, then less. */
  let missed = new Map();
  async function back(p) {
    if (p.conn) return true;
    const n = missed.get(p) || 0;
    missed.set(p, n + 1);
    stage(end(p) + ' turn', '', n ? 3 : 12, middle(big('Waiting for ' + p.name), make('div', 'dim', 'Unlock your phone to play')));
    for (let i = 0; i < (n ? 6 : 24) && !p.conn; i++) await wait(0.5);
    return p.conn > 0;
  }
  const LAST = 'The last one: double points!';

  // ---- Playing cards
  const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const pack = () => mix(SUITS.flatMap((s, x) => RANKS.map((r, y) => ({ r: y + 2, s: x, top: r + s, red: x === 1 || x === 2 }))));
  const face = c => make('div', 'pc' + (c ? (c.red ? ' red' : '') + (c.top.length > 2 ? ' long' : '') : ' back'), c ? c.top : '');
  const faces = list => { const b = make('div', 'pcs'); b.append(...list.map(face)); return b; };

  // ---- Bad Answers: the funniest way to fill the gap
  async function bad() {
    const prompts = fresh('blanks', PARTY.blanks, 10), hands = new Map();
    let deck = mix(PARTY.answers);
    const deal = () => { if (!deck.length) deck = mix(PARTY.answers); return deck.pop(); };
    for (let i = 0; i < prompts.length; i++) {
      if (!await enough(2)) return;
      const q = prompts[i].replace('___', '_____'), who = on(), title = 'Round ' + (i + 1) + ' of ' + prompts.length, marks = people(who), times = i === prompts.length - 1 ? 2 : 1, each = 500 * times;
      for (const p of who) { const h = hands.get(p) || []; while (h.length < 6) h.push(deal()); hands.set(p, h); }
      stage(title, times > 1 ? LAST : 'Pick your funniest card', 60, middle(big(q)), marks);
      const got = await ask(who, 60, p => ({ step: times > 1 ? LAST : 'Pick your funniest card', title: q, options: hands.get(p).map(text => ({ text })) }), marks);
      const plays = [...got].map(([p, { v }]) => ({ p, text: hands.get(p).splice(v, 1)[0], by: [] }));
      while (plays.length < 4) plays.push({ text: deal(), by: [] });
      const shown = mix(plays), voters = on(), marks2 = people(voters), opts = make('div', 'opts');
      for (const o of shown) opts.append(make('div', 'opt', o.text));
      stage(title, 'Which is the funniest?', 40, middle(big(q, 'less'), opts), marks2);
      const votes = await ask(voters, 40, p => ({ step: 'Which is the funniest?', title: q, options: shown.map(o => ({ text: o.text, off: o.p === p })) }), marks2);
      for (const [p, { v }] of votes) shown[v].by.push(p);
      const top = Math.max(...shown.map(o => o.by.length));
      const notes = shown.map(o => (o.p ? o.p.name : 'The TV') + (o.by.length ? ' · +' + each * o.by.length : ''));
      shown.forEach((o, n) => { if (o.p) o.p.score += each * o.by.length; opts.children[n].classList.add(top && o.by.length === top ? 'yes' : 'no'); opts.children[n].append(make('small', '', notes[n])); });
      for (const p of voters) { const mine = shown.find(o => o.p === p), won = mine ? each * mine.by.length : 0, taste = top && votes.has(p) && shown[votes.get(p).v].by.length === top ? 100 * times : 0; p.score += taste; show(p, { v: 'pick', step: [won ? 'They liked yours! +' + won : '', taste ? 'You picked the favourite! +' + taste : ''].filter(Boolean).join(' ') || 'And the winner is…', title: q, mine: votes.has(p) ? votes.get(p).v : -1, options: shown.map((o, n) => ({ text: o.text, good: !!top && o.by.length === top, note: notes[n] })) }); }
      if (top) sound.good();
      tally();
      await wait(6);
    }
  }

  // ---- Pressure Cooker: draw without blowing up
  const THINGS = {
    boom: { top: '💥', text: 'Boom', about: '' },
    valve: { top: '💨', text: 'Whistle', about: 'Saves you from a Boom', bg: '#1f9d63' },
    skip: { top: '🙅', text: 'Not me', about: 'End your turn, no draw', bg: '#2f7bf0' },
    twice: { top: '👉', text: 'You do it', about: 'Next player draws twice', bg: '#8e44ad' },
    peek: { top: '👀', text: 'Peek', about: 'See the next 3 cards', bg: '#0e8f8a' },
    stir: { top: '🥄', text: 'Stir', about: 'Shuffle the pot', bg: '#d98a00' },
    steal: { top: '🫳', text: 'Steal', about: 'Take a card from someone', bg: '#e8476a' },
    sweet: { top: '🍬', text: 'Ladoo', about: '+100 points', bg: '#c2568f' },
  };
  async function cooker() {
    const all = on(), n = all.length, hands = new Map(), many = (k, c) => Array(c).fill(k);
    let pot = mix([...many('skip', 3 + n), ...many('twice', 2 + n), ...many('peek', 3 + n), ...many('stir', 3), ...many('steal', 2 + n), ...many('sweet', 4 + n)]);
    for (const p of all) hands.set(p, ['valve', ...pot.splice(0, 4).map(k => k === 'sweet' ? 'skip' : k)]);
    pot = mix([...pot, ...many('boom', n - 1), ...many('valve', n > 5 ? 2 : 1)]);
    missed = new Map();
    const bets = new Map();
    let idle = 0;
    let alive = mix(all), at = 0, turns = 1, news = 'Draw a card at the end of your turn. Do not find the Boom!';
    const cardsOf = p => hands.get(p).map(k => ({ top: THINGS[k].top, text: THINGS[k].text, note: THINGS[k].about, bg: THINGS[k].bg, off: k === 'valve' }));
    const look = () => {
      const now = alive[at], row = make('div', 'people');
      for (const p of all) { const c = t.chip(p); c.append(make('em', '', alive.includes(p) ? hands.get(p).length + (all.length > 4 ? '' : hands.get(p).length === 1 ? ' card' : ' cards') : '💥')); if (p === now) c.classList.add('now'); if (!alive.includes(p)) c.classList.add('off'); row.append(c); }
      const risk = Math.round(100 * pot.filter(k => k === 'boom').length / Math.max(1, pot.length));
      const pan = make('div', 'pan', '🍲');
      pan.style.animationDuration = Math.max(0.12, 1.2 - risk / 60) + 's';
      stage(end(now) + ' turn' + (turns > 1 ? ' · draw ' + turns + ' times' : ''), '', 30, middle(pan, big(news, 'less'), make('div', 'dim', pot.length + ' cards in the pot · ' + risk + '% chance of a Boom')), row);
      for (const p of all) if (p !== now && p.conn) { if (alive.includes(p)) show(p, { v: 'hand', step: now.name + ' is playing', title: news, cards: cardsOf(p).map(c => Object.assign(c, { off: true })) }); else rest(p, '💥 You are out', news + ' · ' + risk + '% chance of a Boom now' + (bets.has(p) ? ' · You say ' + bets.get(p).name + ' will survive' : '')); }
    };
    while (alive.length > 1) {
      if (!await enough(2)) break;
      const p = alive[at];
      if (!await back(p)) {
        if (++idle > alive.length * 2) break;
        news = p.name + ' is away and misses a turn';
        at = (at + 1) % alive.length; turns = 1;
        continue;
      }
      idle = 0;
      look();
      raw(p, { t: 'buzz' });
      let secret = '', go = false;
      while (!go) {
        const h = hands.get(p), got = await ask([p], 30, () => ({ v: 'hand', turn: true, step: secret || (turns > 1 ? 'Your turn · draw ' + turns + ' times' : 'Your turn'), title: 'Play cards, or draw', cards: cardsOf(p), actions: [{ text: 'Draw a card' }] }), null, true);
        const v = got.has(p) ? got.get(p).v : 100, late = !got.has(p);
        secret = '';
        if (late) raw(p, { t: 'say', text: 'Time ran out, so you drew a card' });
        if (v < 100) {
          const k = h.splice(v, 1)[0];
          news = p.name + ' played ' + THINGS[k].top + ' ' + THINGS[k].text;
          sound.tick();
          if (k === 'peek') secret = 'Next: ' + pot.slice(-3).reverse().map(x => THINGS[x].top + ' ' + THINGS[x].text).join(', ');
          if (k === 'stir') pot = mix(pot);
          if (k === 'steal') {
            const from = alive.filter(x => x !== p && hands.get(x).length);
            if (from.length) {
              const who = from.length > 1 ? await ask([p], 15, () => ({ title: 'Steal from whom?', options: from.map(x => ({ text: x.name, note: hands.get(x).length + ' cards' })) }), null, true) : null;
              const x = from[who && who.has(p) ? who.get(p).v : Math.floor(Math.random() * from.length)], theirs = hands.get(x), card = theirs.splice(Math.floor(Math.random() * theirs.length), 1)[0];
              h.push(card);
              news = p.name + ' stole a card from ' + x.name;
              secret = 'You got ' + THINGS[card].top + ' ' + THINGS[card].text;
              raw(x, { t: 'say', text: p.name + ' stole your ' + THINGS[card].text + '!' });
            }
          }
          if (k === 'skip') { turns--; go = true; }
          if (k === 'twice') { turns = 0; go = 'twice'; }
          look();
          continue;
        }
        go = true;
        turns--;
        const k = pot.pop();
        if (k === 'boom') {
          const save = h.indexOf('valve');
          if (save >= 0) {
            h.splice(save, 1);
            pot.splice(Math.floor(Math.random() * (pot.length + 1)), 0, 'boom');
            rest(p, '💨 Your Whistle saved you!', 'The Boom is back in the pot. You have no Whistle' + (h.includes('valve') ? '… except one more!' : ' now.'));
            news = '💨 ' + p.name + ' nearly blew up! The Boom is back in the pot.';
            raw(p, { t: 'buzz' });
            sound.crash();
          } else {
            news = '💥 ' + p.name + ' blew up!';
            rest(p, '💥 You blew up!', 'You are out.');
            sound.crash();
            raw(p, { t: 'buzz' });
            alive = alive.filter(x => x !== p);
            for (const x of alive) x.score += 300;
            at--;
            turns = 0;
          }
        } else if (k === 'sweet') { p.score += 100; news = p.name + ' drew a 🍬 Ladoo: +100'; rest(p, '🍬 Ladoo! +100', 'A sweet one. You are safe.'); } else { h.push(k); news = p.name + ' drew a card. Safe!'; rest(p, 'Safe!', 'You drew ' + THINGS[k].top + ' ' + THINGS[k].text + ': ' + THINGS[k].about); }
        const pan = make('div', 'pan', k === 'boom' ? '💥' : k === 'sweet' ? '🍬' : '😮‍💨');
        stage(p.name, '', 0, middle(pan, big(news)), people(all));
        for (const x of all) if (x !== p) rest(x, news, alive.includes(x) ? '' : 'You are out');
        await wait(k === 'boom' ? 3 : 1.6);
        // Somebody who is out still has something to hope for.
        if (k === 'boom' && !alive.includes(p) && alive.length > 1 && p.conn) {
          const who = await ask([p], 8, () => ({ step: 'Guess right for +400', title: 'Who will survive?', options: alive.map(x => ({ text: x.name })) }), null, true);
          if (who.has(p)) bets.set(p, alive[who.get(p).v]);
        }
      }
      if (turns <= 0) { at = (at + 1 + alive.length) % alive.length; turns = go === 'twice' ? 2 : 1; }
    }
    if (alive.length === 1) { for (const [p, x] of bets) if (x === alive[0]) p.score += 400; alive[0].score += 1000; sound.good(); stage(alive[0].name + ' survived!', '', 0, middle(make('div', 'pan', '🍲'), big('+1000')), people(all)); for (const p of on()) rest(p, p === alive[0] ? 'You survived! +1000' : alive[0].name + ' survived', bets.get(p) === alive[0] ? 'You guessed it! +400' : ''); await wait(3); }
  }

  // ---- Teen Patti: three cards, play chips
  /** A hand as a list to compare: trail, pure sequence, sequence, colour, pair, high card. */
  function rank(h) {
    const r = h.map(c => c.r).sort((a, b) => b - a), same = h.every(c => c.s === h[0].s), low = r[0] === 14 && r[1] === 3 && r[2] === 2, run = low || (r[0] - r[1] === 1 && r[1] - r[2] === 1);
    // A-K-Q is the highest run, and A-2-3 comes next.
    const top = low ? 13.5 : r[0];
    if (r[0] === r[2]) return [6, r[0]];
    if (run) return [same ? 5 : 4, top];
    if (same) return [3, ...r];
    if (r[0] === r[1] || r[1] === r[2]) return [2, r[1], r[0] === r[1] ? r[2] : r[0]];
    return [1, ...r];
  }
  const beats = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); return 0; };
  const HAND = ['', 'High card', 'Pair', 'Colour', 'Sequence', 'Pure sequence', 'Trail'];
  async function patti() {
    const deals = 8;
    let over = 0;
    const known = new Set();
    for (let i = 0; i < deals; i++) {
      if (!await enough(2)) return;
      const who = on(), deck = pack(), title = 'Deal ' + (i + 1) + ' of ' + deals, k = i === deals - 1 ? 2 : 1, hands = new Map(), paid = new Map();
      let pot = over;
      over = 0;
      const pay = (p, n) => { n = Math.min(n, p.score); p.score -= n; pot += n; paid.set(p, (paid.get(p) || 0) + n); };
      for (const p of who) { if (!known.has(p)) { known.add(p); p.score = 1000; } if (p.score < 300 * k) p.score += 500 * k; hands.set(p, deck.splice(0, 3).sort((a, b) => b.r - a.r)); pay(p, 50 * k); }
      const marks = { children: [] }, pots = n => make('div', 'big pot', 'Pot ' + n);
      const table = open => { const b = make('div', 'table' + (who.length > 5 ? ' full' : '')); marks.children = []; for (const p of who) { const s = make('div', 'seat' + (open && !open.includes(p) ? ' out' : '')), name = t.chip(p); name.player = p; marks.children.push(name); s.append(faces(open && open.show && open.includes(p) ? hands.get(p) : [null, null, null]), name, make('div', 'dim small', open && !open.includes(p) ? 'Folded' : open && open.show ? HAND[rank(hands.get(p))[0]] : 'In for ' + paid.get(p))); b.append(s); } return b; };
      stage(title, k > 1 ? 'The last deal: double stakes!' : 'Play, raise or fold on your phone', 30, middle(pots(pot), table()));
      const first = await ask(who, 30, p => ({ v: 'hand', turn: true, step: 'Pot ' + pot + ' · ' + HAND[rank(hands.get(p))[0]], title: 'Your cards', cards: hands.get(p).map(c => ({ top: c.top, red: c.red, off: true, play: true })), text: 'No answer means fold.', actions: [{ text: 'Play ' + 100 * k }, { text: 'Raise to ' + 300 * k }, { text: 'Fold', quiet: true }] }), marks);
      const bet = new Map(), slow = new Set(who.filter(p => !first.has(p)));
      for (const p of who) { const v = first.has(p) ? first.get(p).v - 100 : 2; if (v < 2) { bet.set(p, (v ? 300 : 100) * k); pay(p, (v ? 300 : 100) * k); } }
      let left = who.filter(p => bet.has(p));
      const high = Math.max(0, ...bet.values()), behind = left.filter(p => bet.get(p) < high && p.score > 0);
      tally();
      if (left.length > 1 && behind.length) {
        const brave = left.filter(p => bet.get(p) === high).map(p => p.name).join(' and ');
        stage(title, 'Match it or fold', 20, middle(pots(pot), table(left), big(brave + ' raised to ' + 300 * k + '!', 'less')));
        for (const p of who) if (!behind.includes(p)) rest(p, left.includes(p) ? 'You raised' : 'You folded', 'Waiting for the others…');
        const second = await ask(behind, 20, p => ({ v: 'hand', turn: true, step: brave + ' raised to ' + 300 * k + '!', text: 'No answer means fold.', title: 'Your cards', cards: hands.get(p).map(c => ({ top: c.top, red: c.red, off: true, play: true })), actions: [{ text: 'Match: ' + 200 * k + ' more' }, { text: 'Fold', quiet: true }] }), marks);
        for (const p of behind) if (second.has(p) && second.get(p).v === 100) pay(p, 200 * k); else if (!second.has(p)) { slow.add(p); left = left.filter(x => x !== p); } else left = left.filter(x => x !== p);
      }
      let text, win = [];
      if (!left.length && k > 1) { for (const p of who) p.score += Math.floor(pot / who.length); text = 'Everyone folded. The pot is shared.'; } else if (!left.length) { over = pot; text = 'Everyone folded. The pot of ' + pot + ' stays.'; } else {
        const best = left.map(p => rank(hands.get(p))).reduce((a, b) => beats(a, b) >= 0 ? a : b);
        win = left.filter(p => !beats(rank(hands.get(p)), best));
        for (const p of win) p.score += Math.floor(pot / win.length);
        text = win.map(p => p.name).join(' and ') + (win.length > 1 ? ' share ' : ' wins ') + pot + (left.length > 1 ? ' with a ' + HAND[best[0]].toLowerCase() : '. Everyone else folded');
      }
      left.show = left.length > 1;
      if (win.length) sound.good(); else sound.crash();
      stage(title, '', 0, middle(table(left), big(text, 'less')));
      const plainCards = p => hands.get(p).map(c => ({ top: c.top, red: c.red, off: true, play: true }));
      for (const p of who) show(p, { v: 'hand', step: win.includes(p) ? 'You won ' + Math.floor(pot / win.length) + '! 🎉' : left.includes(p) ? 'Not this time' : slow.has(p) ? 'Time ran out, so you folded' : 'You folded', title: text, cards: plainCards(p), more: left.show ? win.filter(x => x !== p).map(x => ({ title: x.name + ' · ' + HAND[rank(hands.get(x))[0]], cards: plainCards(x) })) : [] });
      await wait(6);
    }
  }

  // ---- Colour Clash: match the colour or the number
  const INK = { r: ['#e8476a', 'Red'], y: ['#f5c400', 'Yellow', '#1c1150'], g: ['#1f9d63', 'Green'], b: ['#2f7bf0', 'Blue'] };
  async function clash() {
    const order = mix(on()), card = (c, k) => ({ c, k }), names = { skip: '⊘', back: '⇄', two: '+2', wild: '★', four: '★+4' };
    const fullDeck = () => mix([...Object.keys(INK).flatMap(c => ['0', ...'123456789123456789', 'skip', 'skip', 'back', 'back', 'two', 'two'].map(k => card(c, k))), ...Array(4).fill(0).map(() => card('', 'wild')), ...Array(4).fill(0).map(() => card('', 'four'))]);
    let deck = fullDeck(), used = [];
    const take = n => { const l = []; while (l.length < n) { if (!deck.length) { deck = used.length ? mix(used) : fullDeck(); used = []; } l.push(deck.pop()); } return l; };
    const hands = new Map(order.map(p => [p, take(7)]));
    missed = new Map();
    let top = null, colour = '', at = 0, dir = 1, news = 'Match the colour or the number', winner = null;
    while (!top || !/^\d$/.test(top.k)) { if (top) used.push(top); top = take(1)[0]; }
    colour = top.c;
    const fits = c => !c.c || c.c === colour || (top.c && c.k === top.k) || (!top.c && c.k === top.k);
    // The colour is written on the card too: not everyone can tell red from green.
    const WORD = { skip: ' skip', back: ' turn', two: ' take 2' };
    const view = (c, off) => ({ top: names[c.k] || c.k, text: c.c ? INK[c.c][1] + (WORD[c.k] || '') : 'Any colour', bg: c.c ? INK[c.c][0] : '#111', dark: c.c === 'y', off });
    const sorted = p => hands.get(p).sort((a, b) => (a.c + a.k).localeCompare(b.c + b.k));
    const look = now => {
      const row = make('div', 'people'), c = make('div', 'cc', names[top.k] || top.k);
      c.style.background = INK[colour][0];
      c.style.color = INK[colour][2] || '#fff';
      for (const p of order) { const x = t.chip(p); x.append(make('em', '', String(hands.get(p).length))); if (p === now) x.classList.add('now'); row.append(x); }
      stage(end(now) + ' turn', INK[colour][1] + (top.c ? '' : ' was chosen') + ' · play goes ' + (dir > 0 ? '→' : '←'), 30, middle(c, big(news, 'less')), row);
      for (const p of order) if (p !== now && p.conn) show(p, { v: 'hand', small: true, step: now.name + ' is playing', title: news, table: view(Object.assign({}, top, { c: colour })), cards: sorted(p).map(x => view(x, true)) });
    };
    for (let turn = 0; !winner; turn++) {
      if (!await enough(2)) break;
      // People who come in late get cards too.
      for (const p of on()) if (!hands.has(p)) { hands.set(p, take(7)); order.push(p); }
      const limit = Math.max(50, 9 * order.length);
      if (turn >= limit) break;
      if (turn === limit - order.length) { stage('Last lap!', '', 0, middle(big('Last lap!'), make('div', 'dim', 'One more turn each. Then the fewest cards win.'))); for (const p of on()) rest(p, 'Last lap!', 'One more turn each. Then the fewest cards win.'); sound.good(); await wait(3); }
      const p = order[at], h = sorted(p);
      let step = 1;
      if (!await back(p)) news = p.name + ' is away and misses a turn'; else {
        look(p);
        raw(p, { t: 'buzz' });
        const seen = { v: 'hand', turn: true, small: true, table: view(Object.assign({}, top, { c: colour })) };
        let got = await ask([p], 30, () => Object.assign({}, seen, { step: 'Your turn', title: news, cards: h.map(c => view(c, !fits(c))), actions: [{ text: 'Draw a card' }] }), null, true), v = got.has(p) ? got.get(p).v : -1;
        if (v < 0 || v >= 100) {
          const c = take(1)[0];
          h.push(c);
          news = p.name + ' drew a card';
          if (v < 0) raw(p, { t: 'say', text: 'Time ran out, so you drew a card' });
          if (v >= 100 && fits(c)) { got = await ask([p], 15, () => Object.assign({}, seen, { step: 'You drew one that fits!', title: 'Play it?', cards: [view(c)], actions: [{ text: 'Keep it', quiet: true }] }), null, true); v = got.has(p) && got.get(p).v === 0 ? h.length - 1 : -1; } else v = -1;
        }
        if (v >= 0) {
          const c = h.splice(v, 1)[0], next = order[(at + dir + order.length) % order.length];
          used.push(top);
          top = c;
          colour = c.c || colour;
          news = p.name + ' played ' + (c.c ? INK[c.c][1] + ' ' : '') + (names[c.k] || c.k);
          sound.tick();
          if (!h.length) { winner = p; break; }
          if (!c.c) {
            const keys = Object.keys(INK), pick = await ask([p], 12, () => ({ title: 'Which colour?', options: keys.map((k, i) => ({ text: INK[k][1], color: [0, 4, 3, 1][i] })) }), null, true);
            colour = pick.has(p) ? keys[pick.get(p).v] : ((h.find(x => x.c) || {}).c || 'r');
            news = p.name + ' chose ' + INK[colour][1];
          }
          if (c.k === 'back') { dir = -dir; if (order.length === 2) step = 2; news += '. Turned around!'; }
          if (c.k === 'skip') { step = 2; news += '. ' + next.name + ' misses a turn'; }
          if (c.k === 'two' || c.k === 'four') { const n = c.k === 'two' ? 2 : 4; hands.get(next).push(...take(n)); step = 2; news += '. ' + next.name + ' takes ' + n + '!'; raw(next, { t: 'buzz' }); sound.crash(); }
          if (h.length === 1) news += ' · ' + p.name + ' has one card left!';
        }
        await wait(0.4);
      }
      at = (at + dir * step + order.length * 2) % order.length;
    }
    const few = Math.min(...order.map(p => hands.get(p).length)), winners = winner ? [winner] : order.filter(p => hands.get(p).length === few), names2 = winners.map(p => p.name).join(' and ');
    let add = 500;
    for (const p of order) if (!winners.includes(p)) { add += 50 * hands.get(p).length; p.score += Math.max(0, 300 - 30 * hands.get(p).length); }
    add = Math.floor(add / winners.length);
    for (const p of winners) p.score += add;
    sound.good();
    stage(winner ? winner.name + ' is out of cards!' : 'Fewest cards: ' + names2, '', 0, middle(big('+' + add)), people(order));
    for (const p of on()) rest(p, winners.includes(p) ? 'You win! +' + add : names2 + (winners.length > 1 ? ' win' : ' wins'), '');
    await wait(4);
  }

  // ---- Higher or Lower
  async function higher() {
    const deck = pack(), streak = new Map(), many = 15;
    let card = deck.pop();
    for (let i = 1; i <= many; i++) {
      if (!await enough(1)) return;
      const who = on(), marks = people(who), title = 'Card ' + i + ' of ' + many;
      stage(title, 'Is the next one higher or lower?', 12, middle(faces([card, null])), marks);
      const got = await ask(who, 12, p => ({ step: title + ((streak.get(p) || 0) > 1 ? ' · 🔥 ' + streak.get(p) + ' in a row' : ''), title: 'The next card is…', card: { top: card.top, red: card.red }, options: [{ text: '▲ Higher', color: 3 }, { text: '▼ Lower', color: 0 }, { text: '= The same number', color: 1, note: 'Rare: 1500 points' }] }), marks);
      const next = deck.pop(), right = next.r > card.r ? 0 : next.r < card.r ? 1 : 2, yes = who.filter(p => got.has(p) && got.get(p).v === right);
      for (const p of who) {
        const ok = yes.includes(p), n = ok ? (streak.get(p) || 0) + 1 : 0, add = ok ? (right === 2 ? 1500 : 100 * Math.min(n, 5) + Math.round(got.get(p).left * 10) * 10) : 0;
        streak.set(p, n);
        p.score += add;
        show(p, { v: 'pick', step: ok ? 'Yes! +' + add : got.has(p) ? 'No…' : 'Too slow', title: 'It was ' + next.top, card: { top: next.top, red: next.red }, mine: got.has(p) ? got.get(p).v : -1, options: ['▲ Higher', '▼ Lower', '= The same number'].map((text, n2) => ({ text, color: [3, 0, 1][n2], good: n2 === right })) });
      }
      if (yes.length) sound.good(); else sound.crash();
      stage(title, '', 0, middle(faces([card, next]), big(['Higher!', 'Lower!', 'The same!'][right] + ' ' + (yes.map(p => p.name).join(', ') || 'Nobody') + ' got it', 'less')), people(who));
      await wait(3);
      card = next;
    }
  }

  // ---- Bank It: take the pot, or trust the dice
  async function bank() {
    const rounds = 8, DICE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    for (let r = 1; r <= rounds; r++) {
      if (!await enough(1)) return;
      const who = on(), title = 'Round ' + r + ' of ' + rounds, took = new Map(), times = r === rounds ? 2 : 1;
      let pot = 0, inn = who, last = 'The pot grows with each roll. A 7 takes it all!';
      const row = () => { const b = make('div', 'people'); for (const p of who) { const c = t.chip(p); c.append(make('em', '', took.has(p) ? '+' + took.get(p) : inn.includes(p) ? 'in' : '0')); if (took.has(p)) c.classList.add('done'); b.append(c); } return b; };
      for (let roll = 1; inn.length; roll++) {
        const a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6), dice = make('div', 'dice' + (a === b ? ' gold' : ''), DICE[a - 1] + DICE[b - 1]);
        sound.tick();
        if (a + b === 7 && roll > 2) {
          sound.crash();
          stage(title, '', 0, middle(dice, big('Seven! ' + pot + ' points are gone.')), row());
          for (const p of inn) { raw(p, { t: 'buzz' }); rest(p, 'Seven! 💥', 'You lost ' + pot); }
          inn = [];
          await wait(4);
          break;
        }
        // The first two rolls are safe, and a seven in them is a present.
        if (a + b === 7) { pot += 70; last = 'A safe seven: +70'; } else if (a === b && roll > 2) { pot = Math.round(pot * 0.15) * 10; last = 'Doubles! The pot grows by half'; } else { pot += 10 * (a + b); last = '+' + 10 * (a + b); }
        const safe = roll < 2, marks = row();
        stage(title, (times > 1 ? LAST + ' ' : '') + (safe ? 'The first two rolls are safe' : 'Bank it, or stay in?'), safe ? 0 : 7, middle(dice, big(String(pot), 'pot'), make('div', 'dim', last)), marks);
        if (safe) { for (const p of who) rest(p, DICE[a - 1] + DICE[b - 1] + ' · ' + pot, 'The next roll is safe too.'); await wait(2); continue; }
        for (const p of who) if (!inn.includes(p)) rest(p, took.has(p) ? 'You banked ' + took.get(p) : 'Out', 'The pot is now ' + pot);
        const got = await ask(inn, 7, () => ({ step: last + (times > 1 ? ' · double points!' : ''), title: DICE[a - 1] + DICE[b - 1] + '  Pot: ' + pot, text: 'Still in: ' + inn.map(x => x.name).join(', ') + (took.size ? '. Banked: ' + [...took].map(([x, n]) => x.name + ' ' + n).join(', ') : ''), options: [{ text: 'Bank ' + pot * times, color: 3 }, { text: 'Stay in', color: 0, note: roll < 2 ? '' : '1 in 6 rolls is a seven' }] }), marks);
        for (const [p, { v }] of got) if (!v) { took.set(p, pot * times); p.score += pot * times; sound.done(); }
        inn = inn.filter(p => !took.has(p) && p.conn);
        if (!inn.length) { stage(title, '', 0, middle(big('Everyone is out'), make('div', 'dim', 'The pot was ' + pot)), row()); for (const p of who) rest(p, took.has(p) ? 'You banked ' + took.get(p) : 'Nothing this time', ''); await wait(3); }
      }
    }
  }

  // ---- Tambola
  function ticket() {
    // Five numbers in each row, and one to three in each column, smallest at the top.
    for (;;) {
      const rows = [0, 1, 2].map(() => new Set(mix([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, 5)));
      if (![0, 1, 2, 3, 4, 5, 6, 7, 8].every(c => rows.some(r => r.has(c)))) continue;
      const out = rows.map(() => Array(9).fill(0));
      for (let c = 0; c < 9; c++) {
        const from = c ? c * 10 : 1, to = c === 8 ? 90 : c * 10 + 9, where = [0, 1, 2].filter(r => rows[r].has(c)), nums = mix(Array.from({ length: to - from + 1 }, (_, i) => from + i)).slice(0, where.length).sort((a, b) => a - b);
        where.forEach((r, i) => { out[r][c] = nums[i]; });
      }
      return out;
    }
  }
  async function tambola() {
    const who = on(), bag = mix(Array.from({ length: 90 }, (_, i) => i + 1)), called = [], tickets = new Map(), marks = new Map();
    const PRIZES = [['Early five', 500], ['Top line', 700], ['Middle line', 700], ['Bottom line', 700], ['Four corners', 500], ['Full house', 2000], ['Second house', 1000]], won = PRIZES.map(() => null);
    for (const p of who) { tickets.set(p, ticket()); marks.set(p, new Set()); }
    const screen = p => show(p, { v: 'ticket', now: called[called.length - 1] || 0, called: called.slice(0, -1).reverse(), prizes: PRIZES.map(([name, n], i) => ({ name, n, by: won[i] ? won[i].name : '' })), rows: tickets.get(p), marks: [...marks.get(p)] });
    const board = make('div', 'ninety'), ball = make('div', 'ball', '…'), list = make('div', 'prizes');
    for (let i = 1; i <= 90; i++) board.append(make('span', '', String(i)));
    const prizes = () => list.replaceChildren(...PRIZES.map(([name, n], i) => { const d = make('div', won[i] ? 'hit' : '', name + ' · ' + n); d.append(make('small', '', won[i] ? won[i].name : '')); return d; }));
    prizes();
    const box = make('div', 'draw'), side = make('div', 'ballside');
    side.append(ball, list);
    box.append(board, side);
    stage('Tambola', 'Tap your numbers on your phone', 0, box);
    who.forEach(screen);
    const check = p => {
      const m = marks.get(p), rows = tickets.get(p).map(r => r.filter(Boolean)), done = [m.size >= 5, ...rows.map(r => r.every(x => m.has(x))), [rows[0][0], rows[0][4], rows[2][0], rows[2][4]].every(x => m.has(x)), m.size === 15, m.size === 15 && won[5] !== null && won[5] !== p];
      done.forEach((ok, i) => { if (ok && !won[i]) { won[i] = p; p.score += PRIZES[i][1]; sound.good(); raw(p, { t: 'buzz' }); for (const x of who) raw(x, { t: 'say', text: (x === p ? 'You won ' : p.name + ' won ') + PRIZES[i][0] + '!' }); prizes(); tally(); } });
    };
    const listen = () => hear((p, m) => {
      if (m.t === 'mark' && tickets.has(p) && !called.includes(m.i)) raw(p, { t: 'say', text: m.i + ' has not been called yet' });
      if (m.t !== 'mark' || !tickets.has(p) || !called.includes(m.i) || !tickets.get(p).flat().includes(m.i) || marks.get(p).has(m.i)) { if (m.t === 'mark' && tickets.has(p)) screen(p); return; }
      marks.get(p).add(m.i);
      check(p);
      screen(p);
    });
    await wait(4);
    for (let extra = 0; bag.length && !won[6] && extra < 9; ) {
      if (won[5]) { extra++; if (who.length < 2) break; }
      // People who come in late get a ticket too, and can tap what was called before.
      for (const p of on()) if (!tickets.has(p)) { tickets.set(p, ticket()); marks.set(p, new Set()); who.push(p); }
      const n = bag.pop();
      called.push(n);
      ball.textContent = String(n);
      ball.classList.remove('in'); void ball.offsetWidth; ball.classList.add('in');
      board.children[n - 1].className = 'hit';
      sound.tick();
      who.forEach(screen);
      listen();
      await wait(3.5);
    }
    // Time to tap what was missed.
    if (!won[5]) await wait(8);
    hear(null);
    await wait(2);
  }

  // ---- Emoji Films
  async function emoji() {
    const list = fresh('emoji', PARTY.emoji, 12);
    for (let i = 0; i < list.length; i++) {
      if (!await enough(1)) return;
      const [q, ...names] = list[i], who = on(), marks = people(who), title = 'Film or series ' + (i + 1) + ' of ' + list.length, times = i === list.length - 1 ? 2 : 1;
      stage(title, times > 1 ? LAST : 'Type its name on your phone', 40, middle(big(q, 'huge')), marks);
      for (const p of who) show(p, { v: 'write', secs: 40, big: true, step: title + (times > 1 ? ' · double points!' : ''), title: q, text: 'Which film or series is this?', max: 40, button: 'Guess', again: true });
      let first = true;
      const got = await gather(who, 40, (p, m) => {
        if (m.t !== 'text' || typeof m.s !== 'string') return undefined;
        const s = plain(m.s.slice(0, 40));
        if (!s) return undefined;
        const first3 = n => { const w = n.split(/\s+/); return w.length > 2 ? plain(w.map(x => x[0]).join('')) : ''; };
        if (names.some(n => alike(m.s.slice(0, 40), n) || first3(n) === s)) { const extra = first ? 200 : 0; first = false; rest(p, 'Yes! ' + names[0], extra ? 'And you were first' : ''); return extra; }
        raw(p, { t: 'say', text: 'Not "' + m.s.trim().slice(0, 40) + '"' });
        return undefined;
      }, marks);
      for (const p of who) { const g = got.get(p), add = g ? (300 + Math.round(g.left * 50) * 10 + g.v) * times : 0; p.score += add; rest(p, add ? 'Right! +' + add : 'It was ' + names[0], add ? names[0] : q); }
      if (got.size) sound.good(); else sound.crash();
      stage(title, '', 0, middle(big(q, 'huge'), big(names[0])), marks);
      await wait(4);
    }
  }

  // ---- Same Brain
  async function same() {
    const list = fresh('same', PARTY.same, 12);
    for (let i = 0; i < list.length; i++) {
      if (!await enough(2)) return;
      const [q, ...a] = list[i], who = on(), marks = people(who), opts = make('div', 'opts'), title = 'Question ' + (i + 1) + ' of ' + list.length, times = i === list.length - 1 ? 2 : 1;
      a.forEach((text, n) => opts.append(make('div', 'opt c' + n, text)));
      stage(title, times > 1 ? LAST : 'Pick what the others will pick', 25, middle(big(q), opts), marks);
      const got = await ask(who, 25, () => ({ step: times > 1 ? LAST : 'Pick what the others will pick', title: q, options: a.map((text, color) => ({ text, color })) }), marks);
      const by = a.map((_, n) => who.filter(p => got.has(p) && got.get(p).v === n)), top = Math.max(...by.map(l => l.length));
      by.forEach((l, n) => { opts.children[n].classList.add(l.length > 1 ? 'yes' : 'no'); if (l.length) opts.children[n].append(make('small', '', l.map(p => p.name).join(', '))); });
      for (const p of who) { const v = got.has(p) ? got.get(p).v : -1, add = v >= 0 ? 300 * times * (by[v].length - 1) : 0; p.score += add; show(p, { v: 'pick', step: add ? 'Same brain! +' + add : v < 0 ? 'Too slow' : 'Only you…', title: q, mine: v, over: true, options: a.map((text, n) => ({ text, color: n, good: top > 1 && by[n].length > 1, note: by[n].map(x => x.name).join(', ') })) }); }
      if (top > 1) sound.good(); else sound.crash();
      tally();
      await wait(5);
    }
  }

  // ---- Odd One Out: one has another word, and nobody knows who
  async function odd() {
    const list = fresh('odd', PARTY.odd, 5), had = new Map();
    for (let i = 0; i < list.length; i++) {
      if (!await enough(3)) return;
      const pair = mix(list[i]), who = on(), few = who.filter(p => (had.get(p) || 0) < 2), liar = any(few.length ? few : who), title = 'Round ' + (i + 1) + ' of ' + list.length, order = mix(who), marks = people(order);
      had.set(liar, (had.get(liar) || 0) + 1);
      [...marks.children].forEach((c, n) => { c.dataset.l = String(n + 1); });
      stage(title, 'Talk!', 120, middle(big('Your word is on your phone. One of you has a different one.'), make('div', 'dim', 'In the order below, say one thing about your word. Do not say the word! Then argue.')), marks);
      await ask(who, 120, p => ({ step: 'Keep this secret. Your word is', title: p === liar ? pair[1] : pair[0], options: [{ text: 'Everyone has spoken. Vote!', color: 3 }], text: 'Say one thing about it, but never the word itself. Order: ' + order.map(x => x.name).join(', ') }), marks, false, true);
      const voters = on(), marks2 = people(voters);
      stage(title, 'Who has the other word?', 40, middle(big('Who is the odd one out?')), marks2);
      const votes = await ask(voters, 40, p => ({ step: 'Your word was ' + (p === liar ? pair[1] : pair[0]), title: 'Who is the odd one out?', offText: ' (you)', options: who.map(x => ({ text: x.name, off: x === p })) }), marks2);
      const count = who.map(x => [...votes.values()].filter(v => who[v.v] === x).length), hit = count[who.indexOf(liar)], caught = hit > 0 && hit === Math.max(...count) && count.filter(n => n === hit).length === 1;
      for (const [p, { v }] of votes) if (who[v] === liar) p.score += 500;
      const sum = who.map((x, n) => [x.name, count[n]]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0] + ' ' + x[1]).join(' · ') || 'Nobody voted';
      stage(title, '', 0, middle(make('div', 'dim', 'The votes'), big(sum)));
      for (const p of on()) rest(p, 'The votes', sum);
      sound.tick();
      await wait(2.5);
      if (!caught && liar.conn) liar.score += 1000;
      if (caught) sound.good(); else sound.crash();
      stage(title, '', 0, middle(big(liar.name + (caught ? ' was caught!' : ' got away with it! +1000')), big(liar.name + ' had "' + pair[1] + '". The others had "' + pair[0] + '".', 'less')), people(who));
      for (const p of on()) rest(p, p === liar ? (caught ? 'They found you!' : 'You got away! +1000') : votes.has(p) && who[votes.get(p).v] === liar ? 'You were right! +500' : 'It was ' + liar.name, '"' + pair[1] + '" and "' + pair[0] + '"');
      await wait(7);
    }
  }

  const look = (a, b) => 'linear-gradient(120deg,' + a + ',' + b + ')';
  return [
    { id: 'bad', name: 'Bad Answers', about: 'Fill the gap with the funniest card. Grown-ups only.', how: 'Pick the funniest card in your hand. Then vote for the best.', min: 3, sign: '😈', color: look('#3a3a4a', '#7a4b8f'), play: bad },
    { id: 'cooker', name: 'Pressure Cooker', about: 'Draw cards and hope it does not blow up.', how: 'Play as many cards as you like, then draw one. A Boom puts you out, unless you have a Whistle.', min: 2, sign: '💥', color: look('#d7263d', '#f46036'), once: true, play: cooker },
    { id: 'patti', name: 'Teen Patti', about: 'Three cards and a lot of nerve. Play chips only.', how: 'Everyone puts in 50. Look at your cards: play 100, raise to 300, or fold. The best hand takes the pot.', min: 2, sign: '🂡', color: look('#0b6e4f', '#2fa36b'), play: patti },
    { id: 'clash', name: 'Colour Clash', about: 'Match the colour or number. Get rid of your cards.', how: 'Match the colour or the number. ⊘ skips the next one, ⇄ turns around, ★ goes on anything. First with no cards wins.', min: 2, sign: '★', color: look('#e8476a', '#2f7bf0'), play: clash },
    { id: 'higher', name: 'Higher or Lower', about: 'Guess the next card. Keep your streak alive.', how: 'Aces are high. Each right answer in a row is worth more, and so is a fast one.', min: 1, sign: '⇅', color: look('#b5179e', '#7209b7'), play: higher },
    { id: 'bank', name: 'Bank It', about: 'The pot grows with every roll. Get out in time.', how: 'Two safe rolls, then a 7 wipes out the pot. Bank your points before it comes.', min: 1, sign: '⚄', color: look('#c77800', '#f2b705'), play: bank },
    { id: 'tambola', name: 'Tambola', about: 'The family classic. Tap your numbers.', how: 'Tap a number when it is called. There are prizes for five numbers, each line, the corners and the full house.', min: 1, sign: '90', color: look('#ef476f', '#ffb347'), play: tambola },
    { id: 'emoji', name: 'Emoji Films', about: 'Guess the film or series from the emojis.', how: 'Type the name on your phone. The faster, the more points.', min: 1, sign: '🎬', color: look('#1d3557', '#457b9d'), play: emoji },
    { id: 'same', name: 'Same Brain', about: 'Pick what everybody else will pick.', how: 'There is no right answer. You score for everyone who picks the same as you.', min: 3, sign: '🧠', color: look('#8338ec', '#ff5d8f'), play: same },
    { id: 'odd', name: 'Odd One Out', about: 'One of you has a different word. Who?', how: 'Talk about your word without giving it away. Then find the odd one out.', min: 3, sign: '🕵️', color: look('#264653', '#2a9d8f'), play: odd },
  ];
};
