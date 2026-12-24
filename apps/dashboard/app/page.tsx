import Link from 'next/link';
import { DashboardShell } from '@/components/DashboardShell';
import { Icon } from '@/components/Icons';
import { OverviewShowcase, type OverviewStats } from '@/components/OverviewShowcase';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export default async function OverviewPage() {
  const supabase = await createSupabaseServerClient();

  const stats: OverviewStats = {
    conversationCount: 0,
    messageCount: 0,
    productCount: 0,
    kbCount: 0,
    openHandoffs: 0,
    pendingOrders: 0,
    botEnabled: true,
    activeModel: 'gemini-3.5-flash-lite',
    sampleProducts: [],
  };

  if (supabase) {
    const [conv, msg, prod, kb, handoff, orders, settings] = await Promise.all([
      supabase.from('conversations').select('id', { count: 'exact', head: true }),
      supabase.from('messages').select('id', { count: 'exact', head: true }),
      supabase
        .from('products')
        .select('id, name, price, currency, description', { count: 'exact' })
        .eq('is_active', true)
        .order('name')
        .limit(4),
      supabase
        .from('knowledge_base')
        .select('id', { count: 'exact', head: true })
        .eq('is_active', true),
      supabase
        .from('handoffs')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'open'),
      supabase
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending'),
      supabase.from('bot_settings').select('enabled, model').eq('id', 1).maybeSingle(),
    ]);
    stats.conversationCount = conv.count ?? 0;
    stats.messageCount = msg.count ?? 0;
    stats.productCount = prod.count ?? 0;
    stats.sampleProducts = (prod.data as OverviewStats['sampleProducts']) || [];
    stats.kbCount = kb.count ?? 0;
    stats.openHandoffs = handoff.count ?? 0;
    stats.pendingOrders = orders.count ?? 0;
    stats.botEnabled = settings.data?.enabled ?? true;
    stats.activeModel = settings.data?.model || stats.activeModel;
  }

  return (
    <DashboardShell
      title="Tổng quan dự án"
      subtitle="Giới thiệu hệ thống NotiQ Studio, mục đích, cấu trúc sản phẩm, sứ mệnh và tình trạng vận hành thực tế."
      icon="home"
      actions={
        <>
          <Link href="/products" className="btn btn-primary">
            <Icon name="plus" size={16} />
            <span>Thêm sản phẩm</span>
          </Link>
          <Link href="/inbox" className="btn btn-secondary">
            <Icon name="inbox" size={16} />
            <span>Xem hộp thư</span>
          </Link>
        </>
      }
    >
      {!supabase && (
        <div className="notice">
          <Icon name="alert" size={17} />
          <span>
            Chưa cấu hình biến môi trường Supabase (<code className="code-inline">NEXT_PUBLIC_SUPABASE_URL</code>,{' '}
            <code className="code-inline">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>). Dữ liệu hiển thị đang chờ kết nối.
          </span>
        </div>
      )}

      <OverviewShowcase stats={stats} />
    </DashboardShell>
  );
}
