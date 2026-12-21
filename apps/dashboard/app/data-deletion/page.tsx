import Link from 'next/link';
import { Icon } from '@/components/Icons';

export default function DataDeletionPage() {
  return (
    <main className="public-wrap">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
        <div className="page-icon-box">
          <Icon name="trash" size={24} />
        </div>
        <div>
          <h1>Hướng dẫn xóa dữ liệu người dùng</h1>
          <p className="muted" style={{ margin: 0 }}>
            NotiQ Studio · Messenger AI Assistant
          </p>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <p style={{ marginTop: 0 }}>
            Nếu bạn muốn xóa toàn bộ dữ liệu hội thoại Messenger đã lưu trong hệ thống, vui lòng
            thực hiện một trong hai cách sau:
          </p>
          <ol style={{ lineHeight: 1.8 }}>
            <li>
              Nhắn tin trực tiếp cho Fanpage với nội dung:{' '}
              <strong>&quot;Yêu cầu xóa dữ liệu&quot;</strong>.
            </li>
            <li>
              Gửi email yêu cầu đến quản trị viên Fanpage kèm tên hiển thị Facebook và thời gian
              tương tác gần nhất để xác minh.
            </li>
          </ol>
          <p className="muted" style={{ marginBottom: 0 }}>
            Sau khi xác minh, quản trị viên sẽ xóa bản ghi khách hàng, hội thoại và tin nhắn liên
            quan trong cơ sở dữ liệu Supabase (cascade delete).
          </p>
        </div>
      </div>

      <Link href="/" className="btn btn-secondary">
        Quay về trang quản trị
      </Link>
    </main>
  );
}
