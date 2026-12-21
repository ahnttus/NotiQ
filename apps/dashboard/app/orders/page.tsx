'use client';

import { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { Icon } from '@/components/Icons';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import { ORDER_STATUS_LABELS, type OrderRecord, type OrderStatus } from '@messenger-ai/shared';

const STATUS_BADGE: Record<OrderStatus, string> = {
  pending: 'badge-yellow',
  preparing: 'badge-blue',
  shipping: 'badge-blue',
  completed: 'badge-green',
  cancelled: 'badge-red',
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  async function loadOrders() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setFeedback({ ok: false, text: 'Chưa kết nối được Supabase (.env.local).' });
      return;
    }

    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      setFeedback({ ok: false, text: `Không tải được đơn hàng: ${error.message}` });
      return;
    }

    setOrders((data as OrderRecord[]) || []);
  }

  useEffect(() => {
    void loadOrders();
  }, []);

  async function updateStatus(order: OrderRecord, status: OrderStatus) {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const { error } = await supabase
      .from('orders')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', order.id);

    if (error) {
      setFeedback({ ok: false, text: `Cập nhật trạng thái thất bại: ${error.message}` });
      return;
    }

    await supabase.from('audit_logs').insert({
      action: 'order_status_updated',
      metadata: { order_id: order.id, order_code: order.order_code, status },
    });

    setFeedback({
      ok: true,
      text: `Đã cập nhật đơn ${order.order_code} → ${ORDER_STATUS_LABELS[status]}.`,
    });
    await loadOrders();
  }

  async function copyShippingInfo(order: OrderRecord) {
    const itemsText = (order.items || [])
      .map((it) => `- ${it.name} x${it.quantity} (${Number(it.unit_price).toLocaleString('vi-VN')} ${order.currency})`)
      .join('\n');
    const summary = [
      `Mã đơn: ${order.order_code}`,
      `Khách hàng: ${order.customer_name}`,
      `SĐT: ${order.customer_phone}`,
      `Email: ${order.customer_email}`,
      `Địa chỉ: ${order.shipping_address}`,
      `Thanh toán: ${order.payment_method}`,
      `Sản phẩm:\n${itemsText}`,
      `Tổng tạm tính: ${Number(order.total_amount).toLocaleString('vi-VN')} ${order.currency}`,
      order.note ? `Ghi chú: ${order.note}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setFeedback({ ok: true, text: `Đã sao chép thông tin đơn ${order.order_code}.` });
    } catch {
      setFeedback({ ok: false, text: 'Trình duyệt không cho phép sao chép tự động.' });
    }
  }

  async function deleteOrder(order: OrderRecord) {
    if (!window.confirm(`Bạn chắc chắn muốn xóa đơn ${order.order_code}?`)) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const { error } = await supabase.from('orders').delete().eq('id', order.id);
    if (error) {
      setFeedback({ ok: false, text: `Xóa đơn thất bại: ${error.message}` });
      return;
    }

    await supabase.from('audit_logs').insert({
      action: 'order_deleted',
      metadata: { order_id: order.id, order_code: order.order_code },
    });

    setFeedback({ ok: true, text: `Đã xóa đơn ${order.order_code}.` });
    await loadOrders();
  }

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return `${o.order_code} ${o.customer_name} ${o.customer_phone} ${o.customer_email}`
      .toLowerCase()
      .includes(q);
  });

  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const preparingCount = orders.filter((o) => o.status === 'preparing').length;
  const completedCount = orders.filter((o) => o.status === 'completed').length;

  return (
    <DashboardShell
      title="Đơn hàng"
      subtitle="Đơn hàng do chatbot chốt tự động trên Messenger — nhân viên kiểm tra, cập nhật thanh toán và soạn đơn."
      icon="orders"
      actions={
        <button type="button" className="btn btn-secondary" onClick={() => void loadOrders()}>
          <Icon name="activity" size={15} />
          <span>Làm mới</span>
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
        <div className="kpi-card accent-warning">
          <div>
            <div className="kpi-label">Chờ soạn đơn</div>
            <div className="kpi-value">{pendingCount}</div>
          </div>
          <div className="kpi-icon warning">
            <Icon name="orders" size={20} />
          </div>
        </div>
        <div className="kpi-card accent-info">
          <div>
            <div className="kpi-label">Đang soạn đơn</div>
            <div className="kpi-value">{preparingCount}</div>
          </div>
          <div className="kpi-icon info">
            <Icon name="package" size={20} />
          </div>
        </div>
        <div className="kpi-card accent-success">
          <div>
            <div className="kpi-label">Hoàn tất</div>
            <div className="kpi-value">{completedCount}</div>
          </div>
          <div className="kpi-icon success">
            <Icon name="check" size={20} />
          </div>
        </div>
        <div className="kpi-card accent-primary">
          <div>
            <div className="kpi-label">Tổng số đơn</div>
            <div className="kpi-value">{orders.length}</div>
          </div>
          <div className="kpi-icon primary">
            <Icon name="activity" size={20} />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <h2 className="card-title">Danh sách đơn hàng</h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              className="input"
              style={{ width: 240 }}
              placeholder="Tìm mã đơn, tên, SĐT, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="select"
              style={{ width: 170 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
            >
              <option value="all">Tất cả trạng thái</option>
              {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((st) => (
                <option key={st} value={st}>
                  {ORDER_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã đơn</th>
                <th>Khách hàng</th>
                <th>Địa chỉ giao hàng</th>
                <th>Sản phẩm</th>
                <th>Tổng tạm tính</th>
                <th>Thanh toán</th>
                <th>Trạng thái</th>
                <th style={{ textAlign: 'right' }}>Soạn đơn</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id}>
                  <td>
                    <strong className="tabular" style={{ color: 'var(--primary)' }}>
                      {o.order_code}
                    </strong>
                    <div className="muted tabular">
                      {new Date(o.created_at).toLocaleString('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        day: '2-digit',
                        month: '2-digit',
                      })}
                    </div>
                  </td>
                  <td>
                    <strong style={{ color: 'var(--dark)' }}>{o.customer_name}</strong>
                    <div className="muted tabular">{o.customer_phone}</div>
                    <div className="muted">{o.customer_email}</div>
                  </td>
                  <td style={{ maxWidth: 230 }}>
                    <div>{o.shipping_address}</div>
                    {o.note && (
                      <div className="muted" style={{ marginTop: 3 }}>
                        Ghi chú: {o.note}
                      </div>
                    )}
                  </td>
                  <td>
                    {(o.items || []).map((it, idx) => (
                      <div key={`${o.id}-${idx}`} className="tabular">
                        {it.name} <strong>×{it.quantity}</strong>
                      </div>
                    ))}
                  </td>
                  <td className="tabular" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    {Number(o.total_amount).toLocaleString('vi-VN')} {o.currency}
                  </td>
                  <td>
                    <span className="badge badge-neutral">{o.payment_method}</span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <span className={`badge ${STATUS_BADGE[o.status]}`}>
                        {ORDER_STATUS_LABELS[o.status]}
                      </span>
                      <select
                        className="select"
                        style={{ padding: '4px 8px', fontSize: 12, width: 145 }}
                        value={o.status}
                        onChange={(e) => void updateStatus(o, e.target.value as OrderStatus)}
                      >
                        {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {ORDER_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void copyShippingInfo(o)}
                      >
                        Sao chép
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => void deleteOrder(o)}
                      >
                        <Icon name="trash" size={14} />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    <div className="empty-state">
                      <strong>Chưa có đơn hàng nào</strong>
                      <span className="muted">
                        Khi khách chốt đơn trên Messenger (đủ họ tên, SĐT, email, địa chỉ), đơn sẽ tự động xuất hiện tại đây.
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardShell>
  );
}
