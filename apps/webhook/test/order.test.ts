import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseOrderDataBlock } from '../src/ai/gemini.ts';
import type { SupabaseRestClient } from '../src/db/supabase.ts';
import { createOrderFromAiData, matchProductByName } from '../src/services/order.ts';

const MOCK_PRODUCTS = [
  {
    id: 'p-1',
    name: 'Gói Cơ Bản',
    description: 'Mẫu',
    price: 199000,
    currency: 'VND',
    stock_status: 'in_stock' as const,
    is_active: true,
  },
  {
    id: 'p-2',
    name: 'Gói Nâng Cao',
    description: 'Mẫu',
    price: 499000,
    currency: 'VND',
    stock_status: 'in_stock' as const,
    is_active: true,
  },
];

test('parseOrderDataBlock extracts valid order and strips hidden block', () => {
  const raw =
    'Mình đã ghi nhận thông tin đơn hàng của bạn!\n[ORDER_DATA]{"customer_name":"Nguyễn Văn A","customer_phone":"0901234567","customer_email":"a@example.com","shipping_address":"123 Lê Lợi, Q1, TP.HCM","payment_method":"Cập nhật sau","note":"Giao giờ hành chính","items":[{"name":"Gói Cơ Bản","quantity":2}]}[/ORDER_DATA]';
  const { cleanText, orderData } = parseOrderDataBlock(raw);

  assert.equal(cleanText, 'Mình đã ghi nhận thông tin đơn hàng của bạn!');
  assert.ok(orderData);
  assert.equal(orderData.customer_name, 'Nguyễn Văn A');
  assert.equal(orderData.customer_phone, '0901234567');
  assert.equal(orderData.customer_email, 'a@example.com');
  assert.equal(orderData.payment_method, 'Cập nhật sau');
  assert.equal(orderData.items[0].quantity, 2);
});

test('parseOrderDataBlock rejects missing phone/email or zero quantity', () => {
  const badEmail =
    'Ok [ORDER_DATA]{"customer_name":"A","customer_phone":"0901234567","customer_email":"not-email","shipping_address":"HN","items":[{"name":"Gói Cơ Bản","quantity":1}]}[/ORDER_DATA]';
  assert.equal(parseOrderDataBlock(badEmail).orderData, null);
  assert.equal(parseOrderDataBlock(badEmail).cleanText, 'Ok');

  const badPhone =
    'Ok [ORDER_DATA]{"customer_name":"A","customer_phone":"123","customer_email":"a@b.com","shipping_address":"HN","items":[{"name":"Gói Cơ Bản","quantity":1}]}[/ORDER_DATA]';
  assert.equal(parseOrderDataBlock(badPhone).orderData, null);

  const zeroQty =
    'Ok [ORDER_DATA]{"customer_name":"A","customer_phone":"0901234567","customer_email":"a@b.com","shipping_address":"HN","items":[{"name":"Gói Cơ Bản","quantity":0}]}[/ORDER_DATA]';
  assert.equal(parseOrderDataBlock(zeroQty).orderData, null);

  const unclosed = 'Cảm ơn bạn!\n[ORDER_DATA]{"customer_name":"A"';
  assert.deepEqual(parseOrderDataBlock(unclosed), {
    cleanText: 'Cảm ơn bạn!',
    orderData: null,
  });
});

test('createOrderFromAiData calculates total strictly from verified DB products', async () => {
  const calls: Array<{ path: string; body: Record<string, unknown> }> = [];
  const fakeDb = {
    async request(path: string, init?: RequestInit) {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      calls.push({ path, body });
      if (path === 'orders') {
        return [{ id: 'ord-1', ...body }];
      }
      return [];
    },
  } as unknown as SupabaseRestClient;

  assert.equal(matchProductByName('gói cơ bản', MOCK_PRODUCTS)?.id, 'p-1');

  const res = await createOrderFromAiData(fakeDb, {
    conversationId: 'conv-1',
    customerId: 'cust-1',
    products: MOCK_PRODUCTS,
    orderData: {
      customer_name: 'Trần Thị B',
      customer_phone: '0912345678',
      customer_email: 'b@example.com',
      shipping_address: '45 Nguyễn Huệ, Đà Nẵng',
      payment_method: 'Cập nhật sau',
      note: '',
      items: [
        { name: 'Gói Cơ Bản', quantity: 2 },
        { name: 'Gói Nâng Cao', quantity: 1 },
      ],
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.order?.total_amount, 199000 * 2 + 499000);
  assert.equal(res.order?.payment_method, 'Cập nhật sau');
  assert.equal(res.order?.status, 'pending');
  assert.match(res.order?.order_code || '', /^NQ-\d{6}-[A-Z0-9]{4}$/);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].path, 'audit_logs');
});

test('createOrderFromAiData rejects unknown products', async () => {
  const fakeDb = {
    async request() {
      throw new Error('Should not write to DB for unknown product');
    },
  } as unknown as SupabaseRestClient;

  const res = await createOrderFromAiData(fakeDb, {
    conversationId: 'conv-1',
    customerId: 'cust-1',
    products: MOCK_PRODUCTS,
    orderData: {
      customer_name: 'Test',
      customer_phone: '0912345678',
      customer_email: 't@example.com',
      shipping_address: 'HCM',
      payment_method: 'Cập nhật sau',
      note: '',
      items: [{ name: 'Sản phẩm không tồn tại', quantity: 1 }],
    },
  });

  assert.equal(res.ok, false);
  assert.match(res.error || '', /Sản phẩm không tồn tại/);
});
