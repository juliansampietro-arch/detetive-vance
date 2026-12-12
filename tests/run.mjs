// Executa tests/playthrough.html em Chrome/Edge headless via CDP.
// Uso: npx http-server . -p 8765 (na raiz) e, em outro terminal, node tests/run.mjs
// Opcional: BROWSER_BIN=/caminho/do/chrome TEST_URL=http://localhost:8765/tests/playthrough.html
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const URL = process.env.TEST_URL || process.argv[2] || 'http://localhost:8765/tests/playthrough.html';
const PORT = Number(process.env.CDP_PORT || 9333);
const candidates = [
  process.env.BROWSER_BIN,
  process.env.EDGE_BIN,
  process.env.CHROME_BIN,
  ...(process.platform === 'win32' ? [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ] : process.platform === 'darwin' ? [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ] : [
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
  ]),
].flat().filter(Boolean);
const exe = candidates.find(path => existsSync(path));
if (!exe) {
  console.error('Chrome ou Edge não encontrado. Defina BROWSER_BIN com o caminho do navegador.');
  process.exit(2);
}
if (typeof WebSocket === 'undefined') {
  console.error('Este teste requer Node.js 20 ou superior (WebSocket global).');
  process.exit(2);
}

const profile = mkdtempSync(join(tmpdir(), 'alvorada-test-'));
const browser = spawn(exe, [
  '--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${profile}`, '--window-size=1000,900',
  '--autoplay-policy=no-user-gesture-required', URL,
], { stdio: 'ignore' });
const cleanup = () => {
  try { browser.kill(); } catch {}
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {}
};
process.on('exit', cleanup);
browser.on('error', error => {
  console.error('Não foi possível iniciar o navegador:', error.message);
  process.exitCode = 2;
});

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let ws, id = 0;
const pending = new Map();
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const requestId = ++id;
  pending.set(requestId, { resolve, reject });
  ws.send(JSON.stringify({ id: requestId, method, params }));
});

try {
  let target;
  for (let attempt = 0; attempt < 50 && !target; attempt++) {
    await sleep(300);
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json`);
      const targets = await response.json();
      target = targets.find(item => item.type === 'page' && item.url.includes('playthrough'));
    } catch {}
  }
  if (!target) throw new Error('Página de teste não abriu. Confirme o servidor e a URL.');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  ws.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (!pending.has(message.id)) return;
    const waiter = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) waiter.reject(new Error(message.error.message));
    else waiter.resolve(message.result);
  });
  const evaluate = async expression => (await send('Runtime.evaluate', {
    expression, returnByValue: true, awaitPromise: true,
  })).result.value;

  let done = false;
  for (let attempt = 0; attempt < 240 && !done; attempt++) {
    await sleep(500);
    done = await evaluate("document.title === 'done'");
  }
  const output = await evaluate("document.getElementById('out')?.textContent || ''");
  const lines = output.split(/\n| \|\| /);
  const failures = lines.filter(line => /^(FAIL|EXCEPTION)/.test(line));
  for (const line of lines) if (!/fim do tópico/.test(line)) console.log(line);
  const passed = lines.filter(line => line.startsWith('OK')).length;
  console.log('\n' + (done ? '' : '[tempo esgotado] ') + 'OK: ' + passed + '  FALHAS: ' + failures.length);
  process.exitCode = failures.length || !done ? 1 : 0;
  try { await send('Browser.close'); } catch {}
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
} finally {
  cleanup();
}
