// Invoked by the resource smoke after the generated API starts.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import execa from 'execa';
import { parseEnv } from 'node:util';

export async function verifyUserAuthorization(origin, apiDir, preset) {
  const require = createRequire(path.join(apiDir, 'package.json'));
  const { PrismaClient } = require('@prisma/client');
  const { JwtService } = require('@nestjs/jwt');
  const { JWT_SECRET, DATABASE_URL } = parseEnv(await fs.readFile(path.join(apiDir, '.env'), 'utf8'));
  const prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
  const password = 'AuditFixturePassword123!';
  const profile = (name) => ({ name, email: name + '@example.test', password });
  const snapshot = () => prisma.user.findMany({ orderBy: { id: 'asc' } });
  const matrix = [];
  const userKeys = ['email', 'id', 'name'];
  function publicUser(user, timestamps = false, role) {
    assert.deepEqual(Object.keys(user).sort(), [
      ...userKeys, ...(timestamps ? ['createdAt'] : []), ...(role ? ['role'] : []),
    ].sort());
    if (role) assert.equal(user.role, role);
  }
  async function check(actor, method, route, status, { token, body, changed = false } = {}) {
    const before = await snapshot();
    const result = await fetch(origin + route, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    const data = await result.json();
    const after = await snapshot();
    const changedState = JSON.stringify(before) !== JSON.stringify(after);
    const row = { actor, method, route, expected: status, actual: result.status, changed: changedState };
    matrix.push(row);
    console.log('[authorization]', JSON.stringify(row));
    assert.equal(result.status, status, method + ' ' + route + ' for ' + actor);
    assert.equal(changedState, changed, method + ' ' + route + ' database state for ' + actor);
    // Key inspection catches credential exposure without logging values.
    const inspect = (value) => {
      if (!value || typeof value !== 'object') return;
      for (const [key, child] of Object.entries(value)) {
        assert.doesNotMatch(key, /password|secret|refresh|reset|credential|hash/i);
        if (key === 'accessToken') assert.equal(route, '/auth/login');
        inspect(child);
      }
    };
    inspect(data);
    return data;
  }

  try {
    const legacy = await prisma.user.findUnique({ where: { id: 'migration-fixture' } });
    assert.equal(legacy?.email, 'preexisting@example.test');
    assert.equal(legacy?.password, 'preexisting-fixture-hash');
    assert.equal(legacy?.role, 'USER');
    const a = (await check('visitor', 'POST', '/auth/register', 201, {
      body: { ...profile('alice'), role: 'ADMIN', isAdmin: true, permissions: ['manage-users'] }, changed: true,
    })).user;
    const b = (await check('visitor', 'POST', '/auth/register', 201, {
      body: profile('bob'), changed: true,
    })).user;
    publicUser(a, true);
    publicUser(b, true);
    await check('visitor', 'POST', '/auth/register', 409, { body: profile('alice') });
    await check('wrong password', 'POST', '/auth/login', 401, { body: { email: a.email, password: 'WrongFixturePassword!' } });
    async function login(user, role = 'USER') {
      const data = await check(user.name, 'POST', '/auth/login', 200, { body: { email: user.email, password } });
      assert.deepEqual(Object.keys(data).sort(), ['accessToken', 'user']);
      publicUser(data.user, false, role);
      return data.accessToken;
    }
    const token = await login(a);
    const bToken = await login(b);
    const jwt = new JwtService({ secret: JWT_SECRET });
    assert.equal(jwt.decode(token).role, undefined);
    const expired = jwt.sign({ sub: a.id, email: a.email }, { expiresIn: -60 });
    const other = '/users/' + b.id;
    const own = '/users/' + a.id;
    const authRoutes = [['GET', '/auth/me']];
    const managedRoutes = [
      ['GET', '/users'], ['POST', '/users', profile('managed')],
      ['GET', other], ['PATCH', other, { name: 'Rejected' }], ['DELETE', other],
      ['PATCH', '/auth/profile', { name: 'Rejected' }],
      ['PATCH', '/auth/password', { currentPassword: password, newPassword: 'NewAuditFixturePassword!' }],
    ];
    for (const [method, route, body] of [...authRoutes, ...managedRoutes]) {
      for (const [actor, credential] of [['missing JWT'], ['invalid JWT', 'invalid.jwt.fixture'], ['expired JWT', expired]]) {
        await check(actor, method, route, preset === 'minimal' && route !== '/auth/me' ? 404 : 401, { token: credential, body });
      }
    }

    publicUser(await check('A self', 'GET', '/auth/me', 200, { token }), false, 'USER');
    publicUser(await check('B self', 'GET', '/auth/me', 200, { token: bToken }), false, 'USER');

    if (preset === 'minimal') {
      for (const [method, route, body] of managedRoutes) {
        await check('A', method, route, 404, { token, body });
      }
    } else {
      for (const [method, route, body] of managedRoutes.slice(0, 5)) {
        await check('A USER', method, route, 403, { token, body });
      }
      await check('A USER other credentials', 'PATCH', other, 403, {
        token, body: { email: 'new-email@example.test', password: 'ReplacementFixturePassword!' },
      });
      await check('A USER own role', 'PATCH', own, 403, { token, body: { role: 'ADMIN', isAdmin: true } });
      await check('A USER own account read', 'GET', own, 403, { token });
      await check('A USER method override', 'POST', other, 404, {
        token, body: { _method: 'PATCH', role: 'ADMIN' },
      });
      const adminClaim = jwt.sign({ sub: a.id, email: a.email, role: 'ADMIN', isAdmin: true });
      await check('A JWT role claim', 'GET', '/users', 403, { token: adminClaim });

      const prompt = fileURLToPath(new URL('./drive-admin-prompt.py', import.meta.url));
      const provision = (email) => execa('python3', [prompt], {
        cwd: apiDir, input: 'Audit administrator\n' + email + '\n' + password + '\n', reject: false, timeout: 55000,
      });
      const beforeDuplicate = await snapshot();
      const duplicate = await provision(a.email);
      assert.equal(duplicate.exitCode, 1);
      assert.match(duplicate.stdout, /Email already exists/, duplicate.stderr);
      assert.ok(JSON.stringify(await snapshot()) === JSON.stringify(beforeDuplicate));
      const adminEmail = 'audit-admin@example.test';
      const provisioned = await provision(adminEmail);
      assert.equal(provisioned.exitCode, 0, 'Local admin provisioning failed.');
      assert.match(provisioned.stdout, /Administrator created/);
      const admin = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });
      assert.equal(admin.role, 'ADMIN');
      assert.equal(await require('bcryptjs').compare(password, admin.password), true);
      const adminToken = await login(admin, 'ADMIN');
      const users = await check('ADMIN', 'GET', '/users', 200, { token: adminToken });
      assert.ok(users.some((user) => user.id === b.id));
      for (const user of users) publicUser(user, true);
      publicUser(await check('ADMIN other', 'GET', other, 200, { token: adminToken }), true);
      publicUser(await check('ADMIN self', 'GET', '/users/' + admin.id, 200, { token: adminToken }), true);
      const created = await check('ADMIN', 'POST', '/users', 201, {
        token: adminToken, body: { ...profile('managed'), role: 'ADMIN' }, changed: true,
      });
      publicUser(created, true);
      assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: created.id } })).role, 'USER');
      await check('ADMIN duplicate', 'POST', '/users', 409, { token: adminToken, body: profile('managed') });
      await check('ADMIN invalid', 'POST', '/users', 400, { token: adminToken, body: { name: 'Invalid' } });
      await check('ADMIN other', 'PATCH', other, 200, {
        token: adminToken, body: { name: 'Bob edited by admin', role: 'ADMIN' }, changed: true,
      });
      assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: b.id } })).role, 'USER');
      await check('ADMIN self', 'DELETE', '/users/' + admin.id, 400, { token: adminToken });
      await check('ADMIN duplicate email', 'PATCH', other, 409, { token: adminToken, body: { email: a.email } });
      await check('ADMIN other', 'DELETE', '/users/' + created.id, 200, { token: adminToken, changed: true });
      for (const method of ['GET', 'PATCH', 'DELETE']) {
        await check('ADMIN missing user', method, '/users/' + created.id, 404, {
          token: adminToken, body: method === 'PATCH' ? { name: 'Missing' } : undefined,
        });
      }

      await prisma.user.update({ where: { id: admin.id }, data: { role: 'USER' } });
      await check('demoted ADMIN, same JWT', 'GET', '/users', 403, { token: adminToken });
      await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
      await check('restored ADMIN, same JWT', 'GET', '/users', 200, { token: adminToken });
      await check('ADMIN shares resources', 'GET', '/products', 200, { token: adminToken });
      console.log('[authorization] Provisioning, masked input, duplicate protection, migration, and live role verified');

      const otherBefore = (await snapshot()).find((user) => user.id === b.id);
      const aliceBefore = (await snapshot()).find((user) => user.id === a.id);
      const updated = await check('A self with B body ID', 'PATCH', '/auth/profile', 200, {
        token, body: { id: b.id, userId: b.id, name: 'Alice profile', role: 'admin', password: 'UnexpectedFixturePassword!' }, changed: true,
      });
      publicUser(updated, false, 'USER');
      assert.equal(updated.id, a.id);
      assert.deepEqual((await snapshot()).find((user) => user.id === b.id), otherBefore);
      assert.equal((await snapshot()).find((user) => user.id === a.id).password, aliceBefore.password);
      await check('A duplicate email', 'PATCH', '/auth/profile', 409, { token, body: { email: b.email } });
      await check('A wrong current password', 'PATCH', '/auth/password', 401, {
        token, body: { currentPassword: 'WrongFixturePassword!', newPassword: 'UpdatedAuditPassword!' },
      });
      await check('A self with B body ID', 'PATCH', '/auth/password', 200, {
        token, body: { id: b.id, userId: b.id, currentPassword: password, newPassword: 'UpdatedAuditPassword!' }, changed: true,
      });
      assert.deepEqual((await snapshot()).find((user) => user.id === b.id), otherBefore);

    }

    const record = await check('A creates shared resource', 'POST', '/products', 201, {
      token, body: { name: 'Shared audit fixture', quantity: 1, score: 0, price: 0 },
    });
    await check('visitor', 'GET', '/products/' + record.id, 401);
    await check('other authenticated user', 'GET', '/products/' + record.id, 200, { token: bToken });
    await check('A removes fixture', 'DELETE', '/products/' + record.id, 200, { token });
    console.log('[authorization] PASS', preset, matrix.length);
  } finally {
    await prisma.$disconnect();
  }
}
