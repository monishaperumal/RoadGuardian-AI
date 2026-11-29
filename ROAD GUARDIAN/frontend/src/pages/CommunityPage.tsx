import { useState, useEffect } from 'react';
import { BarChart2, Map, Users, TrendingUp, AlertTriangle, CheckCircle, Activity } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import DashboardLayout from '../components/DashboardLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import api from '../lib/api';
import type { IncidentStats } from '../types';

const HAZARD_LABELS: Record<string, string> = {
  pothole: 'Pothole', accident: 'Accident', waterlogging: 'Flooding',
  poor_lighting: 'Poor Lighting', roadblock: 'Roadblock', debris: 'Debris',
  construction: 'Construction', animal: 'Animal', other: 'Other',
};
const COLORS = ['#06b6d4', '#14b8a6', '#22c55e', '#eab308', '#f97316', '#ef4444', '#a855f7', '#ec4899', '#64748b'];
const SEVERITY_COLORS: Record<string, string> = { low: '#22c55e', moderate: '#eab308', high: '#f97316', critical: '#ef4444' };

export default function CommunityPage() {
  const [stats, setStats] = useState<IncidentStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/incidents/stats').then(res => setStats(res.data)).finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <DashboardLayout>
      <div className="flex justify-center py-24"><LoadingSpinner size="lg" label="Loading community data..." /></div>
    </DashboardLayout>
  );

  const resolvedPct = stats ? Math.round((stats.resolved / Math.max(stats.total, 1)) * 100) : 0;

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="page-header">Community Safety Intelligence</h1>
        <p className="text-gray-400 text-sm">Aggregated road safety data from community reports</p>
      </div>

      {/* Overview stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { icon: BarChart2, label: 'Total Reports', value: stats?.total ?? 0, color: 'text-cyan-400', bg: 'bg-cyan-500/10' },
          { icon: Activity, label: 'This Week', value: stats?.recent ?? 0, color: 'text-blue-400', bg: 'bg-blue-500/10' },
          { icon: CheckCircle, label: 'Resolved', value: stats?.resolved ?? 0, color: 'text-green-400', bg: 'bg-green-500/10' },
          { icon: TrendingUp, label: 'Resolution Rate', value: `${resolvedPct}%`, color: 'text-teal-400', bg: 'bg-teal-500/10' },
        ].map(stat => (
          <div key={stat.label} className="glass-card p-5">
            <div className={`w-10 h-10 rounded-xl ${stat.bg} flex items-center justify-center mb-3`}>
              <stat.icon size={18} className={stat.color} />
            </div>
            <div className={`text-2xl font-bold ${stat.color}`}>{stat.value}</div>
            <div className="text-gray-400 text-xs mt-1">{stat.label}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-6">
        {/* Hazard types chart */}
        <div className="glass-card p-6">
          <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
            <Map size={16} className="text-cyan-400" /> Hazards by Type
          </h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={(stats?.byType || []).map(d => ({ name: HAZARD_LABELS[d.hazard_type] || d.hazard_type, count: d.count }))}>
              <XAxis dataKey="name" tick={{ fill: '#9ca3af', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#9ca3af', fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: '#0d1629', border: '1px solid rgba(34,211,238,0.3)', borderRadius: 8, color: '#e2e8f0' }} />
              <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                {(stats?.byType || []).map((_, idx) => (
                  <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Severity pie */}
        <div className="glass-card p-6">
          <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
            <AlertTriangle size={16} className="text-cyan-400" /> Severity Distribution
          </h3>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie data={(stats?.bySeverity || []).map(d => ({ name: d.severity.charAt(0).toUpperCase() + d.severity.slice(1), value: d.count, severity: d.severity }))}
                cx="50%" cy="50%" outerRadius={90} dataKey="value" label={({ name, value }) => `${name}: ${value}`} labelLine={false}>
                {(stats?.bySeverity || []).map((entry, idx) => (
                  <Cell key={idx} fill={SEVERITY_COLORS[entry.severity]} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ background: '#0d1629', border: '1px solid rgba(34,211,238,0.3)', borderRadius: 8, color: '#e2e8f0' }} />
              <Legend formatter={(value) => <span style={{ color: '#9ca3af' }}>{value}</span>} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Status breakdown */}
      <div className="glass-card p-6 mb-6">
        <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
          <Users size={16} className="text-cyan-400" /> Report Status Breakdown
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {(stats?.byStatus || []).map(item => {
            const pct = Math.round((item.count / Math.max(stats?.total || 1, 1)) * 100);
            return (
              <div key={item.status} className={`p-4 rounded-xl text-center status-${item.status}`}>
                <div className="text-2xl font-bold">{item.count}</div>
                <div className="text-xs mt-1 capitalize">{item.status.replace('_', ' ')}</div>
                <div className="text-xs opacity-70 mt-0.5">{pct}%</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Community note */}
      <div className="glass-card p-5 border-amber-500/20">
        <p className="text-amber-400 text-xs flex items-start gap-2">
          <AlertTriangle size={12} className="flex-shrink-0 mt-0.5" />
          All data shown represents community-submitted reports. Statistics are derived from actual stored reports.
          Unverified reports should be treated as community observations, not confirmed incidents.
        </p>
      </div>
    </DashboardLayout>
  );
}
