// Kids Remote Games in headless Chrome: every game opened with the remote alone, played badly on
// purpose (mashing, holding, Back mid-game), screenshotted. node tests/kids.js <assets> <shots>
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const [AS, OUT] = process.argv.slice(2), zz = ms => new Promise(k => setTimeout(k, ms));
fs.mkdirSync(OUT, { recursive: true });
const srv = http.createServer((q, r) => {
  let n = q.url.split('?')[0].slice(1); if (n === 'tv') n = 'tv.html';
  const f = path.join(AS, path.basename(n));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': n.endsWith('.html') ? 'text/html' : n.endsWith('.js') ? 'text/javascript' : 'font/ttf' });
  r.end(fs.readFileSync(f));
});
(async () => {
  await new Promise(k => srv.listen(0, '127.0.0.1', k));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'kids-'));
  const ch = cp.spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--mute-audio', '--window-size=960,540', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const die = c => { ch.kill(); srv.close(); setTimeout(() => process.exit(c), 300); };
  setTimeout(() => { console.log('TIMEOUT'); die(1); }, 120000);
  let b = ''; const url = await new Promise(k => ch.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/?\S+/); if (m) k(m[0]); }));
  const ws = new WebSocket(url); await new Promise(k => ws.onopen = k);
  let id = 0; const W = {}; let errors = 0;
  ws.onmessage = e => { const m = JSON.parse(e.data); if (W[m.id]) { W[m.id](m.result || m); delete W[m.id]; } else if (m.method === 'Runtime.exceptionThrown') { errors++; console.log('PAGE ERROR', (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 400)); } };
  const c = (method, params = {}, sessionId) => new Promise(k => { W[++id] = k; ws.send(JSON.stringify({ id, method, params, sessionId })); });
  const { targetId } = await c('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s } = await c('Target.attachToTarget', { targetId, flatten: true });
  await c('Page.enable', {}, s); await c('Runtime.enable', {}, s);
  await c('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: false }, s);
  await c('Page.navigate', { url: base + '/tv?k=test' }, s);
  const ev = async x => { const r = await c('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }, s); return r.exceptionDetails ? 'ERR ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text) : r.result?.value; };
  const shot = async n => fs.writeFileSync(OUT + '/' + n + '.png', Buffer.from((await c('Page.captureScreenshot', {}, s)).data, 'base64'));
  const key = (k, up) => ev(`document.dispatchEvent(new KeyboardEvent('${up ? 'keyup' : 'keydown'}',{key:'${k}',bubbles:true}))`);
  const tap = async k => { await key(k); await zz(60); await key(k, 1); await zz(60); };
  const hold = async (k, ms) => { await key(k); await zz(ms); await key(k, 1); };
  await zz(700);
  console.log('lobby tiles:', await ev("document.querySelectorAll('.game').length"), await ev("[...document.querySelectorAll('.game b')].pop().textContent"));
  await shot('0-lobby');
  for (let i = 0; i < 4; i++) await tap('ArrowDown');
  await tap('ArrowRight'); await tap('ArrowRight');
  console.log('picked:', await ev("document.querySelector('.game.on b').textContent"));
  await tap('Enter'); await zz(300); await shot('1-kids-menu');
  console.log('kids menu:', await ev("[...document.querySelectorAll('.kid b')].map(x=>x.textContent).join(', ')"));

  const goto = async i => { // from the kids menu, wherever the cursor is
    const cur = await ev("[...document.querySelectorAll('.kid')].findIndex(x=>x.classList.contains('on'))");
    let x = cur % 3, y = Math.floor(cur / 3);
    if (y !== Math.floor(i / 3)) { await tap('ArrowDown'); y = Math.floor(i / 3); }
    while (x !== i % 3) { await tap('ArrowRight'); x = (x + 1) % 3; }
    await tap('Enter'); await zz(250);
  };
  const back = async () => { let r = await ev('back()'); await zz(150); if (await ev("!!document.querySelector('canvas')")) r = await ev('back()'); await zz(200); return r; };  // first Back pauses

  // Rocket: hold, release (must stop), mash
  await goto(0); await shot('2-rocket-ready'); await tap('Enter');
  await hold('ArrowLeft', 900); await zz(600); await shot('3-rocket');
  await hold('ArrowRight', 1400);
  for (let i = 0; i < 12; i++) await tap('Enter');
  await zz(1500); await shot('4-rocket-late'); console.log('rocket canvas:', await ev("!!document.querySelector('canvas')"), 'back:', await back());

  // Sky Hop: flap blindly until it ends, then OK too soon (ignored), then again
  await goto(1); await tap('Enter');
  for (let i = 0; i < 16; i++) { await tap('Enter'); await zz(520); if (i === 6) await shot('5-hop'); }
  await shot('6-hop-end'); await tap('Enter'); await zz(900); await tap('Enter'); await zz(400);
  console.log('hop restarted canvas:', await ev("!!document.querySelector('canvas')"), 'back:', await back());

  // Snake: turns, reverse attempt, wrap a wall
  await goto(2); await tap('Enter'); await zz(1200);
  await tap('ArrowLeft'); // straight back: must be ignored
  await tap('ArrowDown'); await zz(900); await tap('ArrowLeft'); await zz(1500); await shot('7-snake');
  await tap('ArrowUp'); await zz(2500); await shot('8-snake-late'); console.log('back:', await back());

  // Bricks: launch, chase nothing, hold into the wall
  await goto(3); await shot('9-bricks-ready'); await tap('Enter'); await zz(200); await tap('Enter');
  await hold('ArrowRight', 1200); await zz(1800); await shot('10-bricks');
  await hold('ArrowLeft', 2000); await zz(2500); await shot('11-bricks-late'); console.log('back:', await back());

  // Memory: flip cards, cursor wrap, flip same card twice
  await goto(4); await tap('Enter');
  await tap('Enter'); await tap('Enter');
  await tap('ArrowRight'); await tap('Enter'); await zz(1300);
  await tap('ArrowDown'); await tap('Enter'); await tap('ArrowRight'); await tap('Enter'); await zz(300);
  await shot('12-memory'); await zz(1100); console.log('back:', await back());

  // Stack: drop a tower with varied timing
  await goto(5); await tap('Enter');
  for (const ms of [500, 900, 300, 1200, 700, 450, 1000, 600, 800, 350]) { await zz(ms); await tap('Enter'); }
  await shot('13-stack'); await zz(600); console.log('back:', await back());

  console.log('menu again:', await ev("document.querySelectorAll('.kid').length"), 'back to lobby:', await back(),
    await ev("!!document.querySelector('.lobby')"), 'back exits:', await ev('back()'));
  console.log(errors ? 'ERRORS ' + errors : 'NO PAGE ERRORS');
  die(errors ? 1 : 0);
})();
