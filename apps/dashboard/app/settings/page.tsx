'use client';

import { useEffect, useState } from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { Icon } from '@/components/Icons';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import { DEFAULT_GEMINI_MODEL, DEFAULT_SYSTEM_INSTRUCTION } from '@messenger-ai/shared';

export default function SettingsPage() {
  const [enabled, setEnabled] = useState(true);
  const [model, setModel] = useState(DEFAULT_GEMINI_MODEL);
  const [maxReplyChars, setMaxReplyChars] = useState(1200);
  const [systemPrompt, setSystemPrompt] = useState(DEFAULT_SYSTEM_INSTRUCTION);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return;
      const { data } = await supabase.from('bot_settings').select('*').eq('id', 1).maybeSingle();
      if (data) {
        setEnabled(Boolean(data.enabled));
        setModel(data.model || DEFAULT_GEMINI_MODEL);
        setMaxReplyChars(data.max_reply_chars || 1200);
        setSystemPrompt(data.system_prompt || DEFAULT_SYSTEM_INSTRUCTION);
      }
    }
    void load();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setFeedback({ ok: false, text: 'Chưa cấu hình kết nối Supabase.' });
      return;
    }

    setSaving(true);
    const { error } = await supabase.from('bot_settings').upsert({
      id: 1,
      enabled,
      model: model.trim() || DEFAULT_GEMINI_MODEL,
      max_reply_chars: Math.min(2000, Math.max(100, Number(maxReplyChars) || 1200)),
      system_prompt: systemPrompt,
      updated_at: new Date().toISOString(),
    });
    setSaving(false);

    if (error) {
      setFeedback({
        ok: false,
        text: `Không thể lưu cấu hình: ${error.message} (kiểm tra role admin).`,
      });
      return;
    }

    await supabase.from('audit_logs').insert({
      action: 'bot_settings_updated',
      metadata: { enabled, model, max_reply_chars: maxReplyChars },
    });
    setFeedback({
      ok: true,
      text: 'Đã lưu cấu hình AI. Bot sẽ áp dụng ngay cho các tin nhắn tiếp theo.',
    });
  }

  return (
    <DashboardShell
      title="Cấu hình trợ lý AI"
      subtitle="Bật/tắt trả lời tự động, chọn model Gemini và điều chỉnh quy tắc phản hồi."
      icon="sliders"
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
            <Icon name="bot" size={16} />
            <span>Thiết lập Gemini AI</span>
          </h2>
          <span className={`badge ${enabled ? 'badge-green' : 'badge-red'}`}>
            {enabled ? 'Bot đang bật' : 'Bot tạm dừng'}
          </span>
        </div>
        <div className="card-body">
          <form onSubmit={handleSave}>
            <div className="switch-card">
              <div>
                <div style={{ fontWeight: 700, color: 'var(--dark)' }}>
                  Tự động trả lời tin nhắn Messenger
                </div>
                <div className="muted">
                  Khi tắt, bot vẫn lưu lịch sử tin nhắn nhưng không tự động gửi phản hồi cho khách.
                </div>
              </div>
              <label className="switch" aria-label="Bật hoặc tắt trả lời tự động">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                />
                <span className="slider" />
              </label>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="ai-model">Gemini Model</label>
                <input
                  id="ai-model"
                  className="input"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                />
                <div className="muted" style={{ marginTop: 4 }}>
                  Mặc định khuyến nghị: <code className="code-inline">{DEFAULT_GEMINI_MODEL}</code>
                </div>
              </div>
              <div className="field">
                <label htmlFor="ai-max">Giới hạn ký tự mỗi phản hồi</label>
                <input
                  id="ai-max"
                  className="input tabular"
                  type="number"
                  min={100}
                  max={2000}
                  value={maxReplyChars}
                  onChange={(e) => setMaxReplyChars(Number(e.target.value))}
                />
                <div className="muted" style={{ marginTop: 4 }}>
                  Messenger giới hạn tối đa 2.000 ký tự mỗi tin nhắn văn bản.
                </div>
              </div>
            </div>

            <div className="field">
              <label htmlFor="ai-prompt">System Prompt (hướng dẫn hành vi cho AI)</label>
              <textarea
                id="ai-prompt"
                className="textarea"
                rows={11}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Icon name="check" size={15} />
                <span>{saving ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSystemPrompt(DEFAULT_SYSTEM_INSTRUCTION)}
              >
                Khôi phục prompt mặc định
              </button>
            </div>
          </form>
        </div>
      </div>
    </DashboardShell>
  );
}
