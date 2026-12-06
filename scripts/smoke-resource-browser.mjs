import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import execa from 'execa';
import { setTimeout as delay } from 'node:timers/promises';
const app = process.argv[2];
const out = process.env.STACKFORGE_SCREENSHOTS ?? path.join(os.tmpdir(), 'stackforge-resource-screenshots');
const chrome = process.env.CHROME_BIN;
const apiOrigin = process.env.STACKFORGE_BROWSER_API_ORIGIN ?? 'http://localhost:3001';
const webOrigin = process.env.STACKFORGE_BROWSER_WEB_ORIGIN ?? 'http://localhost:3002';
if (!app || !chrome) throw new Error('Pass the generated project path and set CHROME_BIN.');
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'stackforge-chrome-'));
const { database, preset } = JSON.parse(await fs.readFile(path.join(app, 'stackforge.json'), 'utf8'));
const prefix = preset === 'minimal' ? 'minimal' : 'dashboard';
await fs.mkdir(out, { recursive: true });
const processes = [];
function start(file, args, cwd, env = {}) {
  const child = spawn(file, args, { cwd, stdio: 'ignore', env: { ...process.env, ...env } });
  processes.push(child);
  return child;
}
async function requireFreePort(origin) {
  const { hostname, port } = new URL(origin);
  await new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(Number(port), hostname, () => server.close(error => error ? reject(error) : resolve()));
  });
}
async function poll(fn, description) {
  for (let i = 0; i < 140; i++) {
    const result = await fn().catch(() => undefined);
    if (result) return result;
    await delay(120);
  }
  throw new Error('Timed out: ' + description);
}
try {
  await requireFreePort(apiOrigin);
  await requireFreePort(webOrigin);
  const apiProcess = start(process.execPath, ['dist/main.js'], app + '/apps/api', {
    PORT: new URL(apiOrigin).port, FRONTEND_URL: webOrigin,
  });
  const webProcess = start(process.execPath, ['node_modules/next/dist/bin/next', 'start',
    '-H', new URL(webOrigin).hostname, '-p', new URL(webOrigin).port], app + '/apps/web');
  await poll(async () => (await fetch(apiOrigin + '/health')).ok, 'API');
  await poll(async () => (await fetch(webOrigin + '/login')).ok, 'web');
  assert.equal(apiProcess.exitCode, null, 'Generated API exited during startup');
  assert.equal(webProcess.exitCode, null, 'Generated web app exited during startup');
  start(chrome, [
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0',
    '--disable-background-networking', '--no-proxy-server',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
    ...(process.env.GITHUB_ACTIONS === 'true' ? ['--no-sandbox'] : []),
    '--user-data-dir=' + profile, 'about:blank',
  ], os.tmpdir());
  const port = await poll(async () => (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0], 'Chrome port');
  const target = await poll(async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json())
    .find((item) => item.type === 'page'), 'Chrome');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const pending = new Map();
  let sequence = 0;
  const network = [];
  const blockedOrigins = new Set();
  let dialog;
  let isolatedDetail;
  let invalidCreate = false;
  let holdCreate = false;
  let heldRequest;
  let listFailure;
  function send(method, params = {}) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  ws.onmessage = ({ data }) => {
    const payload = JSON.parse(data);
    if (payload.id) {
      const receiver = pending.get(payload.id);
      pending.delete(payload.id);
      if (payload.error) receiver.reject(new Error(payload.error.message));
      else receiver.resolve(payload.result);
    }
    if (payload.method === 'Network.requestWillBeSent') {
      const { url, method, postData } = payload.params.request;
      network.push({ url, method, body: method === 'PATCH' && url.includes('/products/') && postData ? JSON.parse(postData) : undefined });
    }
    if (payload.method === 'Page.javascriptDialogOpening') dialog = payload.params;
    if (payload.method === 'Fetch.requestPaused') {
      const { requestId, request } = payload.params;
      const url = new URL(request.url);
      if (![apiOrigin, webOrigin].includes(url.origin)) {
        blockedOrigins.add(url.origin);
        void send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
      } else if (isolatedDetail && request.method === 'GET' && request.url.endsWith('/' + isolatedDetail.id)) {
        console.log('Serving isolated high-precision detail fixture');
        const headers = [
          { name: 'Content-Type', value: 'application/json' },
          { name: 'Access-Control-Allow-Origin', value: webOrigin },
          { name: 'Access-Control-Allow-Credentials', value: 'true' },
        ];
        void send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: headers,
          body: Buffer.from(JSON.stringify(isolatedDetail)).toString('base64') });
      } else if (listFailure && url.origin === apiOrigin && request.method === 'GET' && url.pathname === '/products') {
        if (listFailure === 'network') {
          void send('Fetch.failRequest', { requestId, errorReason: 'ConnectionRefused' });
        } else {
          const body = listFailure === 'invalid' ? '{"unexpected":true}' : '{"message":"Internal server error"}';
          void send('Fetch.fulfillRequest', {
            requestId, responseCode: listFailure === 'invalid' ? 200 : 500,
            responseHeaders: [
              { name: 'Content-Type', value: 'application/json' },
              { name: 'Access-Control-Allow-Origin', value: webOrigin },
              { name: 'Access-Control-Allow-Credentials', value: 'true' },
            ],
            body: Buffer.from(body).toString('base64'),
          });
        }
      } else if (holdCreate && request.method === 'POST' && request.url.endsWith('/products')) {
        heldRequest = requestId;
      } else if (invalidCreate && request.method === 'POST' && request.url.endsWith('/products')) {
        const body = JSON.parse(request.postData);
        void send('Fetch.continueRequest', {
          requestId, postData: Buffer.from(JSON.stringify({ ...body, price: 'invalid' })).toString('base64'),
        });
      } else void send('Fetch.continueRequest', { requestId });
    }
  };
  const run = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const js = (fn, ...args) => run('(' + fn + ')(...' + JSON.stringify(args) + ')');
  const text = () => run('document.body?.innerText || ""');
  const see = (value) => poll(async () => (await text()).includes(value), value);
  const button = (value) => js((label) => {
    const button = [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === label);
    if (!button || button.disabled) throw new Error('Unavailable button ' + label);
    button.click();
  }, value);
  const input = async (label, value) => {
    const current = await js((name, next) => {
      const field = [...document.querySelectorAll('label')].find((item) => item.textContent.trim() === name)?.control;
      if (!field) throw new Error('Missing input ' + name);
      if (next !== null) {
        field.focus();
        field.select();
      }
      return field.value;
    }, label, value ?? null);
    if (value === undefined) return current;
    await send('Input.insertText', { text: value });
  };
  const navigate = (pathname) => send('Page.navigate', { url: webOrigin + pathname });
  async function screenshot(name, width = 1280, height = 900) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await fs.writeFile(out + '/' + prefix + '-' + name + '.png', Buffer.from(data, 'base64'));
  }
  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Network.setBypassServiceWorker', { bypass: true });
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await navigate('/login');
  await poll(() => run('location.pathname === "/login"'), 'browser network isolation fixture');
  const blocked = await run('fetch("https://stackforge-network-probe.invalid/").then(() => false, () => true)');
  assert.equal(blocked, true);
  assert.ok(blockedOrigins.has('https://stackforge-network-probe.invalid'), 'External request must be blocked by the harness');
  let apiToken;
  async function api(method, path, body) {
    const response = await fetch(apiOrigin + path, {
      method, headers: { 'content-type': 'application/json', ...(apiToken ? { authorization: 'Bearer ' + apiToken } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await response.json();
    assert.ok(response.ok, method + ' ' + path + ': ' + JSON.stringify(json));
    return json;
  }
  const password = 'BrowserFixture123!';
  const identity = Date.now();
  const first = 'browser-' + identity + '@example.com';
  const second = 'other-' + identity + '@example.com';
  for (const email of [first, second]) await api('POST', '/auth/register', { name: email === first ? 'Browser Fixture' : 'Other Fixture', email, password });
  async function submitLogin(email, enteredPassword) {
    await poll(() => run('location.pathname === "/login" && !!document.querySelector("input#email")'), 'login form');
    await delay(600);
    await input('Email', email);
    await input('Password', enteredPassword);
    await js(() => document.querySelector('form button[type=submit]').click());
  }
  async function login(email, openResource = true) {
    await submitLogin(email, password);
    try { await poll(() => run('location.pathname.startsWith("/dashboard")'), 'successful login'); }
    catch (error) { console.log(await text(), network.filter(({ url }) => url.includes('/auth/')).map(({url, method}) => [url, method])); throw error; }
    if (openResource && !(await run('location.pathname === "/dashboard/products"'))) await navigate('/dashboard/products');
  }
  async function logout(capture = false) {
    await js(() => {
      const trigger = document.querySelector('button[aria-haspopup="menu"]');
      if (!trigger) throw new Error('Missing account menu');
      trigger.focus();
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    await see('Log out');
    await see('Categories');
    await see('Inventories');
    if (capture) await screenshot('mobile-menu', 390, 844);
    await js(() => [...document.querySelectorAll('[role="menuitem"]')].find(
      (item) => item.textContent.trim() === 'Log out',
    ).click());
    await poll(() => run('location.pathname === "/login" && !localStorage.getItem("token")'), 'explicit logout');
  }
  if (process.env.STACKFORGE_BROWSER_ADMIN === '1') {
    const adminEmail = 'browser-admin-' + identity + '@example.com';
    const provisioned = await execa('python3', [fileURLToPath(new URL('./drive-admin-prompt.py', import.meta.url))], {
      cwd: path.join(app, 'apps/api'), input: 'Browser administrator\n' + adminEmail + '\n' + password + '\n',
    });
    assert.match(provisioned.stdout, /Administrator created/);
    const navLink = `!!document.querySelector('nav a[href="/dashboard/users"]')`;
    async function checkMobileLink(allowed) {
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
      await js(() => {
        const trigger = document.querySelector('button[aria-haspopup="menu"]');
        trigger.focus();
        trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      });
      await see('Log out');
      assert.equal(await run('!!document.querySelector(\'[role="menu"] a[href="/dashboard/users"]\')'), allowed);
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await poll(() => run('!document.querySelector(\'[role="menu"]\')'), 'menu closed');
      await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    }

    await navigate('/dashboard/users');
    await login(first, false);
    await see('Administrator access required.');
    assert.equal(await run(navLink), false);
    await checkMobileLink(false);
    const forbidden = await run(`fetch(${JSON.stringify(apiOrigin + '/users')}, {
      headers: { Authorization: 'Bearer ' + localStorage.getItem('token') },
    }).then((response) => response.status)`);
    assert.equal(forbidden, 403);
    assert.ok(await run('localStorage.getItem("token")'));
    await logout();

    await login(adminEmail, false);
    await poll(() => run(navLink), 'administrator link');
    await checkMobileLink(true);
    await navigate('/dashboard/users');
    await see('Total Users');
    await button('Add user');
    await input('Name', 'Browser managed account');
    await input('Email', 'managed-' + identity + '@example.com');
    await input('Password', password);
    await button('Create user');
    await see('Browser managed account');
    await screenshot('administrator-management');

    // Keep the page and token alive while the test database revokes its role.
    execFileSync(process.execPath, ['-e', `
      const { PrismaClient } = require('@prisma/client');
      const db = new PrismaClient();
      db.user.update({ where: { email: process.argv[1] }, data: { role: 'USER' } })
        .finally(() => db.$disconnect());
    `, adminEmail], { cwd: path.join(app, 'apps/api') });
    const adminToken = await run('localStorage.getItem("token")');
    await button('Add user');
    await input('Name', 'Revoked admin attempt');
    await input('Email', 'denied-' + identity + '@example.com');
    await input('Password', password);
    await button('Create user');
    await see('Forbidden resource');
    assert.equal(await run('localStorage.getItem("token")'), adminToken);
    assert.equal(await run('location.pathname'), '/dashboard/users');
    console.log('Real Axios 403 following role revocation preserved the active session');
    await logout();

    await login(second, false);
    await navigate('/dashboard/users');
    await see('Administrator access required.');
    assert.equal(await run(navLink), false);
    assert.ok(!(await text()).includes('Browser managed account'));
    await screenshot('regular-access-denied');
    console.log('Chromium authorization passed: USER denial, desktop/mobile navigation, ADMIN creation, logout and account isolation');
  } else {
    await navigate('/dashboard/products');
    await submitLogin(first, 'WrongPassword123!');
    await see('Invalid credentials');
    assert.equal(await run('location.pathname === "/login" && !localStorage.getItem("token")'), true);
    assert.equal((await fetch(apiOrigin + '/products')).status, 401);
    await navigate('/dashboard/products');
    await login(first);
    assert.equal(await run('!!document.querySelector(\'nav a[href="/dashboard/users"]\')'), false);
    console.log('Wrong password rejected; protected route required login; valid login succeeded');
    apiToken = await run('localStorage.getItem("token")');
    assert.ok(apiToken);
    if (app.endsWith('historical-dashboard')) {
      const managed = await api('POST', '/users', {
        name: 'Historical authorization fixture', email: 'legacy-' + identity + '@example.com', password,
      });
      assert.ok((await api('GET', '/users')).some(({ id }) => id === managed.id));
      await api('PATCH', '/users/' + managed.id, { password: 'HistoricalReplacement123!' });
      await api('DELETE', '/users/' + managed.id);
      console.log('Published v1.6.0 Dashboard cross-account management reproduced with an ordinary session');
    }
    assert.deepEqual(await api('GET', '/products'), [], 'Use a fresh disposable database.');
    await see('No products yet');
    await screenshot('empty');
    console.log('Protected route, login, and empty state verified');
    for (const [mode, message] of [
      ['network', 'Could not reach the API'],
      ['server', 'The request could not be completed'],
      ['invalid', 'The resource data could not be read'],
    ]) {
      listFailure = mode;
      await send('Page.reload', { ignoreCache: true });
      try {
        await see(message);
      } catch (error) {
        const recent = network.filter(entry => entry.url.startsWith(apiOrigin)).slice(-8)
          .map(({ method, url }) => [method, new URL(url).pathname]);
        throw new Error(`Error-state check failed (${mode}): ${JSON.stringify({ recent, text: await text() })}`, { cause: error });
      }
      listFailure = undefined;
      await button('Retry');
      await see('No products yet');
    }
    console.log('Network, HTTP 500, invalid payload, and retry states verified with isolated browser responses');


    await button('Add product');
    await input('Name', 'Cancelled');
    await button('Cancel');
    assert.equal((await api('GET', '/products')).length, 0);

    await button('Add product');
    await screenshot('create');
    await button('Save');
    await see('Enter a valid number.');
    await input('Name', 'Browser record');
    await input('Quantity', '2147483648');
    await input('Score', '-0.25');
    await input('Price', '9007199254740993');
    await button('Save');
    await see('Enter a whole number');
    await see('would lose decimal precision');
    await screenshot('validation');
    await input('Quantity', '2.00000000000000000001');
    await button('Save');
    await see('Enter a whole number');
    await input('Quantity', '2');
    await input('Price', '1e-324');
    await button('Save');
    await see('would lose decimal precision');
    await input('Price', '-1e-12');
    await button('Save');
    await see('Browser record');
    const [record] = await api('GET', '/products');
    assert.equal(record.price, '-1e-12');
    assert.equal(record.score, -0.25);
    await screenshot('products');
    await js(() => document.querySelector('[aria-label="Toggle theme"]').click());
    await poll(() => run('document.documentElement.classList.contains("light")'), 'light theme');
    await screenshot('light');
    await js(() => document.querySelector('[aria-label="Toggle theme"]').click());
    await poll(() => run('document.documentElement.classList.contains("dark")'), 'dark theme');
    console.log(`Create, cancellation, integer edge cases, decimal precision rejection, and real ${database} response verified`);

    await button('Edit');
    await poll(async () => (await input('Price')) === record.price, 'actual persisted detail');
    await input('Quantity', '15');
    await button('Cancel');
    assert.equal((await api('GET', '/products/' + record.id)).quantity, 2);

    const precise = '9007199254740993.0000000000000000001';
    let storedPrice = record.price;
    if (database === 'postgresql') {
      const persisted = execFileSync(process.execPath, ['-e', `
        const { Prisma, PrismaClient } = require('@prisma/client');
        const db = new PrismaClient();
        db.product.update({ where: { id: process.argv[1] }, data: { price: new Prisma.Decimal(process.argv[2]) } })
          .then(({ price }) => console.log(price.toString())).finally(() => db.$disconnect());
      `, record.id, precise], { cwd: path.join(app, 'apps/api'), encoding: 'utf8' }).trim();
      assert.equal(persisted, precise);
      storedPrice = (await api('GET', '/products/' + record.id)).price;
      assert.equal(storedPrice, precise);
      await navigate('/dashboard/products');
      await see(precise);
    } else {
      // SQLite may round the stored seed, so isolate the form-omission check.
      isolatedDetail = { ...record, price: precise };
    }
    await button('Edit');
    await poll(async () => (await input('Price')) === precise, 'high precision input');
    await input('Quantity', '0');
    await screenshot('edit');
    await screenshot('mobile-table-form', 390, 844);
    assert.ok(await run('document.documentElement.scrollWidth <= window.innerWidth'));
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await button('Save');
    await see('Product updated.');
    const patched = network.filter((entry) => entry.method === 'PATCH' && entry.url.endsWith(record.id)).at(-1);
    assert.deepEqual(patched.body, { quantity: 0 });
    const updated = await api('GET', '/products/' + record.id);
    assert.equal(updated.quantity, 0);
    assert.equal(updated.price, storedPrice);
    if (isolatedDetail) {
      isolatedDetail = undefined;
    }
    console.log(`Retrieve, edit cancellation, zero update and high-precision PATCH omission verified (${database === 'postgresql' ? 'real persisted decimal' : 'isolated detail response'}); stored value ${storedPrice} retained`);

    async function confirmDelete(answer) {
      dialog = undefined;
      const initiated = button('Delete');
      await poll(async () => dialog, 'delete confirmation');
      await send('Page.handleJavaScriptDialog', { accept: answer });
      await initiated;
    }
    await confirmDelete(false);
    assert.equal((await api('GET', '/products')).length, 1);
    await confirmDelete(true);
    await see('No products yet');
    assert.equal((await api('GET', '/products')).length, 0);
    console.log('Delete confirmation, cancel, and successful deletion verified');

    const gone = await api('POST', '/products', { name: 'External removal', quantity: 1, score: 1, price: 0 });
    await navigate('/dashboard/products');
    await see('External removal');
    await button('Edit');
    await poll(async () => (await input('Name')) === 'External removal', 'external record form');
    await api('DELETE', '/products/' + gone.id);
    await input('Quantity', '8');
    await button('Save');
    await see('This record is no longer available');
    await see('No products yet');
    console.log('Real mutation failure and 404 refresh verified');

    await js(() => {
      localStorage.setItem('token', 'expired.fixture.token');
      [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === 'Add product').click();
    });
    await input('Name', 'Expired');
    await input('Quantity', '0');
    await input('Score', '0');
    await input('Price', '0');
    await button('Save');
    await login(second);
    await see('No products yet');
    assert.equal((await text()).includes('Expired'), false);
    await screenshot('mobile', 390, 844);
    console.log('Expired authentication, different user login, and clean session UI verified');
    invalidCreate = true;
    await button('Add product');
    await input('Name', 'Preserved draft');
    await input('Quantity', '0');
    await input('Score', '0');
    await input('Price', '12.50');
    await button('Save');
    await see('This value was rejected by the API.');
    assert.equal(await input('Name'), 'Preserved draft');
    assert.equal(await input('Price'), '12.50');
    await button('Cancel');
    invalidCreate = false;
    await logout(true);
    console.log('Actual API validation mapping, preserved draft, and explicit logout verified');

    for (const [route, data, patch] of [
      ['categories', { label: 'Test category' }, { label: 'Renamed category' }],
      ['inventories', { available: -3, cost: 12.50 }, { available: 0 }],
    ]) {
      const record = await api('POST', '/' + route, data);
      assert.equal((await api('GET', '/' + route)).length, 1);
      const routeWithId = '/' + route + '/' + record.id;
      assert.equal((await api('GET', routeWithId)).id, record.id);
      const edited = await api('PATCH', routeWithId, patch);
      for (const [key, value] of Object.entries(patch)) assert.equal(edited[key], value);
      await api('DELETE', routeWithId);
      assert.deepEqual(await api('GET', '/' + route), []);
      assert.deepEqual(await api('GET', '/products'), []);
    }
    console.log('Independent authenticated category and inventory HTTP CRUD verified');
    await login(first);
    await see('No products yet');
    holdCreate = true;
    await button('Add product');
    await input('Name', 'Old-session draft');
    await input('Quantity', '2');
    await input('Score', '0.5');
    await input('Price', '5.00');
    await button('Save');
    await poll(async () => heldRequest, 'held mutation');
    await logout();
    await login(second, false);
    const newToken = await run('localStorage.getItem("token")');
    assert.ok(newToken);
    holdCreate = false;
    await send('Fetch.fulfillRequest', {
      requestId: heldRequest,
      responseCode: 401,
      responseHeaders: [
        { name: 'Content-Type', value: 'application/json' },
        { name: 'Access-Control-Allow-Origin', value: webOrigin },
        { name: 'Access-Control-Allow-Credentials', value: 'true' },
      ],
      body: Buffer.from('{"message":"Unauthorized"}').toString('base64'),
    });
    await delay(250);
    assert.equal(await run('localStorage.getItem("token")'), newToken);
    await navigate('/dashboard/products');
    await see('No products yet');
    assert.equal(await run('document.querySelector("form") === null'), true);
    console.log('Late 401 from a prior session preserved the new session and discarded the old draft');
  }
  ws.close();
} finally {
  for (const child of processes.reverse()) {
    if (child.exitCode !== null || child.signalCode !== null) continue;
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill();
    await exited;
  }
  await fs.rm(profile, { recursive: true, force: true });
}
