import React, { useEffect, useRef, useState } from 'react';
import { Bell, Megaphone, Vote, Wallet, UserPlus, FileSignature, CalendarCheck, Wrench, Inbox } from 'lucide-react';
import { api } from '../../api/client';

const ICONS: Record<string, React.ElementType> = {
  announcement: Megaphone,
  poll: Vote,
  due_payment: Wallet,
  visitor: UserPlus,
  document_request: FileSignature,
  booking: CalendarCheck,
  assignment: Wrench,
};

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

// A nav-item-styled bell that lives in the sidebar below the page links — opens a
// dropdown of recent notifications rather than navigating anywhere, since what's
// "new" (an announcement, a poll, a due update) isn't tied to any one page.
export const NotificationBell: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const refreshCount = async () => {
    try {
      const res = await api.getUnreadNotificationCount();
      setUnreadCount(res.data?.count || 0);
    } catch {
      // Silent — a failed unread-count poll shouldn't disrupt the rest of the UI.
    }
  };

  useEffect(() => {
    refreshCount();
    const interval = setInterval(refreshCount, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) {
      try {
        const res = await api.getNotifications();
        setNotifications(res.data || []);
      } catch {
        setNotifications([]);
      }
    }
  };

  const handleMarkRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    try {
      await api.markNotificationRead(id);
    } catch {
      // Best-effort — a failed ack isn't worth surfacing an error for.
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
    setUnreadCount(0);
    try {
      await api.markAllNotificationsRead();
    } catch {
      // Best-effort.
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={handleToggle}
        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-white hover:shadow-md transition-all duration-300 ease-smooth"
      >
        <span className="flex items-center gap-3">
          <span className="relative">
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
            )}
          </span>
          Notifications
        </span>
        {unreadCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold leading-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1 w-80 max-h-96 overflow-y-auto bg-white rounded-xl border border-slate-200 shadow-2xl z-40 animate-fade-in">
          <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white">
            <span className="text-xs font-display font-semibold text-slate-800">Notifications</span>
            {unreadCount > 0 && (
              <button onClick={handleMarkAllRead} className="text-[11px] font-semibold text-forest-600 hover:text-forest-700">
                Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="p-8 text-center">
              <Inbox className="h-6 w-6 text-slate-300 mx-auto mb-2" />
              <p className="text-xs text-slate-400">No notifications yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => {
                const Icon = ICONS[n.type] || Bell;
                const isUnread = !n.read_at;
                return (
                  <button
                    key={n.id}
                    onClick={() => isUnread && handleMarkRead(n.id)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-2.5 transition-colors ${
                      isUnread ? 'bg-forest-50/40 hover:bg-forest-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className={`icon-tile shrink-0 ${isUnread ? 'bg-forest-100' : 'bg-slate-100'}`}>
                      <Icon className={`h-4 w-4 ${isUnread ? 'text-forest-600' : 'text-slate-500'}`} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-xs ${isUnread ? 'font-semibold text-slate-900' : 'font-medium text-slate-600'}`}>
                        {n.title}
                      </span>
                      <span className="block text-[11px] text-slate-500 mt-0.5 line-clamp-2">{n.body}</span>
                      <span className="block text-[10px] text-slate-400 mt-1">{timeAgo(n.created_at)}</span>
                    </span>
                    {isUnread && <span className="h-1.5 w-1.5 rounded-full bg-rose-500 shrink-0 mt-1.5" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
