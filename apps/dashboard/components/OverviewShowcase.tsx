'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Icon } from './Icons';

type StoryTab = 'intro' | 'purpose' | 'products' | 'mission';

const TABS: Array<{
  id: StoryTab;
  label: string;
  icon: Parameters<typeof Icon>[0]['name'];
}> = [
  { id: 'intro', label: 'Dự án này làm gì', icon: 'sparkles' },
  { id: 'purpose', label: 'Mục đích là gì', icon: 'chart' },
  { id: 'products', label: 'Sản phẩm gồm những gì', icon: 'package' },
  { id: 'mission', label: 'Sứ mệnh', icon: 'shield' },
];

export interface OverviewStats {
  conversationCount: number;
  messageCount: number;
  productCount: number;
  kbCount: number;
  openHandoffs: number;
  pendingOrders: number;
  botEnabled: boolean;
  activeModel: string;
  sampleProducts: Array<{
    id: string;
    name: string;
    price: number;
    currency: string;
    description: string | null;
  }>;
}

export function OverviewShowcase({ stats }: { stats: OverviewStats }) {
  const [activeTab, setActiveTab] = useState<StoryTab>('intro');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Section 1: Giới thiệu dự án */}
      <section className="hero-showcase reveal-section">
        <div>
          <span className="hero-kicker">
            <Icon name="sparkles" size={14} />
            <span>NotiQ Studio · Messenger AI Assistant</span>
          </span>
          <h2>Nền tảng trợ lý AI Facebook Messenger tự chủ mã nguồn &amp; dữ liệu</h2>
          <p>
            <strong>NotiQ Studio</strong> là hệ thống chatbot thông minh dành riêng cho Fanpage
            Facebook, kết nối trực tiếp Meta Messenger Platform API, Cloudflare Workers, Supabase
            PostgreSQL và Gemini AI — giúp tư vấn tự nhiên, chốt đơn tự động từ dữ liệu thật và
            chuyển giao mượt mà cho nhân viên.
          </p>
          <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
            <Link href="/orders" className="btn btn-primary">
              <Icon name="orders" size={16} />
              <span>Xem đơn hàng ({stats.pendingOrders} chờ soạn)</span>
            </Link>
            <Link
              href="/analytics"
              className="btn btn-secondary"
              style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderColor: 'rgba(255,255,255,0.28)' }}
            >
              <Icon name="chart" size={16} />
              <span>Phân tích dữ liệu</span>
            </Link>
          </div>
        </div>

        <div className="hero-stats-box">
          <div className="hero-stat-item">
            <div className="hero-stat-label">Hội thoại đã tiếp nhận</div>
            <div className="hero-stat-value">{stats.conversationCount}</div>
          </div>
          <div className="hero-stat-item">
            <div className="hero-stat-label">Tin nhắn xử lý</div>
            <div className="hero-stat-value">{stats.messageCount}</div>
          </div>
          <div className="hero-stat-item">
            <div className="hero-stat-label">Sản phẩm đang bật</div>
            <div className="hero-stat-value">{stats.productCount}</div>
          </div>
          <div className="hero-stat-item">
            <div className="hero-stat-label">Trạng thái AI</div>
            <div className="hero-stat-value" style={{ fontSize: 15, marginTop: 6 }}>
              {stats.botEnabled ? 'Đang hoạt động 24/7' : 'Đang tạm dừng'}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Chuyển cảnh mượt giữa 4 phần cốt lõi */}
      <section className="card reveal-section reveal-delay-1">
        <div className="story-tabs" role="tablist" aria-label="Giới thiệu chi tiết dự án">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`story-tab${activeTab === tab.id ? ' active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon name={tab.icon} size={15} />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* key={activeTab} triggers crisp tabContentSwap entrance on every switch */}
        <div key={activeTab} className="story-panel" role="tabpanel">
          {activeTab === 'intro' && (
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 17, color: 'var(--dark)' }}>
                Dự án này làm gì?
              </h3>
              <p className="muted" style={{ fontSize: 14, margin: 0 }}>
                Hệ thống tự động hóa toàn bộ quy trình tiếp nhận, tư vấn và chốt đơn qua Facebook
                Messenger trên hạ tầng Cloud 24/7 mà không cần cài đặt ManyChat hay nền tảng trung gian.
              </p>
              <div className="pillar-grid">
                <div className="pillar-card">
                  <h4>1. Tiếp nhận &amp; bảo vệ Webhook</h4>
                  <p>
                    Cloudflare Worker nhận sự kiện từ Meta, xác minh chữ ký HMAC-SHA256, loại bỏ echo
                    và chống xử lý trùng lặp tin nhắn.
                  </p>
                </div>
                <div className="pillar-card">
                  <h4>2. Tư vấn có căn cứ bằng Gemini AI</h4>
                  <p>
                    Trước khi trả lời, hệ thống truy vấn bảng sản phẩm và FAQ thật từ Supabase để AI
                    không bao giờ tự bịa giá, tồn kho hay chính sách.
                  </p>
                </div>
                <div className="pillar-card">
                  <h4>3. Chốt đơn &amp; thu thập thông tin</h4>
                  <p>
                    Khi khách đặt mua, bot thu thập đủ họ tên, SĐT, email, địa chỉ giao hàng, tính tổng
                    tiền từ DB và gửi đơn thẳng về Dashboard.
                  </p>
                </div>
                <div className="pillar-card">
                  <h4>4. Chuyển giao nhân viên (Human Handoff)</h4>
                  <p>
                    Khi gặp khiếu nại, thanh toán hoặc yêu cầu gặp người thật, bot tự động tạm dừng để
                    nhân viên tiếp quản ngay trong Hộp thư.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'purpose' && (
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 17, color: 'var(--dark)' }}>
                Mục đích của dự án
              </h3>
              <p className="muted" style={{ fontSize: 14, margin: 0 }}>
                Xây dựng kênh chăm sóc khách hàng và bán hàng trực tiếp trên Messenger vừa thông minh
                như nhân viên tư vấn, vừa kiểm soát chặt chẽ dữ liệu và chi phí vận hành.
              </p>
              <div className="pillar-grid">
                <div className="pillar-card">
                  <h4>Tự chủ hoàn toàn mã nguồn &amp; dữ liệu</h4>
                  <p>
                    Toàn bộ lịch sử hội thoại, danh sách khách hàng, sản phẩm và đơn hàng thuộc quyền sở
                    hữu của bạn trên Supabase PostgreSQL.
                  </p>
                </div>
                <div className="pillar-card">
                  <h4>Phản hồi tức thì 24/7</h4>
                  <p>
                    Không bỏ lỡ khách nhắn ngoài giờ hành chính; duy trì tốc độ phản hồi vài giây trên
                    Cloudflare Edge toàn cầu.
                  </p>
                </div>
                <div className="pillar-card">
                  <h4>Phân tích &amp; cải thiện liên tục</h4>
                  <p>
                    Đo lường tỷ lệ chuyển đổi mua/tham khảo, khung giờ cao điểm và dùng AI rà soát điểm
                    thiếu sót hoặc rủi ro chính sách.
                  </p>
                </div>
                <div className="pillar-card">
                  <h4>Tối ưu chi phí &amp; dễ thay thế</h4>
                  <p>
                    Tận dụng Free Tier của Cloudflare, Vercel, Supabase và Gemini; kiến trúc tách lớp giúp
                    dễ đổi model AI hoặc database về sau.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'products' && (
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 17, color: 'var(--dark)' }}>
                Sản phẩm &amp; Hệ sinh thái gồm những gì?
              </h3>
              <p className="muted" style={{ fontSize: 14, margin: 0 }}>
                Dự án gồm 4 thành phần kỹ thuật cốt lõi phối hợp cùng danh mục sản phẩm thực tế của
                Fanpage:
              </p>
              <div className="pillar-grid">
                <div className="pillar-card">
                  <h4>Cloudflare Worker (Backend Webhook)</h4>
                  <p>Xử lý sự kiện Meta, kiểm tra chữ ký, điều phối AI, tạo đơn và gọi Send API.</p>
                </div>
                <div className="pillar-card">
                  <h4>Next.js Dashboard (Quản trị Web)</h4>
                  <p>
                    Quản lý Hộp thư, Đơn hàng, Sản phẩm, FAQ, Cấu hình AI và Phân tích dữ liệu trên
                    Vercel.
                  </p>
                </div>
                <div className="pillar-card">
                  <h4>Supabase PostgreSQL + RLS</h4>
                  <p>Lưu trữ an toàn khách hàng, hội thoại, sản phẩm, đơn hàng với phân quyền chặt chẽ.</p>
                </div>
                <div className="pillar-card">
                  <h4>Gemini AI Engine ({stats.activeModel})</h4>
                  <p>Hiểu ý định tiếng Việt tự nhiên, giữ đúng ranh giới dữ liệu và hỗ trợ đánh giá CSKH.</p>
                </div>
              </div>

              <div style={{ marginTop: 18 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 10,
                  }}
                >
                  <strong style={{ fontSize: 13.5 }}>
                    Sản phẩm đang kinh doanh trên hệ thống ({stats.productCount})
                  </strong>
                  <Link href="/products" style={{ color: 'var(--primary)', fontSize: 13, fontWeight: 600 }}>
                    Quản lý sản phẩm
                  </Link>
                </div>
                {stats.sampleProducts.length === 0 ? (
                  <div className="notice notice-info" style={{ marginBottom: 0 }}>
                    <Icon name="package" size={16} />
                    <span>Chưa có sản phẩm nào đang bật. Hãy thêm sản phẩm ở mục Sản phẩm.</span>
                  </div>
                ) : (
                  <div className="quick-list">
                    {stats.sampleProducts.map((p) => (
                      <div key={p.id} className="quick-item" style={{ padding: '10px 14px' }}>
                        <div>
                          <div style={{ fontWeight: 600 }}>{p.name}</div>
                          {p.description && <div className="muted">{p.description}</div>}
                        </div>
                        <span className="badge badge-blue tabular">
                          {Number(p.price).toLocaleString('vi-VN')} {p.currency}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'mission' && (
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 17, color: 'var(--dark)' }}>
                Sứ mệnh của NotiQ Studio
              </h3>
              <p className="muted" style={{ fontSize: 14, margin: 0 }}>
                Biến AI thành người đồng hành đáng tin cậy của đội ngũ bán hàng — trung thực về dữ
                liệu, tôn trọng quyền riêng tư khách hàng và tuân thủ chuẩn mực nền tảng.
              </p>
              <div className="pillar-grid">
                <div className="pillar-card">
                  <h4>Minh bạch &amp; không ảo giác</h4>
                  <p>
                    AI chỉ tư vấn đúng giá, đúng tồn kho và đúng chính sách do quản trị viên cung cấp; mọi
                    thông tin chưa rõ đều được xác nhận lại.
                  </p>
                </div>
                <div className="pillar-card">
                  <h4>Bảo mật mặc định (Security by Default)</h4>
                  <p>
                    Khóa API, Page Token chỉ lưu ở server-side; dữ liệu cá nhân (SĐT, email) được ẩn
                    trước khi đưa vào phân tích AI.
                  </p>
                </div>
                <div className="pillar-card">
                  <h4>Con người luôn làm chủ</h4>
                  <p>
                    Bot hỗ trợ phần lặp lại, nhân viên tập trung xử lý tình huống nhạy cảm và chốt đơn
                    nhờ công cụ soạn đơn tinh gọn.
                  </p>
                </div>
                <div className="pillar-card">
                  <h4>Tuân thủ chính sách Meta</h4>
                  <p>
                    Tôn trọng cửa sổ nhắn tin 24 giờ, không spam quảng cáo và sẵn sàng quy trình bảo vệ
                    dữ liệu người dùng.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Section 3: Lối tắt điều hành nhanh */}
      <section className="two-col-grid reveal-section reveal-delay-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Icon name="activity" size={16} />
              <span>Quy trình vận hành khép kín</span>
            </h2>
            <span className="badge badge-blue">4 bước tự động</span>
          </div>
          <div className="card-body">
            <div className="flow-steps">
              <div className="flow-step">
                <span className="flow-step-num">1</span>
                <h4>Nhận tin</h4>
                <p>Meta Webhook đẩy tin nhắn khách về Cloudflare Worker.</p>
              </div>
              <div className="flow-step">
                <span className="flow-step-num">2</span>
                <h4>Tra cứu</h4>
                <p>Lấy sản phẩm &amp; FAQ thật từ Supabase PostgreSQL.</p>
              </div>
              <div className="flow-step">
                <span className="flow-step-num">3</span>
                <h4>Tư vấn / Chốt</h4>
                <p>Gemini AI trả lời, thu đủ 4 thông tin và tạo đơn tự động.</p>
              </div>
              <div className="flow-step">
                <span className="flow-step-num">4</span>
                <h4>Soạn &amp; Đo lường</h4>
                <p>Nhân viên soạn đơn và phân tích cải thiện trên Dashboard.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Icon name="sliders" size={16} />
              <span>Truy cập nhanh</span>
            </h2>
          </div>
          <div className="card-body">
            <div className="quick-list">
              <Link href="/inbox" className="quick-item">
                <div className="quick-item-left">
                  <div className="kpi-icon warning" style={{ width: 38, height: 38 }}>
                    <Icon name="inbox" size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600 }}>Hộp thư &amp; Handoff</div>
                    <div className="muted">
                      {stats.openHandoffs > 0
                        ? `${stats.openHandoffs} hội thoại đang chờ nhân viên`
                        : 'Theo dõi hội thoại trực tiếp'}
                    </div>
                  </div>
                </div>
                <Icon name="chevronRight" size={16} />
              </Link>

              <Link href="/knowledge" className="quick-item">
                <div className="quick-item-left">
                  <div className="kpi-icon success" style={{ width: 38, height: 38 }}>
                    <Icon name="book" size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600 }}>FAQ &amp; Kiến thức</div>
                    <div className="muted">{stats.kbCount} mục kiến thức đang hoạt động</div>
                  </div>
                </div>
                <Icon name="chevronRight" size={16} />
              </Link>

              <Link href="/settings" className="quick-item">
                <div className="quick-item-left">
                  <div className="kpi-icon info" style={{ width: 38, height: 38 }}>
                    <Icon name="sliders" size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600 }}>Cấu hình AI</div>
                    <div className="muted">Model: {stats.activeModel}</div>
                  </div>
                </div>
                <Icon name="chevronRight" size={16} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
