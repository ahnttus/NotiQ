import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CheckoutState } from '../../../packages/shared/src/index.ts';
import type { SupabaseRestClient } from '../src/db/supabase.ts';
import type { Env } from '../src/env.ts';
import { handleGuidedFlow } from '../src/services/checkout-flow.ts';

function makeEnv(): Env {
  return {
    META_APP_SECRET: 'sec',
    META_VERIFY_TOKEN: 'tok',
    META_PAGE_ACCESS_TOKEN: 'page_tok',
    META_PAGE_ID: 'PAGE_1',
    META_GRAPH_API_VERSION: 'v21.0',
  };
}

const PRODUCTS = [
  {
    id: 'p-1',
    name: 'Combo Basic',
    description: 'Áo thun 2hand tuyển chọn',
    image_url: 'https://example.com/combo.jpg',
    price: 130000,
    currency: 'VND',
    stock_status: 'in_stock' as const,
    is_active: true,
  },
];

test('guided flow sends welcome buttons, product detail, and completes step-by-step checkout', async () => {
  const originalFetch = globalThis.fetch;
  const sentPayloads: Array<Record<string, unknown>> = [];

  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    sentPayloads.push(body);
    return new Response(JSON.stringify({ message_id: `mid.${sentPayloads.length}` }), { status: 200 });
  }) as typeof fetch;

  let currentState: CheckoutState | null = null;
  let createdOrder: Record<string, unknown> | null = null;

  const fakeDb = {
    async request(path: string, init?: RequestInit) {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      if (path.startsWith('conversations?')) {
        if ('checkout_state' in body) {
          currentState = (body.checkout_state as CheckoutState | null) ?? null;
        }
        return null;
      }
      if (path === 'orders') {
        createdOrder = { id: 'ord-99', ...body };
        return [createdOrder];
      }
      if (path === 'messages') {
        return [{ id: 'msg-1', ...body }];
      }
      return null;
    },
  } as unknown as SupabaseRestClient;

  try {
    const base = {
      env: makeEnv(),
      db: fakeDb,
      conversationId: 'conv-1',
      customerId: 'cust-1',
      pageId: 'PAGE_1',
      psid: 'USER_1',
      products: PRODUCTS,
      knowledge: [],
    };

    // 1. Welcome menu
    assert.equal(
      await handleGuidedFlow({ ...base, checkoutState: currentState, text: 'menu', payload: null }),
      true,
    );
    const welcomeMsg = sentPayloads[sentPayloads.length - 1]?.message as {
      attachment?: { payload?: { buttons?: Array<{ title: string }> } };
    };
    assert.equal(welcomeMsg.attachment?.payload?.buttons?.length, 3);

    // 2. Click BUY:p-1 -> asks for name
    assert.equal(
      await handleGuidedFlow({
        ...base,
        checkoutState: currentState,
        text: 'Mua ngay',
        payload: 'BUY:p-1',
      }),
      true,
    );
    assert.equal((currentState as CheckoutState | null)?.step, 'name');

    // 3. Name -> Phone -> Email -> Address -> Payment -> Confirm
    await handleGuidedFlow({ ...base, checkoutState: currentState, text: 'Lam Trúc', payload: null });
    assert.equal((currentState as CheckoutState | null)?.step, 'phone');

    await handleGuidedFlow({ ...base, checkoutState: currentState, text: '+84915844180', payload: null });
    assert.equal((currentState as CheckoutState | null)?.step, 'email');

    await handleGuidedFlow({
      ...base,
      checkoutState: currentState,
      text: 'lamtruc@gmail.com',
      payload: null,
    });
    assert.equal((currentState as CheckoutState | null)?.step, 'address');

    await handleGuidedFlow({
      ...base,
      checkoutState: currentState,
      text: '36 Trần Văn Dư, Đà Nẵng',
      payload: null,
    });
    assert.equal((currentState as CheckoutState | null)?.step, 'payment');

    await handleGuidedFlow({ ...base, checkoutState: currentState, text: 'COD', payload: 'PAY:COD' });
    assert.equal((currentState as CheckoutState | null)?.step, 'confirm');

    await handleGuidedFlow({
      ...base,
      checkoutState: currentState,
      text: 'Xác nhận đơn',
      payload: 'CONFIRM_ORDER',
    });

    assert.equal(currentState, null);
    assert.ok(createdOrder);
    assert.equal((createdOrder as Record<string, unknown>).payment_method, 'COD');
    assert.equal((createdOrder as Record<string, unknown>).total_amount, 130000);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
