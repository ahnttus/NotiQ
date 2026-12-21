import {
  generateOrderCode,
  type OrderItem,
  type OrderRecord,
  type ProductRecord,
} from '../../../../packages/shared/src/index.ts';
import type { SupabaseRestClient } from '../db/supabase.ts';

export interface ParsedOrderInput {
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  shipping_address: string;
  payment_method: string;
  note: string;
  items: Array<{ name: string; quantity: number }>;
}

export interface CreateOrderResult {
  ok: boolean;
  order?: OrderRecord;
  error?: string;
}

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function matchProductByName(
  name: string,
  products: ProductRecord[],
): ProductRecord | null {
  const target = normalizeName(name);
  if (!target) return null;

  const exact = products.find((p) => normalizeName(p.name) === target);
  if (exact) return exact;

  const partial = products.find((p) => {
    const prodName = normalizeName(p.name);
    return prodName.includes(target) || target.includes(prodName);
  });
  return partial || null;
}

export async function createOrderFromAiData(
  db: SupabaseRestClient,
  params: {
    conversationId: string | null;
    customerId: string | null;
    products: ProductRecord[];
    orderData: ParsedOrderInput;
  },
): Promise<CreateOrderResult> {
  const verifiedItems: OrderItem[] = [];
  const unmatchedNames: string[] = [];

  for (const rawItem of params.orderData.items) {
    const matched = matchProductByName(rawItem.name, params.products);
    if (!matched) {
      unmatchedNames.push(rawItem.name);
      continue;
    }
    verifiedItems.push({
      product_id: matched.id,
      name: matched.name,
      quantity: rawItem.quantity,
      unit_price: Number(matched.price) || 0,
    });
  }

  if (verifiedItems.length === 0 || unmatchedNames.length > 0) {
    return {
      ok: false,
      error: `Không tìm thấy sản phẩm hợp lệ trong kho: ${unmatchedNames.join(', ') || 'trống'}`,
    };
  }

  const totalAmount = verifiedItems.reduce(
    (sum, item) => sum + item.unit_price * item.quantity,
    0,
  );
  const orderCode = generateOrderCode();
  const paymentMethod = params.orderData.payment_method.trim() || 'Cập nhật sau';

  const rows = await db.request<OrderRecord[]>('orders', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      order_code: orderCode,
      conversation_id: params.conversationId,
      customer_id: params.customerId,
      customer_name: params.orderData.customer_name,
      customer_phone: params.orderData.customer_phone,
      customer_email: params.orderData.customer_email,
      shipping_address: params.orderData.shipping_address,
      payment_method: paymentMethod,
      items: verifiedItems,
      total_amount: totalAmount,
      currency: 'VND',
      note: params.orderData.note || null,
      status: 'pending',
    }),
  });

  const order = rows?.[0];
  if (!order) {
    return { ok: false, error: 'Không thể lưu đơn hàng vào cơ sở dữ liệu.' };
  }

  await db.request('audit_logs', {
    method: 'POST',
    body: JSON.stringify({
      action: 'order_created_by_bot',
      metadata: {
        order_id: order.id,
        order_code: order.order_code,
        total_amount: totalAmount,
        conversation_id: params.conversationId,
      },
    }),
  });

  return { ok: true, order };
}
