import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { open } from '../src/db.js';
import { createApp } from '../src/app.js';

let db, server, base;

before(async () => {
  db = open(':memory:');
  const dir = fileURLToPath(new URL('../migrations/', import.meta.url));
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.up.sql')).sort()) {
    db.exec(readFileSync(join(dir, f), 'utf8'));
  }
  server = createApp(db, {
    version: 'test',
    env: 'test',
    baseUrl: 'http://short.test',
    adminToken: 'test-token',
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});

const request = (path, init) => fetch(`${base}${path}`, init);
const post = (body) => request('/links', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});
const setExpiry = (enabled, token = 'test-token') => request('/admin/flags/expiry', {
  method: 'PUT',
  headers: { 'content-type': 'application/json', 'x-admin-token': token },
  body: JSON.stringify({ enabled }),
});

test('expiry is off by default and ignores expiresInSeconds', async () => {
  const version = await (await request('/version')).json();
  assert.equal(version.flags.expiry, false);

  const created = await post({ url: 'https://example.com/off', expiresInSeconds: -1 });
  const link = await created.json();
  assert.equal(created.status, 201);
  assert.equal(link.expiresAt, null);
  const detail = await (await request(`/links/${link.code}`)).json();
  assert.equal(detail.expiresAt, null);
  const list = await (await request('/links')).json();
  assert.equal(list[0].expiresAt, null);
});

test('expiry flag is authenticated and enabled durations must be positive integers', async () => {
  assert.equal((await setExpiry(true, 'wrong-token')).status, 401);
  assert.equal((await request('/admin/flags/expiry', { method: 'PUT' })).status, 401);
  assert.equal((await setExpiry(true)).status, 200);

  for (const expiresInSeconds of [0, -1, 1.5, '2', null]) {
    const response = await post({ url: 'https://example.com/invalid', expiresInSeconds });
    assert.equal(response.status, 400);
  }

  const created = await post({ url: 'https://example.com/valid', expiresInSeconds: 30 });
  const link = await created.json();
  assert.equal(created.status, 201);
  assert.equal(Date.parse(link.expiresAt) > Date.now(), true);
});

test('expired links return 410 without incrementing hits', async () => {
  await setExpiry(true);
  const created = await post({ url: 'https://example.com/short-lived', expiresInSeconds: 1 });
  const link = await created.json();
  await new Promise((resolve) => setTimeout(resolve, 1100));

  const response = await request(`/r/${link.code}`, { redirect: 'manual' });
  assert.equal(response.status, 410);
  assert.deepEqual(await response.json(), { error: 'expired' });
  const detail = await (await request(`/links/${link.code}`)).json();
  assert.equal(detail.hits, 0);
});
