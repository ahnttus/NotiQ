import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redactMessagePii } from '../src/ai/analytics.ts';
import type { Env } from '../src/env.ts';
import worker from '../src/index.ts';
import { fetchMetaPageSummary } from '../src/meta/insights.ts';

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
  return {
    waitUntil() {},
    passThroughOnException() {},
  } as unknown as ExecutionContext;
}

test('redactMessagePii strips emails and phone numbers', () => {
  const input = 'Tên Tú, sdt 0374063435, mail nhattu19062006@gmail.com ở Đà Nẵng';
  const cleaned = redactMessagePii(input);
  assert.equal(cleaned.includes('0374063435'), false);
  assert.equal(cleaned.includes('nhattu19062006@gmail.com'), false);
  assert.match(cleaned, /\[PHONE\]/);
  assert.match(cleaned, /\[EMAIL\]/);
});

test('fetchMetaPageSummary returns structured unavailable reason on permission error', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        error: { message: '(#10) This endpoint requires pages_read_engagement', code: 10 },
      }),
      { status: 403 },
    )) as typeof fetch;

  try {
    const summary = await fetchMetaPageSummary(makeEnv());
    assert.equal(summary.available, false);
    assert.match(summary.reason || '', /pages_read_engagement/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('analytics endpoints enforce ADMIN_API_SECRET and return data when authorized', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('insights')) {
      return new Response(
        JSON.stringify({
          data: [
            { name: 'page_post_engagements', values: [{ value: 42 }] },
            { name: 'page_impressions_unique', values: [{ value: 310 }] },
          ],
        }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({ name: 'NotiQ Studio', followers_count: 120, fan_count: 115 }),
      { status: 200 },
    );
  }) as typeof fetch;

  try {
    const env = makeEnv();
    const ctx = makeCtx();

    const unauthGet = await worker.fetch(
      new Request('https://example.workers.dev/api/analytics/overview'),
      env,
      ctx,
    );
    assert.equal(unauthGet.status, 401);

    const unauthPost = await worker.fetch(
      new Request('https://example.workers.dev/api/analytics/ai-review', { method: 'POST' }),
      env,
      ctx,
    );
    assert.equal(unauthPost.status, 401);

    const okGet = await worker.fetch(
      new Request('https://example.workers.dev/api/analytics/overview', {
        headers: { Authorization: 'Bearer test_admin_secret' },
      }),
      env,
      ctx,
    );
    assert.equal(okGet.status, 200);
    const body = (await okGet.json()) as {
      ok: boolean;
      meta: { available: boolean; followersCount?: number; engagedUsers28d?: number };
    };
    assert.equal(body.ok, true);
    assert.equal(body.meta.available, true);
    assert.equal(body.meta.followersCount, 120);
    assert.equal(body.meta.engagedUsers28d, 42);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
