'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
import { Icon } from './Icons';

const NAV_GROUPS = [
  {
    heading: 'Điều khiển',
    items: [
      { href: '/', label: 'Tổng quan', icon: 'home' as const },
      { href: '/inbox', label: 'Hộp thư & Handoff', icon: 'inbox' as const },
      { href: '/orders', label: 'Đơn hàng', icon: 'orders' as const },
    ],
  },
  {
    heading: 'Dữ liệu AI',
    items: [
      { href: '/products', label: 'Sản phẩm', icon: 'package' as const },
      { href: '/knowledge', label: 'FAQ / Kiến thức', icon: 'book' as const },
      { href: '/analytics', label: 'Phân tích dữ liệu', icon: 'chart' as const },
    ],
  },
  {
    heading: 'Hệ thống',
    items: [
      { href: '/settings', label: 'Cấu hình AI', icon: 'sliders' as const },
      { href: '/integrations', label: 'Tích hợp', icon: 'plug' as const },
      { href: '/audit', label: 'Nhật ký hoạt động', icon: 'activity' as const },
    ],
  },
];

export function DashboardShell({
  title,
  subtitle,
  icon = 'home',
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: Parameters<typeof Icon>[0]['name'];
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('notiq-sidebar-collapsed');
      if (saved === '1') setSidebarCollapsed(true);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  function handleToggleSidebar() {
    if (typeof window !== 'undefined' && window.innerWidth <= 960) {
      setMobileOpen((prev) => !prev);
      return;
    }
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('notiq-sidebar-collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
      router.push('/login');
      router.refresh();
    }
  }

  return (
    <div className={`app-shell${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
      <header className="app-header">
        <div className="header-brand">
          <Link href="/" className="brand-mark">
            <span className="brand-logo">
              <Icon name="message" size={17} />
            </span>
            <span>
              NotiQ Studio
              <span className="brand-sub">Quản lí dự án</span>
            </span>
          </Link>
        </div>

        <div className="header-content">
          <div className="header-left">
            <button
              type="button"
              className="sidebar-toggle-btn"
              aria-label="Bật hoặc ẩn thanh menu trái"
              title="Bật / thu gọn menu"
              onClick={handleToggleSidebar}
            >
              <Icon name={mobileOpen ? 'close' : 'menu'} size={18} />
            </button>
            <span className="status-pill">
              <span className="status-dot" />
              <span className="status-pill-text">Cloudflare Worker đang hoạt động</span>
            </span>
          </div>

          <div className="header-right">
            <Link href="/inbox" className="btn btn-secondary btn-sm">
              <Icon name="inbox" size={15} />
              <span className="user-chip-label">Mở hộp thư</span>
            </Link>
            <div className="user-chip">
              <span className="avatar-circle">A</span>
              <span className="user-chip-label">Quản trị viên</span>
            </div>
          </div>
        </div>
      </header>

      <div className="app-body">
        <div
          className={`sidebar-backdrop${mobileOpen ? ' open' : ''}`}
          onClick={() => setMobileOpen(false)}
        />

        <aside className={`app-sidebar${mobileOpen ? ' open' : ''}`} aria-label="Điều hướng chính">
          {NAV_GROUPS.map((group) => (
            <div className="nav-section" key={group.heading}>
              <div className="nav-heading">{group.heading}</div>
              {group.items.map((item) => {
                const isActive =
                  item.href === '/'
                    ? pathname === '/'
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`nav-link${isActive ? ' active' : ''}`}
                    onClick={() => setMobileOpen(false)}
                  >
                    <Icon name={item.icon} size={17} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}

          <div className="sidebar-footer">
            <Link href="/privacy" className="nav-link" onClick={() => setMobileOpen(false)}>
              <Icon name="shield" size={16} />
              <span>Chính sách bảo mật</span>
            </Link>
            <Link href="/data-deletion" className="nav-link" onClick={() => setMobileOpen(false)}>
              <Icon name="trash" size={16} />
              <span>Xóa dữ liệu</span>
            </Link>
            <button type="button" className="sidebar-signout" onClick={handleSignOut}>
              <Icon name="logout" size={16} />
              <span>Đăng xuất</span>
            </button>
          </div>
        </aside>

        <div className="app-main">
          <div className="page-title-band">
            <div className="page-title-left">
              <div className="page-icon-box">
                <Icon name={icon} size={24} />
              </div>
              <div>
                <h1 className="page-title">{title}</h1>
                {subtitle && <p className="page-subtitle">{subtitle}</p>}
              </div>
            </div>
            {actions && <div className="page-actions">{actions}</div>}
          </div>

          <main className="main-inner">{children}</main>
        </div>
      </div>
    </div>
  );
}
