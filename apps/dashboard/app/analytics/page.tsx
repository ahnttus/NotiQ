'use client';

import { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { Icon } from '@/components/Icons';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import type { OrderItem, OrderStatus } from '@messenger-ai/shared';

interface MetaPageSummary {
  available: boolean;
  pageName?: string;
  followersCount?: number;
  fanCount?: number;
  engagedUsers28d?: number;
  impressions28d?: number;
  reason?: string;
}

interface AiAnalyticsReview {
  sentimentSummary: string;
  buyerVsBrowserInsight: string;
  weaknesses: string[];
  policyRisks: string[];
  recommendations: string[];
  sampleSize: number;
}

interface LocalMetrics {
  totalCustomers: number;
  totalConversations: number;
  botHandledCount: number;
  humanHandledCount: number;
  totalInboundMessages: number;
  totalOutboundMessages: number;
  buyersCount: number;
  browsersCount: number;
  conversionRate: number;
  totalRevenue: number;
  timeSlots: Array<{ label: string; count: number; pct: number }>;
  topProducts: Array<{ name: string; quantity: number }>;
}

const EMPTY_METRICS: LocalMetrics = {
  totalCustomers: 0,
  totalConversations: 0,
  botHandledCount: 0,
  humanHandledCount: 0,
  totalInboundMessages: 0,
  totalOutboundMessages: 0,
  buyersCount: 0,
  browsersCount: 0,
  conversionRate: 0,
  totalRevenue: 0,
  timeSlots: [
    { label: 'Đêm (00:00 – 06:00)', count: 0, pct: 0 },
    { label: 'Sáng (06:00 – 12:00)', count: 0, pct: 0 },
    { label: 'Chiều (12:00 – 18:00)', count: 0, pct: 0 },
    { label: 'Tối (18:00 – 24:00)', count: 0, pct: 0 },
  ],
  topProducts: [],
};

export default function AnalyticsPage() {
  const [metrics, setMetrics] = useState<LocalMetrics>(EMPTY_METRICS);
  const [meta, setMeta] = useState<MetaPageSummary | null>(null);
  const [review, setReview] = useState<AiAnalyticsReview | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  async function loadDashboardMetrics() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const [custRes, convRes, msgRes, ordRes] = await Promise.all([
      supabase.from('customers').select('id', { count: 'exact', head: true }),
      supabase.from('conversations').select('id, customer_id, status').limit(500),
      supabase.from('messages').select('direction, created_at').limit(1000),
      supabase.from('orders').select('customer_id, status, items, total_amount').limit(500),
    ]);

    const firstError = custRes.error || convRes.error || msgRes.error || ordRes.error;
    if (firstError) {
      setFeedback({ ok: false, text: `Không tải được dữ liệu phân tích: ${firstError.message}` });
      return;
    }

    const conversations = convRes.data || [];
    const messages = msgRes.data || [];
    const orders = (ordRes.data || []) as Array<{
      customer_id: string | null;
      status: OrderStatus;
      items: OrderItem[];
      total_amount: number;
    }>;

    const activeOrders = orders.filter((o) => o.status !== 'cancelled');
    const buyerCustomerIds = new Set(
      activeOrders.map((o) => o.customer_id).filter((id): id is string => Boolean(id)),
    );
    const totalCustomers = custRes.count ?? conversations.length;
    const buyersCount = buyerCustomerIds.size || activeOrders.length;
    const browsersCount = Math.max(0, totalCustomers - buyersCount);
    const conversionRate =
      totalCustomers > 0 ? Math.round((buyersCount / totalCustomers) * 100) : 0;
    const totalRevenue = activeOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);

    const botHandledCount = conversations.filter((c) => c.status === 'bot_active').length;
    const humanHandledCount = conversations.filter((c) => c.status === 'human_active').length;

    const inboundMsgs = messages.filter((m) => m.direction === 'inbound');
    const outboundMsgs = messages.filter((m) => m.direction === 'outbound');

    const slotCounts = [0, 0, 0, 0];
    for (const m of inboundMsgs) {
      const hour = new Date(m.created_at).getHours();
      if (hour < 6) slotCounts[0] += 1;
      else if (hour < 12) slotCounts[1] += 1;
      else if (hour < 18) slotCounts[2] += 1;
      else slotCounts[3] += 1;
    }
    const maxSlot = Math.max(1, ...slotCounts);
    const slotLabels = [
      'Đêm (00:00 – 06:00)',
      'Sáng (06:00 – 12:00)',
      'Chiều (12:00 – 18:00)',
      'Tối (18:00 – 24:00)',
    ];

    const productCounter = new Map<string, number>();
    for (const o of activeOrders) {
      for (const it of o.items || []) {
        productCounter.set(it.name, (productCounter.get(it.name) || 0) + (it.quantity || 1));
      }
    }
    const topProducts = [...productCounter.entries()]
      .map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    setMetrics({
      totalCustomers,
      totalConversations: conversations.length,
      botHandledCount,
      humanHandledCount,
      totalInboundMessages: inboundMsgs.length,
      totalOutboundMessages: outboundMsgs.length,
      buyersCount,
      browsersCount,
      conversionRate,
      totalRevenue,
      timeSlots: slotLabels.map((label, idx) => ({
        label,
        count: slotCounts[idx],
        pct: Math.round((slotCounts[idx] / maxSlot) * 100),
      })),
      topProducts,
    });
  }

  async function loadMetaInsights() {
    const res = await fetch('/api/analytics', { cache: 'no-store' });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      meta?: MetaPageSummary;
      error?: string;
    } | null;
    if (data?.meta) {
      setMeta(data.meta);
    } else if (data?.error) {
      setMeta({ available: false, reason: data.error });
    }
  }

  useEffect(() => {
    void loadDashboardMetrics();
    void loadMetaInsights();
  }, []);

  async function handleRunAiReview() {
    setFeedback(null);
    setLoadingAi(true);
    const res = await fetch('/api/analytics', { method: 'POST' });
    setLoadingAi(false);

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      review?: AiAnalyticsReview;
      error?: string;
    } | null;

    if (!res.ok || !data?.ok || !data.review) {
      setFeedback({ ok: false, text: data?.error || 'Không chạy được phân tích AI.' });
      return;
    }

    setReview(data.review);
    setFeedback({
      ok: true,
      text: `Đã phân tích ${data.review.sampleSize} tin nhắn gần nhất (đã ẩn SĐT & email).`,
    });
  }

  return (
    <DashboardShell
      title="Phân tích dữ liệu"
      subtitle="Tổng hợp tương tác Messenger, tỷ lệ chốt đơn, nhóm khách hàng và đánh giá AI để phát hiện điểm cần cải thiện."
      icon="chart"
      actions={
        <button
          type="button"
          className="btn btn-primary"
          disabled={loadingAi}
          onClick={() => void handleRunAiReview()}
        >
          <Icon name="sparkles" size={16} />
          <span>{loadingAi ? 'Đang phân tích AI...' : 'Chạy phân tích AI (Gemini)'}</span>
        </button>
      }
    >
      {feedback && (
        <div className={`notice ${feedback.ok ? 'notice-success' : 'notice-danger'}`}>
          <Icon name={feedback.ok ? 'check' : 'alert'} size={16} />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card accent-primary">
          <div>
            <div className="kpi-label">Tỷ lệ chốt đơn (Messenger)</div>
            <div className="kpi-value">{metrics.conversionRate}%</div>
            <div className="kpi-meta tabular">
              {metrics.buyersCount} khách mua / {metrics.totalCustomers} khách nhắn
            </div>
          </div>
          <div className="kpi-icon primary">
            <Icon name="chart" size={20} />
          </div>
        </div>

        <div className="kpi-card accent-success">
          <div>
            <div className="kpi-label">Doanh thu tạm tính</div>
            <div className="kpi-value" style={{ fontSize: 23 }}>
              {metrics.totalRevenue.toLocaleString('vi-VN')} đ
            </div>
            <div className="kpi-meta">Từ đơn không bị hủy</div>
          </div>
          <div className="kpi-icon success">
            <Icon name="orders" size={20} />
          </div>
        </div>

        <div className="kpi-card accent-info">
          <div>
            <div className="kpi-label">Bot tự xử lý / Chuyển NV</div>
            <div className="kpi-value tabular">
              {metrics.botHandledCount} / {metrics.humanHandledCount}
            </div>
            <div className="kpi-meta">
              {metrics.totalInboundMessages} tin khách · {metrics.totalOutboundMessages} phản hồi
            </div>
          </div>
          <div className="kpi-icon info">
            <Icon name="bot" size={20} />
          </div>
        </div>

        <div className="kpi-card accent-warning">
          <div>
            <div className="kpi-label">Theo dõi Fanpage (Meta)</div>
            <div className="kpi-value tabular">
              {meta?.available && typeof meta.followersCount === 'number'
                ? meta.followersCount.toLocaleString('vi-VN')
                : '—'}
            </div>
            <div className="kpi-meta">
              {meta?.available
                ? `${meta.pageName || 'Fanpage'} · ${meta.fanCount ?? 0} lượt thích`
                : 'Chưa đủ quyền Meta Insights'}
            </div>
          </div>
          <div className="kpi-icon warning">
            <Icon name="user" size={20} />
          </div>
        </div>
      </div>

      <div className="two-col-grid">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Icon name="user" size={16} />
              <span>Đối tượng khách hàng &amp; Khung giờ tương tác</span>
            </h2>
            <span className="badge badge-blue">Dữ liệu thực tế</span>
          </div>
          <div className="card-body">
            <div className="form-grid-2" style={{ marginBottom: 18 }}>
              <div className="flow-step">
                <div className="kpi-label">Khách đã đặt đơn</div>
                <div className="kpi-value" style={{ fontSize: 22, color: 'var(--success-dark)' }}>
                  {metrics.buyersCount}
                </div>
                <p>Đã cung cấp đủ thông tin và chốt đơn thành công.</p>
              </div>
              <div className="flow-step">
                <div className="kpi-label">Khách đang tham khảo</div>
                <div className="kpi-value" style={{ fontSize: 22, color: 'var(--primary)' }}>
                  {metrics.browsersCount}
                </div>
                <p>Đã nhắn tin hỏi thông tin nhưng chưa phát sinh đơn hàng.</p>
              </div>
            </div>

            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 10 }}>
              Khung giờ khách nhắn nhiều nhất
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {metrics.timeSlots.map((slot) => (
                <div key={slot.label}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 12.5,
                      marginBottom: 4,
                    }}
                  >
                    <span>{slot.label}</span>
                    <span className="tabular muted">{slot.count} tin nhắn</span>
                  </div>
                  <div
                    style={{
                      height: 8,
                      borderRadius: 999,
                      background: '#edf0f4',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${slot.pct}%`,
                        height: '100%',
                        background: 'var(--primary)',
                        borderRadius: 999,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Icon name="plug" size={16} />
              <span>Tương tác, Bình luận &amp; Nhân khẩu học Meta</span>
            </h2>
            <span className={`badge ${meta?.available ? 'badge-green' : 'badge-yellow'}`}>
              {meta?.available ? 'Đã kết nối' : 'Cần thêm quyền'}
            </span>
          </div>
          <div className="card-body">
            {meta?.available ? (
              <div className="quick-list">
                <div className="quick-item">
                  <span>Lượt theo dõi (Followers)</span>
                  <strong className="tabular">{meta.followersCount ?? '—'}</strong>
                </div>
                <div className="quick-item">
                  <span>Lượt thích trang (Page Likes)</span>
                  <strong className="tabular">{meta.fanCount ?? '—'}</strong>
                </div>
                <div className="quick-item">
                  <span>Tương tác bài viết (28 ngày)</span>
                  <strong className="tabular">{meta.engagedUsers28d ?? 'Chưa có dữ liệu'}</strong>
                </div>
                <div className="quick-item">
                  <span>Tiếp cận duy nhất (28 ngày)</span>
                  <strong className="tabular">{meta.impressions28d ?? 'Chưa có dữ liệu'}</strong>
                </div>
              </div>
            ) : (
              <div>
                <div className="notice notice-info" style={{ marginBottom: 12 }}>
                  <Icon name="alert" size={16} />
                  <span>
                    {meta?.reason ||
                      'Token hiện tại mới có quyền nhắn tin Messenger, chưa đọc được thống kê Fanpage.'}
                  </span>
                </div>
                <p className="muted" style={{ marginTop: 0 }}>
                  Để thu thập được <strong>lượt theo dõi, tương tác bài viết, bình luận và nhân khẩu học (độ tuổi, giới tính, khu vực)</strong> từ Meta Graph API, cần bổ sung quyền trên Meta App:
                </p>
                <ul className="muted" style={{ paddingLeft: 18, marginBottom: 0, lineHeight: 1.7 }}>
                  <li>
                    <code className="code-inline">pages_read_engagement</code> — đọc bài viết, bình luận và tương tác Fanpage.
                  </li>
                  <li>
                    <code className="code-inline">read_insights</code> — đọc Page Insights (lượt tiếp cận, theo dõi, nhân khẩu học khi đủ ngưỡng Page).
                  </li>
                </ul>
              </div>
            )}

            {metrics.topProducts.length > 0 && (
              <div style={{ marginTop: 18 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>
                  Sản phẩm được đặt nhiều nhất
                </div>
                <div className="quick-list">
                  {metrics.topProducts.map((p) => (
                    <div key={p.name} className="quick-item" style={{ padding: '8px 12px' }}>
                      <span>{p.name}</span>
                      <span className="badge badge-blue tabular">×{p.quantity}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Icon name="sparkles" size={16} />
            <span>Đánh giá AI: Tâm lý khách hàng, Điểm thiếu sót &amp; Rủi ro sai phạm</span>
          </h2>
          {review && <span className="badge badge-green">Mẫu: {review.sampleSize} tin nhắn</span>}
        </div>
        <div className="card-body">
          {!review ? (
            <div className="empty-state">
              <strong>Chưa chạy phân tích AI cho phiên này</strong>
              <span className="muted">
                Bấm nút <strong>Chạy phân tích AI (Gemini)</strong> ở góc trên bên phải để AI đọc các hội thoại thực tế (đã tự động ẩn SĐT và email) và chỉ ra điểm cần cải thiện.
              </span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="form-grid-2">
                <div className="flow-step">
                  <h4>Tâm lý &amp; hành vi khách hàng</h4>
                  <p>{review.sentimentSummary}</p>
                </div>
                <div className="flow-step">
                  <h4>Nhóm mua hàng vs Tham khảo</h4>
                  <p>{review.buyerVsBrowserInsight}</p>
                </div>
              </div>

              <div className="form-grid-2">
                <div className="flow-step">
                  <h4>Điểm thiếu sót / Làm chưa tốt</h4>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                    {review.weaknesses.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
                <div className="flow-step">
                  <h4>Nguy cơ sai phạm chính sách</h4>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                    {review.policyRisks.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flow-step">
                <h4>Đề xuất cải thiện (FAQ, Sản phẩm, Prompt)</h4>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                  {review.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
