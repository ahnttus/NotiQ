import { DashboardShell } from '@/components/DashboardShell';
import { Icon } from '@/components/Icons';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

export default async function AuditPage() {
  const supabase = await createSupabaseServerClient();
  let logs: Array<{
    id: string;
    action: string;
    metadata: Record<string, unknown>;
    created_at: string;
  }> = [];

  if (supabase) {
    const { data } = await supabase
      .from('audit_logs')
      .select('id, action, metadata, created_at')
      .order('created_at', { ascending: false })
      .limit(50);
    logs = (data as typeof logs) || [];
  }

  return (
    <DashboardShell
      title="Nhật ký hoạt động"
      subtitle="Theo dõi thao tác quản trị, thay đổi cấu hình AI và lượt chuyển nhân viên (không lưu secret)."
      icon="activity"
    >
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Icon name="activity" size={16} />
            <span>50 sự kiện gần nhất</span>
          </h2>
          <span className="badge badge-blue tabular">{logs.length} dòng</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Hành động</th>
                <th>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="muted tabular" style={{ whiteSpace: 'nowrap' }}>
                    {new Date(log.created_at).toLocaleString('vi-VN')}
                  </td>
                  <td>
                    <span className="badge badge-neutral">{log.action}</span>
                  </td>
                  <td>
                    <code className="code-inline">{JSON.stringify(log.metadata)}</code>
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={3}>
                    <div className="empty-state">
                      <strong>Chưa có nhật ký nào</strong>
                      <span className="muted">
                        Các thao tác như lưu cấu hình AI, tiếp quản hội thoại hoặc trả lời khách sẽ được ghi lại tại đây.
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
