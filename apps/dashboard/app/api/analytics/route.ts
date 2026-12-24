import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase-server';

async function requireStaffAndWorkerConfig() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { error: NextResponse.json({ error: 'Supabase chưa cấu hình' }, { status: 503 }) };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const workerUrl = process.env.WEBHOOK_WORKER_URL?.replace(/\/+$/, '');
  const adminSecret = process.env.WEBHOOK_ADMIN_API_SECRET;
  if (!workerUrl || !adminSecret) {
    return {
      error: NextResponse.json(
        { error: 'Thiếu WEBHOOK_WORKER_URL hoặc WEBHOOK_ADMIN_API_SECRET trên server' },
        { status: 503 },
      ),
    };
  }

  return { workerUrl, adminSecret };
}

export async function GET() {
  const ctx = await requireStaffAndWorkerConfig();
  if ('error' in ctx) return ctx.error;

  const res = await fetch(`${ctx.workerUrl}/api/analytics/overview`, {
    headers: { Authorization: `Bearer ${ctx.adminSecret}` },
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({ ok: false }));
  return NextResponse.json(data, { status: res.status });
}

export async function POST() {
  const ctx = await requireStaffAndWorkerConfig();
  if ('error' in ctx) return ctx.error;

  const res = await fetch(`${ctx.workerUrl}/api/analytics/ai-review`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ctx.adminSecret}` },
  });
  const data = await res.json().catch(() => ({ ok: false, error: 'Lỗi đọc phản hồi từ Worker' }));
  return NextResponse.json(data, { status: res.status });
}
