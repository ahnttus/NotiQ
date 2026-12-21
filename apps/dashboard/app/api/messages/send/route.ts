import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const workerUrl = process.env.WEBHOOK_WORKER_URL?.replace(/\/+$/, '');
  const adminSecret = process.env.WEBHOOK_ADMIN_API_SECRET;
  if (!workerUrl || !adminSecret) {
    return NextResponse.json(
      { error: 'Missing WEBHOOK_WORKER_URL or WEBHOOK_ADMIN_API_SECRET on server' },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    conversationId?: string;
    recipientPsid?: string;
    pageId?: string;
    text?: string;
  } | null;

  if (!body?.conversationId || !body.recipientPsid || !body.text?.trim()) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  const workerRes = await fetch(`${workerUrl}/api/messages/send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminSecret}`,
    },
    body: JSON.stringify({
      pageId: body.pageId,
      recipientPsid: body.recipientPsid,
      text: body.text.trim(),
    }),
  });

  const data = (await workerRes.json().catch(() => ({}))) as {
    ok?: boolean;
    messageId?: string;
    error?: string;
  };

  if (!workerRes.ok || !data.ok) {
    return NextResponse.json({ error: data.error || 'Failed to send reply' }, { status: 502 });
  }

  await supabase.from('messages').insert({
    conversation_id: body.conversationId,
    direction: 'outbound',
    text: body.text.trim(),
    meta_message_id: data.messageId || null,
  });

  await supabase.from('audit_logs').insert({
    actor_id: user.id,
    action: 'human_reply_sent',
    metadata: { conversation_id: body.conversationId },
  });

  return NextResponse.json({ ok: true, messageId: data.messageId });
}
