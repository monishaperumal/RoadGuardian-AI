import { useState, useEffect } from 'react';
import { Bell, CheckCheck, Info, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import api from '../lib/api';
import type { Notification } from '../types';
import { formatDistanceToNow } from 'date-fns';
import { clsx } from 'clsx';

const TYPE_ICONS = {
  info: Info,
  success: CheckCircle,
  warning: AlertTriangle,
  error: XCircle,
};
const TYPE_COLORS = {
  info: 'text-blue-400 bg-blue-500/10',
  success: 'text-green-400 bg-green-500/10',
  warning: 'text-amber-400 bg-amber-500/10',
  error: 'text-red-400 bg-red-500/10',
};

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = async () => {
    try {
      const res = await api.get('/users/notifications');
      setNotifications(res.data.notifications);
      setUnreadCount(res.data.unreadCount);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const markRead = async (id: string) => {
    await api.put(`/users/notifications/${id}/read`);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: 1 } : n));
    setUnreadCount(prev => Math.max(0, prev - 1));
  };

  const markAllRead = async () => {
    await api.put('/users/notifications/read-all');
    setNotifications(prev => prev.map(n => ({ ...n, is_read: 1 })));
    setUnreadCount(0);
  };

  return (
    <DashboardLayout>
      <div className="flex items-start justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="page-header">Notifications</h1>
          <p className="text-gray-400 text-sm">{unreadCount} unread notifications</p>
        </div>
        {unreadCount > 0 && (
          <button onClick={markAllRead} className="btn-secondary flex items-center gap-2 text-sm py-2">
            <CheckCheck size={16} /> Mark All Read
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><LoadingSpinner size="lg" label="Loading notifications..." /></div>
      ) : notifications.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Bell size={48} className="text-gray-600 mx-auto mb-4" />
          <h3 className="text-white font-semibold mb-2">No notifications</h3>
          <p className="text-gray-400 text-sm">You're all caught up! Notifications about your reports and area hazards will appear here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map(notif => {
            const Icon = TYPE_ICONS[notif.type];
            return (
              <div key={notif.id}
                onClick={() => !notif.is_read && markRead(notif.id)}
                className={clsx(
                  'glass-card p-4 flex items-start gap-4 cursor-pointer hover:border-white/20 transition-all duration-200',
                  !notif.is_read && 'border-cyan-500/20 bg-white/3'
                )}>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${TYPE_COLORS[notif.type]}`}>
                  <Icon size={18} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className={clsx('font-medium text-sm', notif.is_read ? 'text-gray-300' : 'text-white')}>
                      {notif.title}
                    </h3>
                    {!notif.is_read && <div className="w-2 h-2 rounded-full bg-cyan-400 flex-shrink-0 mt-1" />}
                  </div>
                  <p className="text-gray-400 text-xs mt-1">{notif.message}</p>
                  <p className="text-gray-600 text-xs mt-2">
                    {formatDistanceToNow(new Date(notif.created_at), { addSuffix: true })}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
