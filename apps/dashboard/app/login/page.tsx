'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icons';
import { createSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabase-browser';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const configured = isSupabaseConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError('Chưa cấu hình NEXT_PUBLIC_SUPABASE_URL hoặc NEXT_PUBLIC_SUPABASE_ANON_KEY.');
      return;
    }

    setLoading(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setLoading(false);

    if (signInError) {
      setError(`Đăng nhập thất bại: ${signInError.message}`);
      return;
    }

    router.push('/');
    router.refresh();
  }

  return (
    <div className="auth-page">
      <section className="auth-visual">
        <div className="brand-mark">
          <span className="brand-logo">
            <Icon name="message" size={18} />
          </span>
          <span>
            NotiQ Studio
            <span className="brand-sub" style={{ color: '#c7d5f0' }}>
              Messenger AI Assistant
            </span>
          </span>
        </div>

        <div>
          <h2>Trung tâm quản trị chatbot Facebook Messenger tự chủ</h2>
          <p>
            Theo dõi hội thoại trực tiếp, kiểm soát dữ liệu sản phẩm và kiến thức cho Gemini AI,
            cùng cơ chế chuyển nhân viên tức thì trong một giao diện duy nhất.
          </p>

          <div className="auth-features">
            <div className="auth-feature">
              <span className="auth-feature-icon">
                <Icon name="sparkles" size={16} />
              </span>
              <span>Gemini AI chỉ trả lời dựa trên dữ liệu sản phẩm đã xác thực</span>
            </div>
            <div className="auth-feature">
              <span className="auth-feature-icon">
                <Icon name="inbox" size={16} />
              </span>
              <span>Tạm dừng bot và tiếp quản hội thoại chỉ với một lần bấm</span>
            </div>
            <div className="auth-feature">
              <span className="auth-feature-icon">
                <Icon name="shield" size={16} />
              </span>
              <span>Khóa API lưu an toàn phía server, phân quyền Supabase RLS</span>
            </div>
          </div>
        </div>

        <p style={{ fontSize: 12.5, color: '#a8bce6' }}>
          Cloudflare Workers · Supabase PostgreSQL · Meta Messenger Platform
        </p>
      </section>

      <section className="auth-form-side">
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <span className="brand-logo">
              <Icon name="message" size={17} />
            </span>
            <span>
              NotiQ Studio
              <span className="brand-sub">Messenger AI Assistant</span>
            </span>
          </div>

          <div style={{ marginBottom: 22 }}>
            <h1 className="page-title" style={{ fontSize: 22 }}>
              Đăng nhập quản trị
            </h1>
            <p className="page-subtitle">
              Sử dụng tài khoản quản trị viên hoặc nhân viên được cấp quyền.
            </p>
          </div>

          {!configured && (
            <div className="notice">
              <Icon name="alert" size={17} />
              <span>
                Chưa phát hiện biến môi trường Supabase. Hãy tạo file{' '}
                <code className="code-inline">.env.local</code> từ{' '}
                <code className="code-inline">.env.example</code> rồi khởi động lại server.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                className="input"
                type="email"
                placeholder="admin@notiqstudio.com"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="password">Mật khẩu</label>
              <input
                id="password"
                className="input"
                type="password"
                placeholder="Nhập mật khẩu"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && (
              <div className="notice notice-danger" style={{ padding: '10px 12px' }}>
                <Icon name="alert" size={16} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', padding: '11px 16px', marginTop: 4 }}
              disabled={loading}
            >
              {loading ? 'Đang xác thực...' : 'Đăng nhập'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
