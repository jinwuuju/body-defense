// Real-play QA in headless Chrome: a bot taps the actual buttons and the canvas for a while and reports errors and broken states.
// 1) npm run build && npx vite preview --host 127.0.0.1 --port 5199
// 2) npm run qa        (QA_SECS=170, QA_HELP=1 to help runs reach the clear screens, QA_SIZE=393x852x3, CHROME=path,
//                       QA_STAGE=stomach to start from a save that has that stage unlocked and selected)
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [W, H, DPR] = (process.env.QA_SIZE || '393x852x3').split('x').map(Number), port = 9334, secs = Number(process.env.QA_SECS || 170);
const play = fs.readFileSync(new URL('./play.js', import.meta.url), 'utf8').replace('__T__', String(secs * 1000)).replace('__HELP__', process.env.QA_HELP ? 'true' : 'false');
const dir = fs.mkdtempSync('/tmp/bd-qa-');
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check',
  // keep frames coming when the QA is started from a background shell or the display is asleep
  '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let list = [];
for (let i = 0; i < 80 && !list.some(t => t.type === 'page'); i++) { try { list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); } catch { await sleep(250); } }
const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => { ws.onopen = r; });
let id = 0; const wait = new Map(), logs = [];
ws.onmessage = m => {
  const d = JSON.parse(m.data);
  if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); }
  else if (d.method === 'Runtime.exceptionThrown') logs.push((d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 300));
};
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => { const r = (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result; return r && !r.exceptionDetails ? r.result.value : 'THROW ' + JSON.stringify(r).slice(0, 300); };
await send('Runtime.enable'); await send('Page.enable');
if (process.env.QA_STAGE) {
  const KEY = 'body-defense.v1', seed = JSON.stringify({ stage: process.env.QA_STAGE, clears: { airway: 1 } });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'try { if (!localStorage.getItem(' + JSON.stringify(KEY) + ')) localStorage.setItem(' + JSON.stringify(KEY) + ', ' + JSON.stringify(seed) + '); } catch (e) { /* storage unavailable */ }' });
}
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: W < 700 });
await send('Page.navigate', { url: process.env.QA_URL || 'http://127.0.0.1:5199/' });
await ev('new Promise(res => { const t = setInterval(() => { if (document.querySelector(\'#lobby .home .hm-start\')) { clearInterval(t); res(1); } }, 100); })');
console.log('playing ' + secs + 's at ' + W + 'x' + H + (process.env.QA_HELP ? ' with help' : '') + (process.env.QA_STAGE ? ' from stage ' + process.env.QA_STAGE : ''));
const out = await ev(play);
console.log(out);
console.log('page exceptions: ' + (logs.length ? logs.join(' || ') : 'none'));
ws.close(); chrome.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true });
let bad = logs.length > 0;
try { const j = JSON.parse(out); bad = bad || j.errs.length > 0 || j.viol.length > 0; } catch { bad = true; }
process.exit(bad ? 1 : 0);
