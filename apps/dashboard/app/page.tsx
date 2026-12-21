import Link from 'next/link';
import { DashboardShell } from '@/components/DashboardShell';
import { Icon } from '@/components/Icons';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export default async function OverviewPage() {
  const supabase = await createSupabaseServerClient();

  let conversationCount = 0;
  let messageCount = 0;
  let productCount = 0;
  let kbCount = 0;
  let openHandoffs = 0;
  let pendingOrders = 0;
  let botEnabled = true;
  let activeModel = 'gemini-3.5-flash-lite';

  if (supabase) {
    const [conv, msg, prod, kb, handoff, orders, settings] = await Promise.all([
      supabase.from('conversations').select('id', { count: 'exact', head: true }),
      supabase.from('messages').select('id', { count: 'exact', head: true }),
      supabase.from('products').select('id', { count: 'exact', head: true }).eq('is_active', true),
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
    conversationCount = conv.count ?? 0;
    messageCount = msg.count ?? 0;
    productCount = prod.count ?? 0;
    kbCount = kb.count ?? 0;
    openHandoffs = handoff.count ?? 0;
    pendingOrders = orders.count ?? 0;
    botEnabled = settings.data?.enabled ?? true;
    activeModel = settings.data?.model || activeModel;
  }

  return (
    <DashboardShell
      title="Tổng quan hệ thống"
      subtitle="Theo dõi hoạt động chatbot Messenger, dữ liệu AI và các yêu cầu cần nhân viên hỗ trợ."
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

      <div className="kpi-grid">
        <div className="kpi-card accent-primary">
          <div>
            <div className="kpi-label">Tổng hội thoại</div>
            <div className="kpi-value">{conversationCount}</div>
            <div className="kpi-meta">Khách đã nhắn qua Fanpage</div>
          </div>
          <div className="kpi-icon primary">
            <Icon name="message" size={20} />
          </div>
        </div>

        <div className="kpi-card accent-info">
          <div>
            <div className="kpi-label">Tổng tin nhắn</div>
            <div className="kpi-value">{messageCount}</div>
            <div className="kpi-meta">Cả khách gửi và bot/nhân viên trả lời</div>
          </div>
          <div className="kpi-icon info">
            <Icon name="activity" size={20} />
          </div>
        </div>

        <div className="kpi-card accent-warning">
          <div>
            <div className="kpi-label">Chờ nhân viên tiếp quản</div>
            <div className="kpi-value">{openHandoffs}</div>
            <div className="kpi-meta">
              {openHandoffs > 0 ? 'Cần kiểm tra trong hộp thư' : 'Không có yêu cầu tồn đọng'}
            </div>
          </div>
          <div className="kpi-icon warning">
            <Icon name="user" size={20} />
          </div>
        </div>

        <div className={`kpi-card ${botEnabled ? 'accent-success' : 'accent-danger'}`}>
          <div>
            <div className="kpi-label">Trạng thái trợ lý AI</div>
            <div style={{ marginTop: 4 }}>
              <span className={`badge ${botEnabled ? 'badge-green' : 'badge-red'}`}>
                {botEnabled ? 'Đang bật tự động' : 'Đang tạm dừng'}
              </span>
            </div>
            <div className="kpi-meta">Model: {activeModel}</div>
          </div>
          <div className={`kpi-icon ${botEnabled ? 'success' : 'danger'}`}>
            <Icon name="bot" size={20} />
          </div>
        </div>
      </div>

      <div className="two-col-grid">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Icon name="sparkles" size={16} />
              <span>Luồng xử lý tin nhắn tự động</span>
            </h2>
            <span className="badge badge-blue">24/7 Cloud</span>
          </div>
          <div className="card-body">
            <div className="flow-steps">
              <div className="flow-step">
                <span className="flow-step-num">1</span>
                <h4>Meta Webhook</h4>
                <p>Khách nhắn trên Messenger, sự kiện được đẩy về Worker HTTPS.</p>
              </div>
              <div className="flow-step">
                <span className="flow-step-num">2</span>
                <h4>Kiểm tra chữ ký</h4>
                <p>Xác minh HMAC-SHA256, loại echo và chống xử lý trùng tin nhắn.</p>
              </div>
              <div className="flow-step">
                <span className="flow-step-num">3</span>
                <h4>Tra cứu &amp; Gemini</h4>
                <p>Lấy sản phẩm và FAQ từ Supabase trước khi tạo câu trả lời.</p>
              </div>
              <div className="flow-step">
                <span className="flow-step-num">4</span>
                <h4>Phản hồi / Handoff</h4>
                <p>Gửi qua Send API hoặc tạm dừng bot khi khách cần nhân viên.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Icon name="package" size={16} />
              <span>Dữ liệu đang cấp cho AI</span>
            </h2>
          </div>
          <div className="card-body">
            <div className="quick-list">
              <Link href="/orders" className="quick-item">
                <div className="quick-item-left">
                  <div className="kpi-icon warning" style={{ width: 38, height: 38 }}>
                    <Icon name="orders" size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600 }}>Đơn hàng chờ soạn</div>
                    <div className="muted">
                      {pendingOrders > 0
                        ? `${pendingOrders} đơn mới do chatbot chốt cần xử lý`
                        : 'Chưa có đơn mới chờ soạn'}
                    </div>
                  </div>
                </div>
                <Icon name="chevronRight" size={16} />
              </Link>

              <Link href="/products" className="quick-item">
                <div className="quick-item-left">
                  <div className="kpi-icon primary" style={{ width: 38, height: 38 }}>
                    <Icon name="package" size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600 }}>Sản phẩm đang bật</div>
                    <div className="muted">{productCount} gói / sản phẩm sẵn sàng tư vấn</div>
                  </div>
                </div>
                <Icon name="chevronRight" size={16} />
              </Link>

              <Link href="/knowledge" className="quick-item">
                <div className="quick-item-left">
                  <div className="kpi-icon success" style={{ width: 38, height: 38 }}>
                    <Icon name="book" size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600 }}>FAQ &amp; Chính sách</div>
                    <div className="muted">{kbCount} mục kiến thức đang hoạt động</div>
                  </div>
                </div>
                <Icon name="chevronRight" size={16} />
              </Link>

              <Link href="/settings" className="quick-item">
                <div className="quick-item-left">
                  <div className="kpi-icon info" style={{ width: 38, height: 38 }}>
                    <Icon name="sliders" size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600 }}>Cấu hình AI &amp; Prompt</div>
                    <div className="muted">Điều chỉnh giọng văn và giới hạn trả lời</div>
                  </div>
                </div>
                <Icon name="chevronRight" size={16} />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
