import type {
  BotSettingsRecord,
  CheckoutState,
  ConversationRecord,
  CustomerRecord,
  MessageDirection,
  MessageRecord,
} from '../../../../packages/shared/src/index.ts';
import type { SupabaseRestClient } from '../db/supabase.ts';

export async function getOrCreateCustomer(
  db: SupabaseRestClient,
  pageId: string,
  psid: string,
): Promise<CustomerRecord | null> {
  const existing = await db.request<CustomerRecord[]>(
    `customers?select=*&page_id=eq.${encodeURIComponent(pageId)}&psid=eq.${encodeURIComponent(psid)}&limit=1`,
  );
  if (existing && existing.length > 0) return existing[0];

  const created = await db.request<CustomerRecord[]>('customers', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ page_id: pageId, psid }),
  });
  return created?.[0] || null;
}

export async function getOrCreateConversation(
  db: SupabaseRestClient,
  customerId: string,
): Promise<ConversationRecord | null> {
  const existing = await db.request<ConversationRecord[]>(
    `conversations?select=*&customer_id=eq.${encodeURIComponent(customerId)}&status=neq.closed&order=last_message_at.desc&limit=1`,
  );
  if (existing && existing.length > 0) return existing[0];

  const created = await db.request<ConversationRecord[]>('conversations', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ customer_id: customerId, status: 'bot_active' }),
  });
  return created?.[0] || null;
}

export async function isDuplicateMessage(
  db: SupabaseRestClient,
  metaMessageId: string | null,
): Promise<boolean> {
  if (!metaMessageId) return false;
  const rows = await db.request<Array<{ id: string }>>(
    `messages?select=id&meta_message_id=eq.${encodeURIComponent(metaMessageId)}&limit=1`,
  );
  return Boolean(rows && rows.length > 0);
}

export async function saveMessage(
  db: SupabaseRestClient,
  conversationId: string,
  direction: MessageDirection,
  text: string,
  metaMessageId?: string | null,
): Promise<MessageRecord | null> {
  const rows = await db.request<MessageRecord[]>('messages', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      conversation_id: conversationId,
      direction,
      text,
      meta_message_id: metaMessageId || null,
    }),
  });

  await db.request(`conversations?id=eq.${encodeURIComponent(conversationId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ last_message_at: new Date().toISOString() }),
  });

  return rows?.[0] || null;
}

export async function getRecentMessages(
  db: SupabaseRestClient,
  conversationId: string,
  limit = 6,
): Promise<Array<{ direction: MessageDirection; text: string }>> {
  const rows =
    (await db.request<Array<{ direction: MessageDirection; text: string }>>(
      `messages?select=direction,text&conversation_id=eq.${encodeURIComponent(conversationId)}&order=created_at.desc&limit=${limit}`,
    )) || [];
  return rows.reverse();
}

export async function getBotSettings(db: SupabaseRestClient | null): Promise<BotSettingsRecord | null> {
  if (!db) return null;
  const rows = await db.request<BotSettingsRecord[]>(
    'bot_settings?select=id,enabled,model,system_prompt,max_reply_chars&id=eq.1&limit=1',
  );
  return rows?.[0] || null;
}

export async function setCheckoutState(
  db: SupabaseRestClient | null,
  conversationId: string | null,
  state: CheckoutState | null,
): Promise<void> {
  if (!db || !conversationId) return;
  await db.request(`conversations?id=eq.${encodeURIComponent(conversationId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ checkout_state: state }),
  });
}
