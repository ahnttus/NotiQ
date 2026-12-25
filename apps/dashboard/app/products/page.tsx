'use client';

import { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { Icon } from '@/components/Icons';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import type { ProductRecord } from '@messenger-ai/shared';

const STOCK_META: Record<ProductRecord['stock_status'], { label: string; badge: string }> = {
  in_stock: { label: 'Còn hàng', badge: 'badge-green' },
  low_stock: { label: 'Sắp hết', badge: 'badge-yellow' },
  out_of_stock: { label: 'Hết hàng', badge: 'badge-red' },
};

export default function ProductsPage() {
  const [items, setItems] = useState<ProductRecord[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [price, setPrice] = useState('');
  const [stockStatus, setStockStatus] = useState<ProductRecord['stock_status']>('in_stock');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setFeedback({ ok: false, text: 'Chưa kết nối được Supabase (.env.local).' });
      return;
    }
    const { data, error } = await supabase.from('products').select('*').order('name');
    if (error) {
      setFeedback({ ok: false, text: `Không tải được danh sách sản phẩm: ${error.message}` });
      return;
    }
    setItems((data as ProductRecord[]) || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const supabase = createSupabaseBrowserClient();
    if (!supabase || !name.trim()) return;

    setSubmitting(true);
    const { error } = await supabase.from('products').insert({
      name: name.trim(),
      description: description.trim() || null,
      image_url: imageUrl.trim() || null,
      price: Number(price) || 0,
      currency: 'VND',
      stock_status: stockStatus,
      is_active: true,
    });
    setSubmitting(false);

    if (error) {
      setFeedback({ ok: false, text: `Không thể thêm sản phẩm: ${error.message}` });
      return;
    }

    setName('');
    setDescription('');
    setImageUrl('');
    setPrice('');
    setFeedback({ ok: true, text: 'Đã thêm sản phẩm. Chatbot sẽ dùng dữ liệu này ngay lập tức.' });
    await load();
  }

  async function toggleActive(item: ProductRecord) {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const { error } = await supabase
      .from('products')
      .update({ is_active: !item.is_active })
      .eq('id', item.id);
    if (error) {
      setFeedback({ ok: false, text: `Cập nhật thất bại: ${error.message}` });
      return;
    }
    await load();
  }

  async function deleteProduct(id: string) {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) {
      setFeedback({ ok: false, text: `Xóa thất bại: ${error.message}` });
      return;
    }
    setFeedback({ ok: true, text: 'Đã xóa sản phẩm.' });
    await load();
  }

  return (
    <DashboardShell
      title="Sản phẩm & Gói dịch vụ"
      subtitle="Dữ liệu chính thức được Gemini AI tra cứu để báo giá và tình trạng tồn kho — không tự bịa."
      icon="package"
    >
      {feedback && (
        <div className={`notice ${feedback.ok ? 'notice-success' : 'notice-danger'}`}>
          <Icon name={feedback.ok ? 'check' : 'alert'} size={16} />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Icon name="plus" size={16} />
            <span>Thêm sản phẩm mới</span>
          </h2>
        </div>
        <div className="card-body">
          <form onSubmit={handleAdd}>
            <div className="form-grid-products">
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="prod-name">Tên sản phẩm / gói</label>
                <input
                  id="prod-name"
                  className="input"
                  placeholder="Ví dụ: Gói Cơ Bản 1 tháng"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="prod-price">Giá bán (VND)</label>
                <input
                  id="prod-price"
                  className="input tabular"
                  type="number"
                  min="0"
                  placeholder="199000"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="prod-stock">Tình trạng kho</label>
                <select
                  id="prod-stock"
                  className="select"
                  value={stockStatus}
                  onChange={(e) => setStockStatus(e.target.value as ProductRecord['stock_status'])}
                >
                  <option value="in_stock">Còn hàng</option>
                  <option value="low_stock">Sắp hết</option>
                  <option value="out_of_stock">Hết hàng</option>
                </select>
              </div>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Icon name="plus" size={15} />
                <span>{submitting ? 'Đang lưu...' : 'Thêm sản phẩm'}</span>
              </button>
            </div>
            <div className="form-grid-2" style={{ marginTop: 12 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="prod-desc">Mô tả ngắn (giúp bot tư vấn chính xác hơn)</label>
                <input
                  id="prod-desc"
                  className="input"
                  placeholder="Ghi rõ quyền lợi, kích thước, chất liệu hoặc tình trạng..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="prod-image">Link ảnh sản phẩm (tùy chọn, gửi kèm trên Messenger)</label>
                <input
                  id="prod-image"
                  className="input"
                  type="url"
                  placeholder="https://.../anh-san-pham.jpg"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                />
              </div>
            </div>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Danh sách sản phẩm</h2>
          <span className="badge badge-blue tabular">{items.length} mục</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Sản phẩm</th>
                <th>Giá bán</th>
                <th>Tồn kho</th>
                <th>Trạng thái bot</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => {
                const stock = STOCK_META[p.stock_status];
                return (
                  <tr key={p.id}>
                    <td>
                      <strong style={{ color: 'var(--dark)' }}>{p.name}</strong>
                      {p.description && <div className="muted">{p.description}</div>}
                    </td>
                    <td className="tabular" style={{ fontWeight: 600 }}>
                      {Number(p.price).toLocaleString('vi-VN')} {p.currency}
                    </td>
                    <td>
                      <span className={`badge ${stock.badge}`}>{stock.label}</span>
                    </td>
                    <td>
                      <span className={`badge ${p.is_active ? 'badge-green' : 'badge-neutral'}`}>
                        {p.is_active ? 'Đang bật' : 'Đã ẩn'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => toggleActive(p)}
                        >
                          {p.is_active ? 'Ẩn' : 'Bật'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          onClick={() => deleteProduct(p.id)}
                        >
                          <Icon name="trash" size={14} />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {items.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-state">
                      <strong>Chưa có sản phẩm nào</strong>
                      <span className="muted">
                        Thêm sản phẩm đầu tiên ở biểu mẫu phía trên để chatbot bắt đầu báo giá chính xác.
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
