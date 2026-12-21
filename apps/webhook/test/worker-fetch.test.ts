import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../src/index.ts';
import type { Env } from '../src/env.ts';

function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    META_APP_SECRET: 'test_app_secret',
    META_VERIFY_TOKEN: 'test_verify_token',
    META_PAGE_ACCESS_TOKEN: 'test_page_token',
    META_PAGE_ID: '123456',
    META_GRAPH_API_VERSION: 'v21.0',
    ADMIN_API_SECRET: 'test_admin_secret',
    ...overrides,
  };
}

function makeCtx() {
  const pending: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(promise: Promise<unknown>) {
      pending.push(promise);
    },
    passThroughOnException() {},
  } as unknown as ExecutionContext;
  return { ctx, pending };
}

async function signBody(body: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(body)));
  return (
    'sha256=' +
    Array.from(sig)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  );
}

test('GET /health returns ok', async () => {
  const { ctx } = makeCtx();
  const res = await worker.fetch(new Request('https://example.workers.dev/health'), makeEnv(), ctx);
  assert.equal(res.status, 200);
  const data = (await res.json()) as { ok: boolean; service: string };
  assert.equal(data.ok, true);
  assert.equal(data.service, 'messenger-ai-webhook');
});

test('GET /webhook handles challenge verification', async () => {
  const { ctx } = makeCtx();
  const okUrl =
    'https://example.workers.dev/webhook?hub.mode=subscribe&hub.verify_token=test_verify_token&hub.challenge=abc123';
  const okRes = await worker.fetch(new Request(okUrl), makeEnv(), ctx);
  assert.equal(okRes.status, 200);
  assert.equal(await okRes.text(), 'abc123');

  const badUrl =
    'https://example.workers.dev/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc123';
  const badRes = await worker.fetch(new Request(badUrl), makeEnv(), ctx);
  assert.equal(badRes.status, 403);
});

test('POST /webhook rejects invalid signature and invalid JSON', async () => {
  const { ctx } = makeCtx();
  const body = JSON.stringify({ object: 'page', entry: [] });

  const badSigRes = await worker.fetch(
    new Request('https://example.workers.dev/webhook', {
      method: 'POST',
      headers: { 'X-Hub-Signature-256': 'sha256=0000' },
      body,
    }),
    makeEnv(),
    ctx,
  );
  assert.equal(badSigRes.status, 403);

  const badJson = '{not-json';
  const validSigForBadJson = await signBody(badJson, 'test_app_secret');
  const badJsonRes = await worker.fetch(
    new Request('https://example.workers.dev/webhook', {
      method: 'POST',
      headers: { 'X-Hub-Signature-256': validSigForBadJson },
      body: badJson,
    }),
    makeEnv(),
    ctx,
  );
  assert.equal(badJsonRes.status, 400);
});

test('POST /webhook accepts valid signed page event and ignores non-page', async () => {
  const originalFetch = globalThis.fetch;
  let metaCalls = 0;
  globalThis.fetch = (async () => {
    metaCalls += 1;
    return new Response(JSON.stringify({ message_id: 'mid.mock' }), { status: 200 });
  }) as typeof fetch;

  try {
    const env = makeEnv();
    const { ctx, pending } = makeCtx();

    const nonPageBody = JSON.stringify({ object: 'user', entry: [] });
    const nonPageRes = await worker.fetch(
      new Request('https://example.workers.dev/webhook', {
        method: 'POST',
        headers: { 'X-Hub-Signature-256': await signBody(nonPageBody, env.META_APP_SECRET) },
        body: nonPageBody,
      }),
      env,
      ctx,
    );
    assert.equal(nonPageRes.status, 200);
    assert.equal(await nonPageRes.text(), 'EVENT_IGNORED');

    const pageBody = JSON.stringify({
      object: 'page',
      entry: [
        {
          id: '123456',
          messaging: [
            {
              sender: { id: 'USER_99' },
              recipient: { id: '123456' },
              message: { mid: 'm_99', text: 'Xin chào' },
            },
          ],
        },
      ],
    });
    const pageRes = await worker.fetch(
      new Request('https://example.workers.dev/webhook', {
        method: 'POST',
        headers: { 'X-Hub-Signature-256': await signBody(pageBody, env.META_APP_SECRET) },
        body: pageBody,
      }),
      env,
      ctx,
    );
    assert.equal(pageRes.status, 200);
    assert.equal(await pageRes.text(), 'EVENT_RECEIVED');
    assert.equal(pending.length, 1);

    await Promise.all(pending);
    assert.equal(metaCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('POST /api/messages/send enforces ADMIN_API_SECRET and forwards valid reply', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    return new Response(JSON.stringify({ message_id: 'mid.human.1' }), { status: 200 });
  }) as typeof fetch;

  try {
    const env = makeEnv();
    const { ctx } = makeCtx();

    const unauthRes = await worker.fetch(
      new Request('https://example.workers.dev/api/messages/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientPsid: 'USER_1', text: 'Hi' }),
      }),
      env,
      ctx,
    );
    assert.equal(unauthRes.status, 401);

    const okRes = await worker.fetch(
      new Request('https://example.workers.dev/api/messages/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test_admin_secret',
        },
        body: JSON.stringify({ recipientPsid: 'USER_1', text: 'Chào bạn!' }),
      }),
      env,
      ctx,
    );
    assert.equal(okRes.status, 200);
    const data = (await okRes.json()) as { ok: boolean; messageId?: string };
    assert.equal(data.ok, true);
    assert.equal(data.messageId, 'mid.human.1');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('unknown path returns 404', async () => {
  const { ctx } = makeCtx();
  const res = await worker.fetch(new Request('https://example.workers.dev/nope'), makeEnv(), ctx);
  assert.equal(res.status, 404);
});
