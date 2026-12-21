import Link from 'next/link';
import { Icon } from '@/components/Icons';

export default function PrivacyPolicyPage() {
  return (
    <main className="public-wrap">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
        <div className="page-icon-box">
          <Icon name="shield" size={24} />
        </div>
        <div>
          <h1>Chính sách quyền riêng tư</h1>
          <p className="muted" style={{ margin: 0 }}>
            Cập nhật lần cuối: 2026 — NotiQ Studio · Messenger AI Assistant
          </p>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <h2 style={{ marginTop: 0 }}>1. Dữ liệu chúng tôi thu thập</h2>
          <p>
            Khi bạn nhắn tin cho Fanpage qua Facebook Messenger, hệ thống chỉ tiếp nhận Page-Scoped
            ID (PSID), nội dung tin nhắn bạn gửi và thời gian gửi để phản hồi hỗ trợ khách hàng.
          </p>
          <h2>2. Mục đích sử dụng</h2>
          <p>
            Dữ liệu được dùng để trả lời câu hỏi, tra cứu thông tin sản phẩm/chính sách và chuyển
            hội thoại cho nhân viên hỗ trợ khi cần. Chúng tôi không bán dữ liệu cho bên thứ ba.
          </p>
          <h2>3. Bảo mật và lưu trữ</h2>
          <p>
            Thông tin khóa API và token được lưu an toàn ở phía máy chủ. Cơ sở dữ liệu áp dụng phân
            quyền truy cập (Row Level Security) và chỉ nhân viên có quyền mới được xem hội thoại.
          </p>
          <h2>4. Xóa dữ liệu</h2>
          <p>
            Bạn có thể yêu cầu xóa lịch sử tin nhắn bất kỳ lúc nào theo hướng dẫn tại trang{' '}
            <Link href="/data-deletion" style={{ color: 'var(--primary)', fontWeight: 600 }}>
              Hướng dẫn xóa dữ liệu
            </Link>
            .
          </p>
        </div>
      </div>

      <Link href="/" className="btn btn-secondary">
        Quay về trang quản trị
      </Link>
    </main>
  );
}
