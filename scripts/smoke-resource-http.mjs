import assert from "node:assert/strict";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import execa from "execa";
import fs from "fs-extra";

export const productFields = [
  "name:string:required",
  "quantity:integer:required",
  "score:number:required",
  "price:decimal:required",
];

export async function writeWireFixture(appDir, cliRoot = fileURLToPath(new URL("../", import.meta.url))) {
  // Exercise the opt-in renderer only in the disposable smoke project.
  const load = file => import(pathToFileURL(path.join(cliRoot, "dist/src/resource", file)).href);
  const [{ renderContractsFile }, { resolveFields }, { resourceNaming }] = await Promise.all([
    load("codegen/contracts.js"), load("fields.js"), load("naming.js"),
  ]);
  await fs.writeFile(path.join(appDir, "packages/contracts/src/products.ts"),
    renderContractsFile({
      naming: resourceNaming("product"),
      fields: resolveFields("product", productFields),
      withUi: true,
    }));
}

export function availablePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

export async function verifyResourceHttp(appDir, apiDir, provider, preset) {
  const require = createRequire(import.meta.url);
  const { productWireRecordSchema, createProductInputSchema, updateProductInputSchema } =
    require(path.join(appDir, "packages/contracts/dist/index.js"));
  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  const api = execa("node", ["dist/main.js"], {
    cwd: apiDir, env: { PORT: String(port) }, reject: false,
  });
  const requestId = "stackforge-resource-wire-fixture";
  let token;
  const fixtures = [];

  async function request(method, route, status, { body, auth = token } = {}) {
    const response = await fetch(origin + route, {
      method,
      headers: {
        "content-type": "application/json",
        "x-request-id": requestId,
        ...(auth ? { authorization: `Bearer ${auth}` } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    const data = await response.json();
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(data)}`);
    if (route.startsWith('/products')) fixtures.push({ method, route, status, request: body, response: data });
    return data;
  }

  function assertError(data, statusCode, message, route, extra = {}) {
    const { timestamp, ...body } = data;
    assert.equal(new Date(timestamp).toISOString(), timestamp);
    assert.deepEqual(body, { statusCode, message, path: route, requestId, ...extra });
  }

  try {
    let ready = false;
    for (let attempt = 0; attempt < 100 && api.exitCode === null; attempt++) {
      const response = await fetch(origin + "/health", { signal: AbortSignal.timeout(1000) })
        .catch(() => undefined);
      if (response?.ok) {
        await response.arrayBuffer();
        ready = true;
        break;
      }
      await delay(100);
    }
    assert.ok(ready, api.exitCode === null ? "API readiness timed out" : (await api).stderr);

    assertError(await request("GET", "/products", 401), 401, "Unauthorized", "/products");
    assertError(await request("GET", "/products", 401, { auth: "invalid.jwt.value" }),
      401, "Unauthorized", "/products");

    const credentials = { email: "resource@example.com", password: "FixturePassword123!" };
    await request("POST", "/auth/register", 201, { body: { name: "Fixture User", ...credentials } });
    ({ accessToken: token } = await request("POST", "/auth/login", 200, { body: credentials }));
    assert.ok(token);

    const input = { name: "Fixture product", quantity: 3, score: 4.25, price: 12.375 };
    const invalid = { ...input, price: "12.375" };
    assert.deepEqual(createProductInputSchema.parse(input), input);
    assert.equal(createProductInputSchema.safeParse(invalid).success, false);
    assert.equal(updateProductInputSchema.safeParse({ price: invalid.price }).success, false);

    const validation = await request("POST", "/products", 400, { body: invalid });
    assertError(validation, 400, "Validation failed", "/products", { errors: [{
      code: "invalid_type", expected: "number", received: "string",
      path: ["price"], message: "Expected number, received string",
    }] });

    const created = await request("POST", "/products", 201, { body: input });
    const { id, createdAt, updatedAt } = created;
    assert.match(id, /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
    assert.equal(new Date(createdAt).toISOString(), createdAt);
    assert.equal(new Date(updatedAt).toISOString(), updatedAt);
    assert.deepEqual(created, { ...input, id, price: "12.375", createdAt, updatedAt });
    assert.deepEqual(productWireRecordSchema.parse(created), created);
    assert.equal(productWireRecordSchema.safeParse({ ...created, price: input.price }).success, false);
    assert.equal(productWireRecordSchema.safeParse({ ...created, createdAt: "invalid" }).success, false);
    const exact = "9007199254740993.123456789";
    assert.equal(productWireRecordSchema.parse({ ...created, price: exact }).price, exact);
    assert.equal(productWireRecordSchema.parse({ ...created, price: "1e-25" }).price, "1e-25");

    const route = `/products/${id}`;
    assert.deepEqual(await request("GET", "/products", 200), [created]);
    assert.deepEqual(await request("GET", route, 200), created);
    const updated = await request("PATCH", route, 200, { body: { quantity: 0, price: 0.125 } });
    assert.deepEqual(updated, { ...created, quantity: 0, price: "0.125", updatedAt: updated.updatedAt });
    assert.deepEqual(productWireRecordSchema.parse(updated), updated);
    const cases = provider === 'postgresql' ? [
      ['0', '0'], ['-12.375', '-12.375'], ['1e-30', '1e-30'], ['1e-31', '0'],
      ['5e-31', '1e-30'], ['-5e-31', '-1e-30'], [exact, exact],
      ['9'.repeat(35) + '.' + '9'.repeat(30), '9.' + '9'.repeat(64) + 'e+34'],
    ] : [[exact]];
    for (const [input, expected] of cases) {
      const seed = await execa(process.execPath, ['-e', `
        const { Prisma, PrismaClient } = require('@prisma/client');
        const db = new PrismaClient();
        db.product.update({ where: { id: process.argv[1] }, data: { price: new Prisma.Decimal(process.argv[2]) } })
          .then(({ price }) => console.log(price.toString())).finally(() => db.$disconnect());
      `, id, input], { cwd: apiDir });
      const stored = await request("GET", route, 200);
      assert.equal(stored.price, seed.stdout);
      if (expected !== undefined) assert.equal(stored.price, expected);
      assert.equal(productWireRecordSchema.parse(stored).price, stored.price);
      const partial = await request("PATCH", route, 200, { body: { score: -0.125 } });
      assert.equal(partial.price, stored.price);
      assert.equal(partial.score, -0.125);
      assert.equal(partial.quantity, 0);
      console.log(`[smoke:resource] ${provider} seed ${input} stored as ${stored.price}; unrelated PATCH retained it`);
    }
    assert.deepEqual(await request("DELETE", route, 200), { message: "Product deleted successfully" });
    assertError(await request("GET", route, 404), 404, "Product not found", route,
      { error: "Not Found" });
    if (process.env.STACKFORGE_HTTP_FIXTURES) {
      await fs.outputJson(process.env.STACKFORGE_HTTP_FIXTURES, fixtures, { spaces: 2 });
    }
    console.log("[smoke:resource] HTTP CRUD, errors, and wire schemas passed");
    if (process.env.STACKFORGE_AUTHORIZATION_SMOKE === "1") {
      const { verifyUserAuthorization } = await import("./smoke-user-authorization.mjs");
      await verifyUserAuthorization(origin, apiDir, preset);
    }
  } finally {
    api.kill();
    const result = await api;
    if (result.exitCode && !result.isCanceled) console.error(result.stderr);
  }
}
