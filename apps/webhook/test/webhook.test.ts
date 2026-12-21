import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isWithin24HourWindow,
  shouldEscalateByKeyword,
  truncateMessengerText,
} from '../../../packages/shared/src/index.ts';
import { buildGroundedContext } from '../src/ai/gemini.ts';
import { SupabaseRestClient } from '../src/db/supabase.ts';
import {
  verifyMetaSignature,
  verifyWebhookChallenge,
} from '../src/meta/verify-signature.ts';
import { extractInboundMessages } from '../src/meta/webhook-handler.ts';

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

test('verifyWebhookChallenge accepts valid subscribe request', () => {
  const url = new URL(
    'https://example.workers.dev/webhook?hub.mode=subscribe&hub.verify_token=secret123&hub.challenge=987654',
  );
  const res = verifyWebhookChallenge(url, 'secret123');
  assert.deepEqual(res, { status: 200, body: '987654' });
});

test('verifyWebhookChallenge rejects wrong token or mode', () => {
  const wrongToken = new URL(
    'https://example.workers.dev/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=987654',
  );
  assert.equal(verifyWebhookChallenge(wrongToken, 'secret123').status, 403);

  const wrongMode = new URL(
    'https://example.workers.dev/webhook?hub.mode=unsubscribe&hub.verify_token=secret123&hub.challenge=987654',
  );
  assert.equal(verifyWebhookChallenge(wrongMode, 'secret123').status, 403);
});

test('verifyMetaSignature validates HMAC-SHA256 signature and rejects tampering', async () => {
  const body = JSON.stringify({ object: 'page', entry: [] });
  const secret = 'app_secret_test';
  const validSig = await signBody(body, secret);

  assert.equal(await verifyMetaSignature(body, validSig, secret), true);
  assert.equal(await verifyMetaSignature(body + ' ', validSig, secret), false);
  assert.equal(await verifyMetaSignature(body, 'sha256=deadbeef', secret), false);
  assert.equal(await verifyMetaSignature(body, null, secret), false);
});

test('extractInboundMessages skips echo and extracts messages and postbacks', () => {
  const messages = extractInboundMessages({
    object: 'page',
    entry: [
      {
        id: 'PAGE_1',
        messaging: [
          {
            sender: { id: 'USER_1' },
            recipient: { id: 'PAGE_1' },
            message: { mid: 'm_1', text: 'Giá bao nhiêu?' },
          },
          {
            sender: { id: 'PAGE_1' },
            recipient: { id: 'USER_1' },
            message: { mid: 'm_echo', text: 'Bot reply', is_echo: true },
          },
          {
            sender: { id: 'USER_2' },
            recipient: { id: 'PAGE_1' },
            postback: { mid: 'p_1', title: 'Xem bảng giá', payload: 'PRICING' },
          },
        ],
      },
    ],
  });

  assert.equal(messages.length, 2);
  assert.equal(messages[0].psid, 'USER_1');
  assert.equal(messages[0].text, 'Giá bao nhiêu?');
  assert.equal(messages[1].type, 'postback');
  assert.equal(messages[1].text, 'Xem bảng giá');
});

test('shared helpers: escalation keywords, truncation, and 24h window', () => {
  assert.equal(shouldEscalateByKeyword('Cho tôi gặp nhân viên nhé'), true);
  assert.equal(shouldEscalateByKeyword('Shop mở cửa mấy giờ?'), false);

  assert.equal(truncateMessengerText('abcdef', 5), 'abcd…');
  assert.equal(truncateMessengerText('hi', 10), 'hi');

  const now = Date.parse('2026-01-02T12:00:00Z');
  assert.equal(isWithin24HourWindow('2026-01-02T01:00:00Z', now), true);
  assert.equal(isWithin24HourWindow('2026-01-01T11:59:59Z', now), false);
});

test('buildGroundedContext includes verified products and knowledge tags', () => {
  const ctx = buildGroundedContext(
    [
      {
        id: '1',
        name: 'Gói Cơ Bản',
        description: 'Mô tả mẫu',
        price: 199000,
        currency: 'VND',
        stock_status: 'in_stock',
        is_active: true,
      },
    ],
    [
      {
        id: '2',
        title: 'Đổi trả',
        content: '7 ngày',
        category: 'policy',
        is_active: true,
      },
    ],
  );
  assert.match(ctx, /<verified_products>/);
  assert.match(ctx, /Gói Cơ Bản/);
  assert.match(ctx, /<verified_knowledge_base>/);
  assert.match(ctx, /Đổi trả/);
});

test('SupabaseRestClient omits Authorization header for sb_secret_ keys and keeps it for legacy JWT', async () => {
  const originalFetch = globalThis.fetch;
  const capturedHeaders: Array<Record<string, string>> = [];
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    capturedHeaders.push((init?.headers as Record<string, string>) || {});
    return new Response(JSON.stringify([]), { status: 200 });
  }) as typeof fetch;

  try {
    const secretClient = new SupabaseRestClient('https://demo.supabase.co', 'sb_secret_test123');
    await secretClient.request('products?select=*');
    assert.equal(capturedHeaders[0].apikey, 'sb_secret_test123');
    assert.equal(capturedHeaders[0].Authorization, undefined);

    const jwtClient = new SupabaseRestClient('https://demo.supabase.co', 'eyJhbGciOiJIUzI1NiJ9.test');
    await jwtClient.request('products?select=*');
    assert.equal(capturedHeaders[1].apikey, 'eyJhbGciOiJIUzI1NiJ9.test');
    assert.equal(capturedHeaders[1].Authorization, 'Bearer eyJhbGciOiJIUzI1NiJ9.test');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('SupabaseRestClient normalizes trailing slash and /rest/v1 suffix', async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    calledUrls.push(String(input));
    return new Response(JSON.stringify([]), { status: 200 });
  }) as typeof fetch;

  try {
    const c1 = new SupabaseRestClient('https://demo.supabase.co/', 'key');
    await c1.request('products?select=*');
    const c2 = new SupabaseRestClient('https://demo.supabase.co/rest/v1/', 'key');
    await c2.request('products?select=*');

    assert.equal(calledUrls[0], 'https://demo.supabase.co/rest/v1/products?select=*');
    assert.equal(calledUrls[1], 'https://demo.supabase.co/rest/v1/products?select=*');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('SupabaseRestClient handles 201 empty response body without crashing', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('', { status: 201 })) as typeof fetch;

  try {
    const client = new SupabaseRestClient('https://demo.supabase.co', 'sb_secret_test');
    const result = await client.request('audit_logs', {
      method: 'POST',
      body: JSON.stringify({ action: 'test' }),
    });
    assert.equal(result, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
