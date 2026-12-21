import { DashboardShell } from '@/components/DashboardShell';
import { Icon } from '@/components/Icons';

export const dynamic = 'force-dynamic';

export default function IntegrationsPage() {
  const hasSupabase = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const hasWorkerUrl = Boolean(process.env.WEBHOOK_WORKER_URL);
  const hasAdminSecret = Boolean(process.env.WEBHOOK_ADMIN_API_SECRET);

  const items = [
    {
      name: 'Supabase (Dashboard Client)',
      ok: hasSupabase,
      scope: 'Browser + Server',
      note: 'Sử dụng URL và Publishable/Anon Key (tuân thủ chính sách RLS).',
    },
    {
      name: 'Cloudflare Worker Webhook URL',
      ok: hasWorkerUrl,
      scope: 'Server-only',
      note: 'Dùng để chuyển tiếp tin nhắn khi nhân viên trả lời từ mục Hộp thư.',
    },
    {
      name: 'Worker Admin API Secret',
      ok: hasAdminSecret,
      scope: 'Server-only',
      note: 'Khóa bảo mật khớp với ADMIN_API_SECRET trên Worker, không lộ ra trình duyệt.',
    },
  ];

  return (
    <DashboardShell
      title="Trạng thái tích hợp"
      subtitle="Kiểm tra kết nối các dịch vụ backend (không hiển thị giá trị bí mật)."
      icon="plug"
    >
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Icon name="plug" size={16} />
            <span>Kết nối từ Dashboard</span>
          </h2>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thành phần</th>
                <th>Phạm vi</th>
                <th>Trạng thái</th>
                <th>Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.name}>
                  <td>
                    <strong style={{ color: 'var(--dark)' }}>{item.name}</strong>
                  </td>
                  <td>
                    <span className="badge badge-neutral">{item.scope}</span>
                  </td>
                  <td>
                    <span className={`badge ${item.ok ? 'badge-green' : 'badge-yellow'}`}>
                      {item.ok ? 'Đã cấu hình' : 'Chưa cấu hình'}
                    </span>
                  </td>
                  <td className="muted">{item.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="notice notice-info">
        <Icon name="shield" size={17} />
        <span>
          Các secret quan trọng (<code className="code-inline">META_APP_SECRET</code>,{' '}
          <code className="code-inline">META_VERIFY_TOKEN</code>,{' '}
          <code className="code-inline">META_PAGE_ACCESS_TOKEN</code>,{' '}
          <code className="code-inline">GEMINI_API_KEY</code> và{' '}
          <code className="code-inline">SUPABASE_SERVICE_ROLE_KEY</code>) chỉ được lưu an toàn
          trong Cloudflare Worker Secrets.
        </span>
      </div>
    </DashboardShell>
  );
}
