import { shouldEscalateByKeyword } from '../../../../packages/shared/src/index.ts';
import { generateGeminiReply } from '../ai/gemini.ts';
import { SupabaseRestClient } from '../db/supabase.ts';
import type { Env } from '../env.ts';
import {
  getBotSettings,
  getOrCreateConversation,
  getOrCreateCustomer,
  getRecentMessages,
  isDuplicateMessage,
  saveMessage,
} from '../services/conversation.ts';
import { handleGuidedFlow } from '../services/checkout-flow.ts';
import { createHandoff } from '../services/handoff.ts';
import { createOrderFromAiData } from '../services/order.ts';
import { getAllActiveProducts, getRelevantKnowledge } from '../services/product.ts';
import { log } from '../utils/logger.ts';
import { sendMessengerText } from './send-message.ts';

export interface MetaMessagingEvent {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    quick_reply?: { payload?: string };
  };
  postback?: {
    mid?: string;
    payload?: string;
    title?: string;
  };
}

export interface MetaWebhookPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    time?: number;
    messaging?: MetaMessagingEvent[];
  }>;
}

export interface NormalizedInboundMessage {
  pageId: string;
  psid: string;
  text: string;
  metaMessageId: string | null;
  type: 'message' | 'postback';
  payload?: string | null;
}

export function extractInboundMessages(payload: MetaWebhookPayload): NormalizedInboundMessage[] {
  if (payload.object !== 'page' || !Array.isArray(payload.entry)) {
    return [];
  }

  const results: NormalizedInboundMessage[] = [];

  for (const entry of payload.entry) {
    if (!Array.isArray(entry.messaging)) continue;
    for (const ev of entry.messaging) {
      const psid = ev.sender?.id;
      const pageId = ev.recipient?.id || entry.id;
      if (!psid || !pageId) continue;

      if (ev.message) {
        if (ev.message.is_echo) continue;
        const text = ev.message.text?.trim();
        if (!text) continue;
        results.push({
          pageId,
          psid,
          text,
          metaMessageId: ev.message.mid || null,
          type: 'message',
          payload: ev.message.quick_reply?.payload || null,
        });
      } else if (ev.postback) {
        const text = (ev.postback.title || ev.postback.payload || '').trim();
        if (!text) continue;
        results.push({
          pageId,
          psid,
          text,
          metaMessageId: ev.postback.mid || null,
          type: 'postback',
          payload: ev.postback.payload || null,
        });
      }
    }
  }

  return results;
}

export async function processInboundMessage(
  env: Env,
  msg: NormalizedInboundMessage,
): Promise<void> {
  const db = SupabaseRestClient.fromEnv(env);

  let customerId: string | null = null;
  let conversationId: string | null = null;
  let checkoutState: import('../../../../packages/shared/src/index.ts').CheckoutState | null = null;
  let recentMessages: Array<{ direction: 'inbound' | 'outbound'; text: string }> = [];

  if (db) {
    const duplicate = await isDuplicateMessage(db, msg.metaMessageId);
    if (duplicate) {
      log('info', 'webhook_duplicate_skipped', { metaMessageId: msg.metaMessageId });
      return;
    }

    const customer = await getOrCreateCustomer(db, msg.pageId, msg.psid);
    customerId = customer?.id || null;
    const conversation = customer ? await getOrCreateConversation(db, customer.id) : null;

    if (conversation) {
      conversationId = conversation.id;
      checkoutState = conversation.checkout_state ?? null;
      await saveMessage(db, conversation.id, 'inbound', msg.text, msg.metaMessageId);

      if (conversation.status === 'human_active') {
        log('info', 'bot_paused_human_active', { conversationId: conversation.id });
        return;
      }

      recentMessages = await getRecentMessages(db, conversation.id, 10);
    }
  }

  const settings = await getBotSettings(db);
  if (settings && !settings.enabled) {
    log('info', 'bot_disabled_globally');
    return;
  }

  if (shouldEscalateByKeyword(msg.text)) {
    const handoffReply =
      'Mình đã chuyển yêu cầu của bạn cho nhân viên hỗ trợ. Nhân viên sẽ phản hồi bạn sớm nhất có thể nhé!';
    const sent = await sendMessengerText(env, msg.pageId, msg.psid, handoffReply);
    if (db && conversationId) {
      await createHandoff(db, conversationId, 'Khách hàng yêu cầu hoặc nhắc từ khóa cần nhân viên');
      if (sent.ok) {
        await saveMessage(db, conversationId, 'outbound', handoffReply, sent.messageId);
      }
    }
    return;
  }

  const [allProducts, knowledge] = await Promise.all([
    getAllActiveProducts(db),
    getRelevantKnowledge(db, msg.text),
  ]);

  const handledByGuidedFlow = await handleGuidedFlow({
    env,
    db,
    conversationId,
    customerId,
    checkoutState,
    pageId: msg.pageId,
    psid: msg.psid,
    text: msg.text,
    payload: msg.payload || null,
    products: allProducts,
    knowledge,
  });
  if (handledByGuidedFlow) {
    return;
  }

  const reply = await generateGeminiReply(env, {
    customerMessage: msg.text,
    recentMessages,
    products: allProducts.slice(0, 20),
    knowledge,
    systemPrompt: settings?.system_prompt,
    model: settings?.model,
    maxReplyChars: settings?.max_reply_chars,
  });

  let finalReplyText = reply.text;
  if (reply.orderData && db) {
    const orderResult = await createOrderFromAiData(db, {
      conversationId,
      customerId,
      products: allProducts,
      orderData: reply.orderData,
    });
    if (orderResult.ok && orderResult.order) {
      const o = orderResult.order;
      const itemsSummary = o.items.map((it) => `${it.name} x${it.quantity}`).join(', ');
      log('info', 'order_created', { orderCode: o.order_code, totalAmount: o.total_amount });
      const thankYouHeader = `Cảm ơn ${o.customer_name} đã đặt hàng!`;
      const baseText = reply.text.toLowerCase().includes('cảm ơn')
        ? reply.text
        : `${thankYouHeader} ${reply.text}`;
      finalReplyText = `${baseText}\n\nMã đơn hàng: ${o.order_code}\nSản phẩm: ${itemsSummary}\nTổng tạm tính: ${Number(o.total_amount).toLocaleString('vi-VN')} ${o.currency}\nThanh toán: ${o.payment_method}\nNhân viên sẽ sớm soạn đơn và liên hệ xác nhận nhé!`;
    } else {
      log('warn', 'order_create_rejected', { reason: orderResult.error });
      finalReplyText =
        'Mình chưa tạo được đơn tự động do thông tin sản phẩm chưa khớp hoàn toàn với kho. Bạn giúp mình xác nhận lại đúng tên sản phẩm và số lượng, hoặc chờ nhân viên hỗ trợ nhé!';
    }
  }

  const sent = await sendMessengerText(env, msg.pageId, msg.psid, finalReplyText);
  if (sent.ok) {
    log('info', 'meta_send_ok', { messageId: sent.messageId });
  }

  if (db && conversationId) {
    if (sent.ok) {
      await saveMessage(db, conversationId, 'outbound', finalReplyText, sent.messageId);
    }
    if (reply.needsHandoff) {
      await createHandoff(db, conversationId, 'Gemini đề xuất chuyển nhân viên');
    }
  }
}
