'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/hooks/useAuth';
import HeartLoader from '@/components/HeartLoader';
import { Users, BookHeart, LayoutDashboard, LogOut, ShieldAlert, Sparkles, Coins, HandCoins, Bell, Clock, Lightbulb, Receipt } from 'lucide-react';
import { authFetch } from '@/lib/auth-fetch';

const ADMIN_EMAIL = process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? '';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isAuthorized, setIsAuthorized] = useState(false);
  // Open "paid but still locked" reports: a red count on the nav item.
  const [openReports, setOpenReports] = useState(0);

  useEffect(() => {
    if (!isAuthorized) return;
    authFetch('/api/admin/payment-reports?status=open')
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => setOpenReports(b?.openCount ?? 0))
      .catch(() => {});
  }, [isAuthorized, pathname]);

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push('/login');
      } else if (!ADMIN_EMAIL?.split(',').map((email) => email.trim()).includes(user.email || '')) {
        setIsAuthorized(false);
      } else {
        setIsAuthorized(true);
      }
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <HeartLoader message="กำลังตรวจสอบสิทธิ์..." size="lg" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (!isAuthorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center p-8 bg-white rounded-2xl shadow-lg max-w-md">
          <ShieldAlert size={64} className="mx-auto text-red-500 mb-4" />
          <h1 className="text-2xl font-bold text-gray-800 mb-2">ไม่มีสิทธิ์เข้าถึง</h1>
          <p className="text-gray-600 mb-6">
            คุณไม่มีสิทธิ์เข้าถึงหน้านี้ กรุณาติดต่อผู้ดูแลระบบ
          </p>
          <p className="text-sm text-gray-400 mb-4">
            Logged in as: {user.email}
          </p>
          <div className="flex gap-3 justify-center">
            <Link
              href="/dashboard"
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
            >
              กลับหน้าหลัก
            </Link>
            <button
              onClick={() => signOut()}
              className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/admin/insights', label: 'Insights', icon: Lightbulb },
    { href: '/admin/engagement', label: 'Time in App', icon: Clock },
    { href: '/admin/users', label: 'Users', icon: Users },
    { href: '/admin/payment-reports', label: 'Payment Reports', icon: Receipt, badge: openReports },
    { href: '/admin/referral-claims', label: 'Referral Claims', icon: HandCoins },
    { href: '/admin/credits', label: 'Credits', icon: Coins },
    { href: '/admin/cartoons', label: 'Cartoons', icon: Sparkles },
    { href: '/admin/notifications', label: 'Notifications', icon: Bell },
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-gray-200 fixed h-full">
        <div className="p-6 border-b border-gray-200">
          <h1 className="text-xl font-bold text-gray-800">Admin Panel</h1>
          <p className="text-sm text-gray-500 mt-1">{user.email}</p>
        </div>

        <nav className="p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${isActive
                  ? 'bg-pink-50 text-pink-600'
                  : 'text-gray-600 hover:bg-gray-50'
                  }`}
              >
                <Icon size={20} />
                <span className="font-medium">{item.label}</span>
                {'badge' in item && item.badge ? (
                  <span className="ml-auto min-w-6 px-1.5 py-0.5 rounded-full bg-red-500 text-white text-xs text-center">
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-gray-200">
          <button
            onClick={() => signOut()}
            className="flex items-center gap-3 px-4 py-3 w-full text-gray-600 hover:bg-gray-50 rounded-lg transition-colors"
          >
            <LogOut size={20} />
            <span className="font-medium">ออกจากระบบ</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 ml-64 p-8">
        {children}
      </main>
    </div>
  );
}
