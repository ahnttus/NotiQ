'use client';

import { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { Icon } from '@/components/Icons';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';

interface ConversationRow {
  id: string;
  status: 'bot_active' | 'human_active' | 'closed';
  last_message_at: string;
  customers: { psid: string; page_id: string; display_name: string | null } | null;
}

interface MessageRow {
  id: string;
  direction: 'inbound' | 'outbound';
  text: string;
  created_at: string;
}

const STATUS_META: Record<ConversationRow['status'], { label: string; badge: string }> = {
  bot_active: { label: 'Bot trả lời', badge: 'badge-green' },
  human_active: { label: 'Nhân viên', badge: 'badge-yellow' },
  closed: { label: 'Đã đóng', badge: 'badge-neutral' },
};

function getInitials(name: string | null | undefined, psid: string | undefined): string {
  if (name && name.trim()) {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
  }
  return (psid || 'KH').slice(-2).toUpperCase();
}

export default function InboxPage() {
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [replyText, setReplyText] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ConversationRow['status']>('all');

  const filteredConversations = conversations.filter((c) => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const label = `${c.customers?.display_name || ''} ${c.customers?.psid || ''}`.toLowerCase();
    return label.includes(q);
  });

  const selected = conversations.find((c) => c.id === selectedId) || null;

  async function loadConversations() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setFeedback({ ok: false, text: 'Chưa kết nối được Supabase (.env.local).' });
      return;
    }
    const { data, error } = await supabase
      .from('conversations')
      .select('id, status, last_message_at, customers(psid, page_id, display_name)')
      .order('last_message_at', { ascending: false })
      .limit(50);
    if (error) {
      setFeedback({ ok: false, text: `Không tải được hộp thư: ${error.message}` });
      return;
    }
    setConversations((data as unknown as ConversationRow[]) || []);
  }

  async function loadMessages(conversationId: string) {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const { data, error } = await supabase
      .from('messages')
      .select('id, direction, text, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(100);
    if (error) {
      setFeedback({ ok: false, text: `Không tải được tin nhắn: ${error.message}` });
      return;
    }
    setMessages((data as MessageRow[]) || []);
  }

  useEffect(() => {
    void loadConversations();
  }, []);

  useEffect(() => {
    if (selectedId) void loadMessages(selectedId);
  }, [selectedId]);

  async function updateStatus(conversationId: string, status: ConversationRow['status']) {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.from('conversations').update({ status }).eq('id', conversationId);
    await supabase.from('audit_logs').insert({
      action: 'conversation_status_changed',
      metadata: { conversation_id: conversationId, status },
    });
    await loadConversations();
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selected?.customers || !replyText.trim()) return;
    setFeedback(null);
    setSending(true);

    const res = await fetch('/api/messages/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: selected.id,
        pageId: selected.customers.page_id,
        recipientPsid: selected.customers.psid,
        text: replyText.trim(),
      }),
    });

    setSending(false);
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      setFeedback({ ok: false, text: data.error || 'Không gửi được tin nhắn.' });
      return;
    }

    setReplyText('');
    setFeedback({ ok: true, text: 'Đã gửi phản hồi qua Messenger.' });
    await loadMessages(selected.id);
  }

  return (
    <DashboardShell
      title="Hộp thư & Human Handoff"
      subtitle="Theo dõi tin nhắn Messenger, tạm dừng bot và trả lời trực tiếp với tư cách nhân viên."
      icon="inbox"
      actions={
        <button type="button" className="btn btn-secondary" onClick={() => void loadConversations()}>
          <Icon name="activity" size={15} />
          <span>Làm mới</span>
        </button>
      }
    >
      <div className="card">
        <div className="inbox-layout">
          <div className="inbox-sidebar">
            <div className="inbox-filters">
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  style={{ paddingLeft: 34 }}
                  placeholder="Tìm tên khách hoặc PSID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <span
                  style={{
                    position: 'absolute',
                    left: 11,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                    pointerEvents: 'none',
                  }}
                >
                  <Icon name="search" size={15} />
                </span>
              </div>
              <select
                className="select"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | ConversationRow['status'])
                }
              >
                <option value="all">Tất cả trạng thái ({conversations.length})</option>
                <option value="bot_active">Bot đang trả lời</option>
                <option value="human_active">Nhân viên tiếp quản</option>
                <option value="closed">Đã đóng</option>
              </select>
            </div>

            <div className="inbox-list">
              {filteredConversations.length === 0 && (
                <div className="empty-state">
                  <strong>Không có hội thoại phù hợp</strong>
                  <span className="muted">Khi khách nhắn cho Fanpage, hội thoại sẽ hiện tại đây.</span>
                </div>
              )}
              {filteredConversations.map((c) => {
                const meta = STATUS_META[c.status];
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`inbox-item${selectedId === c.id ? ' active' : ''}`}
                    onClick={() => {
                      setSelectedId(c.id);
                      setFeedback(null);
                    }}
                  >
                    <span
                      className="avatar-circle"
                      style={{
                        width: 36,
                        height: 36,
                        background: c.status === 'human_active' ? '#f7b924' : '#3f6ad8',
                        color: c.status === 'human_active' ? '#2b3440' : '#fff',
                      }}
                    >
                      {getInitials(c.customers?.display_name, c.customers?.psid)}
                    </span>
                    <div className="inbox-item-body">
                      <div className="inbox-item-name">
                        {c.customers?.display_name || `Khách ${c.customers?.psid?.slice(-6) || 'N/A'}`}
                      </div>
                      <div className="inbox-item-meta">
                        <span className={`badge ${meta.badge}`}>{meta.label}</span>
                        <span className="muted tabular">
                          {new Date(c.last_message_at).toLocaleDateString('vi-VN')}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="inbox-thread">
            {!selected ? (
              <div className="empty-state" style={{ margin: 'auto' }}>
                <div
                  className="kpi-icon primary"
                  style={{ width: 52, height: 52, margin: '0 auto 12px' }}
                >
                  <Icon name="message" size={24} />
                </div>
                <strong>Chọn một hội thoại để bắt đầu</strong>
                <span className="muted">
                  Bạn có thể xem toàn bộ lịch sử tin nhắn, tạm dừng bot và trả lời khách ngay tại đây.
                </span>
              </div>
            ) : (
              <>
                <div className="inbox-thread-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span className="avatar-circle" style={{ width: 38, height: 38 }}>
                      {getInitials(selected.customers?.display_name, selected.customers?.psid)}
                    </span>
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--dark)' }}>
                        {selected.customers?.display_name || `PSID: ${selected.customers?.psid}`}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                        <span className={`badge ${STATUS_META[selected.status].badge}`}>
                          {STATUS_META[selected.status].label}
                        </span>
                        <span className="muted tabular">PSID: {selected.customers?.psid}</span>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {selected.status !== 'human_active' ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => updateStatus(selected.id, 'human_active')}
                      >
                        <Icon name="user" size={14} />
                        <span>Tiếp quản (tạm dừng bot)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        onClick={() => updateStatus(selected.id, 'bot_active')}
                      >
                        <Icon name="bot" size={14} />
                        <span>Bật lại bot</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => updateStatus(selected.id, 'closed')}
                    >
                      Đóng
                    </button>
                  </div>
                </div>

                <div className="inbox-messages">
                  {messages.length === 0 && (
                    <div className="empty-state">
                      <span className="muted">Chưa có tin nhắn nào trong hội thoại này.</span>
                    </div>
                  )}
                  {messages.map((m) => (
                    <div key={m.id} className={`bubble-row ${m.direction}`}>
                      <div className={`bubble ${m.direction}`}>{m.text}</div>
                      <span className="bubble-time tabular">
                        {m.direction === 'outbound' ? 'Shop · ' : 'Khách · '}
                        {new Date(m.created_at).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSendReply} className="inbox-composer">
                  {feedback && (
                    <div
                      className={`notice ${feedback.ok ? 'notice-success' : 'notice-danger'}`}
                      style={{ marginBottom: 0, padding: '8px 12px', fontSize: 12.5 }}
                    >
                      <Icon name={feedback.ok ? 'check' : 'alert'} size={15} />
                      <span>{feedback.text}</span>
                    </div>
                  )}
                  <div className="inbox-composer-row">
                    <input
                      className="input"
                      placeholder="Nhập tin nhắn trả lời khách hàng..."
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                    />
                    <button type="submit" className="btn btn-primary" disabled={sending}>
                      <Icon name="send" size={15} />
                      <span>{sending ? 'Đang gửi...' : 'Gửi'}</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}
