'use client';

import { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { Icon } from '@/components/Icons';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import type { KnowledgeBaseRecord } from '@messenger-ai/shared';

const CATEGORY_META: Record<string, { label: string; badge: string }> = {
  faq: { label: 'FAQ', badge: 'badge-blue' },
  policy: { label: 'Chính sách', badge: 'badge-yellow' },
  shipping: { label: 'Giao hàng', badge: 'badge-green' },
};

export default function KnowledgePage() {
  const [items, setItems] = useState<KnowledgeBaseRecord[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('faq');
  const [content, setContent] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const { data } = await supabase.from('knowledge_base').select('*').order('category');
    setItems((data as KnowledgeBaseRecord[]) || []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const supabase = createSupabaseBrowserClient();
    if (!supabase || !title.trim() || !content.trim()) return;

    setSubmitting(true);
    const { error } = await supabase.from('knowledge_base').insert({
      title: title.trim(),
      category: category.trim() || 'faq',
      content: content.trim(),
      is_active: true,
    });
    setSubmitting(false);

    if (error) {
      setFeedback({ ok: false, text: `Không thể lưu kiến thức: ${error.message}` });
      return;
    }

    setTitle('');
    setContent('');
    setFeedback({ ok: true, text: 'Đã lưu mục kiến thức. Bot sẽ áp dụng ngay cho tin nhắn mới.' });
    await load();
  }

  async function toggleActive(item: KnowledgeBaseRecord) {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const { error } = await supabase
      .from('knowledge_base')
      .update({ is_active: !item.is_active })
      .eq('id', item.id);
    if (error) {
      setFeedback({ ok: false, text: `Cập nhật thất bại: ${error.message}` });
      return;
    }
    await load();
  }

  async function deleteItem(id: string) {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const { error } = await supabase.from('knowledge_base').delete().eq('id', id);
    if (error) {
      setFeedback({ ok: false, text: `Xóa thất bại: ${error.message}` });
      return;
    }
    setFeedback({ ok: true, text: 'Đã xóa mục kiến thức.' });
    await load();
  }

  return (
    <DashboardShell
      title="FAQ & Knowledge Base"
      subtitle="Quản lý câu hỏi thường gặp, giờ làm việc, chính sách đổi trả và giao hàng cho AI tham chiếu."
      icon="book"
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
            <span>Thêm mục kiến thức mới</span>
          </h2>
        </div>
        <div className="card-body">
          <form onSubmit={handleAdd}>
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="kb-title">Tiêu đề</label>
                <input
                  id="kb-title"
                  className="input"
                  placeholder="Ví dụ: Giờ làm việc / Chính sách bảo hành"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="kb-cat">Danh mục</label>
                <select
                  id="kb-cat"
                  className="select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="faq">FAQ</option>
                  <option value="policy">Chính sách</option>
                  <option value="shipping">Giao hàng</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="kb-content">Nội dung tham chiếu</label>
              <textarea
                id="kb-content"
                className="textarea"
                rows={3}
                placeholder="Viết rõ ràng, ngắn gọn để bot dễ trích dẫn chính xác..."
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Icon name="check" size={15} />
              <span>{submitting ? 'Đang lưu...' : 'Lưu kiến thức'}</span>
            </button>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Kho kiến thức hiện có</h2>
          <span className="badge badge-blue tabular">{items.length} mục</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tiêu đề</th>
                <th>Danh mục</th>
                <th>Nội dung</th>
                <th>Trạng thái</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {items.map((k) => {
                const cat = CATEGORY_META[k.category] || { label: k.category, badge: 'badge-neutral' };
                return (
                  <tr key={k.id}>
                    <td>
                      <strong style={{ color: 'var(--dark)' }}>{k.title}</strong>
                    </td>
                    <td>
                      <span className={`badge ${cat.badge}`}>{cat.label}</span>
                    </td>
                    <td style={{ maxWidth: 460 }}>{k.content}</td>
                    <td>
                      <span className={`badge ${k.is_active ? 'badge-green' : 'badge-neutral'}`}>
                        {k.is_active ? 'Đang bật' : 'Đã ẩn'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => toggleActive(k)}
                        >
                          {k.is_active ? 'Ẩn' : 'Bật'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-sm"
                          onClick={() => deleteItem(k.id)}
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
                      <strong>Chưa có mục kiến thức nào</strong>
                      <span className="muted">
                        Thêm giờ làm việc, chính sách đổi trả hoặc vận chuyển để bot tư vấn tự nhiên hơn.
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
