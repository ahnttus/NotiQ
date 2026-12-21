import type { SupabaseRestClient } from '../db/supabase.ts';

export async function createHandoff(
  db: SupabaseRestClient,
  conversationId: string,
  reason: string,
): Promise<void> {
  await db.request('handoffs', {
    method: 'POST',
    body: JSON.stringify({
      conversation_id: conversationId,
      reason,
      status: 'open',
    }),
  });

  await db.request(`conversations?id=eq.${encodeURIComponent(conversationId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'human_active' }),
  });

  await db.request('audit_logs', {
    method: 'POST',
    body: JSON.stringify({
      action: 'handoff_created',
      metadata: { conversation_id: conversationId, reason },
    }),
  });
}
