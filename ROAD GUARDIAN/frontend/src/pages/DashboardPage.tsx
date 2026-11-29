import { useState, useEffect, lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, MessageSquare, Map, Navigation, Shield, TrendingUp,
  FileText, CheckCircle, Clock, ArrowRight, Zap, Activity, Send, ClipboardList
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import DashboardLayout from '../components/DashboardLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import api from '../lib/api';
import type { IncidentStats, Incident } from '../types';
import { formatDistanceToNow } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const SEVERITY_COLORS: Record<string, string> = {
  low: '#22c55e',
  moderate: '#eab308',
  high: '#f97316',
  critical: '#ef4444',
};

const HAZARD_LABELS: Record<string, string> = {
  pothole: 'Pothole',
  accident: 'Accident',
  waterlogging: 'Flooding',
  poor_lighting: 'Poor Lighting',
  roadblock: 'Roadblock',
  debris: 'Debris',
  construction: 'Construction',
  animal: 'Animal',
  other: 'Other',
};

function StatCard({ icon: Icon, label, value, sub, color }: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string; value: string | number; sub?: string; color: string;
}) {
  return (
    <div className="glass-card p-5 hover:border-white/20 transition-all duration-300">
      <div className="flex items-start justify-between mb-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color}`}>
          <Icon size={18} className="text-white" />
        </div>
      </div>
      <div className="text-2xl font-bold text-white mb-1">{value}</div>
      <div className="text-gray-400 text-sm">{label}</div>
      {sub && <div className="text-xs text-gray-500 mt-1">{sub}</div>}
    </div>
  );
}

function QuickAction({ icon: Icon, label, desc, to, color }: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string; desc: string; to: string; color: string;
}) {
  return (
    <Link to={to} className="glass-card-hover p-5 flex items-center gap-4 group">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${color} group-hover:scale-110 transition-transform duration-300`}>
        <Icon size={20} className="text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-white font-medium text-sm">{label}</div>
        <div className="text-gray-400 text-xs mt-0.5">{desc}</div>
      </div>
      <ArrowRight size={16} className="text-gray-500 group-hover:text-cyan-400 group-hover:translate-x-1 transition-all duration-200" />
    </Link>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<IncidentStats | null>(null);
  const [recentIncidents, setRecentIncidents] = useState<Incident[]>([]);
  const [myIncidents, setMyIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        const [statsRes, recentRes, myRes] = await Promise.all([
          api.get('/incidents/stats'),
          api.get('/incidents?limit=5'),
          api.get('/incidents?my_reports=true&limit=5'),
        ]);
        setStats(statsRes.data);
        setRecentIncidents(recentRes.data.incidents);
        setMyIncidents(myRes.data.incidents);
      } catch (err) {
        console.error('Dashboard load error:', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const getHour = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  };

  return (
    <DashboardLayout>
      {/* Header */}
      <div className="mb-8 flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white">{getHour()}, {user?.full_name?.split(' ')[0]} 👋</h1>
          <p className="text-gray-400 mt-1">Here's your road safety overview</p>
        </div>
        <Link to="/report" className="btn-primary flex items-center gap-2">
          <AlertTriangle size={16} /> Report Hazard
        </Link>
      </div>

      {loading ? (
        <div className="flex justify-center py-24"><LoadingSpinner size="lg" label="Loading dashboard..." /></div>
      ) : (
        <div className="space-y-8 animate-fade-in">
          {/* Stats grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard icon={Activity} label="Total Reports" value={stats?.total ?? 0} sub="Community-wide" color="bg-cyan-500/20" />
            <StatCard icon={Clock} label="This Week" value={stats?.recent ?? 0} sub="New incidents" color="bg-blue-500/20" />
            <StatCard icon={CheckCircle} label="Resolved" value={stats?.resolved ?? 0} sub="Cleared hazards" color="bg-green-500/20" />
            <StatCard icon={TrendingUp} label="Under Review" value={stats?.byStatus?.find(s => s.status === 'under_review')?.count ?? 0} sub="Being verified" color="bg-orange-500/20" />
          </div>

          {/* Quick actions */}
          <div>
            <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <Zap size={18} className="text-cyan-400" /> Quick Actions
            </h2>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              <QuickAction icon={MessageSquare} label="Guardian AI Chat" desc="Ask about road safety" to="/ai-chat" color="bg-gradient-to-br from-cyan-500 to-teal-500" />
              <QuickAction icon={Map} label="Live Hazard Map" desc="View active hazards" to="/hazard-map" color="bg-gradient-to-br from-blue-500 to-cyan-500" />
              <QuickAction icon={Navigation} label="Safe Route Planner" desc="Compare route safety" to="/route-planner" color="bg-gradient-to-br from-teal-500 to-green-500" />
              <QuickAction icon={AlertTriangle} label="Report Incident" desc="Flag a road hazard" to="/report" color="bg-gradient-to-br from-orange-500 to-amber-500" />
              <QuickAction icon={Send} label="Authority Pothole Agent" desc="Email road authorities" to="/pothole-complaint" color="bg-gradient-to-br from-cyan-500 to-blue-600" />
              <QuickAction icon={ClipboardList} label="Complaint History" desc="Track & map complaints" to="/complaints" color="bg-gradient-to-br from-indigo-500 to-cyan-500" />
              <QuickAction icon={Shield} label="Emergency SOS" desc="Safety guidance & contacts" to="/profile" color="bg-gradient-to-br from-red-500 to-orange-500" />
              <QuickAction icon={FileText} label="My Reports" desc="Track your submissions" to="/my-reports" color="bg-gradient-to-br from-purple-500 to-pink-500" />
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            {/* Hazard Type Chart */}
            {stats?.byType && stats.byType.length > 0 && (
              <div className="glass-card p-6">
                <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
                  <TrendingUp size={16} className="text-cyan-400" /> Hazards by Type
                </h3>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={stats.byType.slice(0, 6).map(d => ({ name: HAZARD_LABELS[d.hazard_type] || d.hazard_type, count: d.count }))}>
                    <XAxis dataKey="name" tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: '#0d1629', border: '1px solid rgba(34,211,238,0.3)', borderRadius: 8, color: '#e2e8f0' }} />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]} fill="#06b6d4" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Severity breakdown */}
            {stats?.bySeverity && (
              <div className="glass-card p-6">
                <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
                  <Activity size={16} className="text-cyan-400" /> Severity Breakdown
                </h3>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={stats.bySeverity.map(d => ({ name: d.severity.charAt(0).toUpperCase() + d.severity.slice(1), count: d.count, severity: d.severity }))}>
                    <XAxis dataKey="name" tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: '#0d1629', border: '1px solid rgba(34,211,238,0.3)', borderRadius: 8, color: '#e2e8f0' }} />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                      {stats.bySeverity.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={SEVERITY_COLORS[entry.severity]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            {/* Recent community incidents */}
            <div className="glass-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-white font-semibold flex items-center gap-2">
                  <Map size={16} className="text-cyan-400" /> Recent Hazards
                </h3>
                <Link to="/hazard-map" className="text-cyan-400 text-xs hover:text-cyan-300 flex items-center gap-1">
                  View Map <ArrowRight size={12} />
                </Link>
              </div>
              <div className="space-y-3">
                {recentIncidents.length === 0 ? (
                  <p className="text-gray-500 text-sm text-center py-4">No recent incidents</p>
                ) : recentIncidents.map((inc) => (
                  <div key={inc.id} className="flex items-start gap-3 p-3 rounded-xl bg-white/3 hover:bg-white/5 transition-colors">
                    <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${SEVERITY_COLORS[inc.severity] ? '' : ''}`}
                      style={{ backgroundColor: SEVERITY_COLORS[inc.severity] }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-sm font-medium truncate">{HAZARD_LABELS[inc.hazard_type]}</p>
                      <p className="text-gray-400 text-xs truncate">{inc.location_address}</p>
                      <p className="text-gray-500 text-xs mt-0.5">{formatDistanceToNow(new Date(inc.created_at), { addSuffix: true })}</p>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full status-${inc.status}`}>
                      {inc.status.replace('_', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* My reports */}
            <div className="glass-card p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-white font-semibold flex items-center gap-2">
                  <FileText size={16} className="text-cyan-400" /> My Reports
                </h3>
                <Link to="/my-reports" className="text-cyan-400 text-xs hover:text-cyan-300 flex items-center gap-1">
                  View All <ArrowRight size={12} />
                </Link>
              </div>
              <div className="space-y-3">
                {myIncidents.length === 0 ? (
                  <div className="text-center py-6">
                    <AlertTriangle size={32} className="text-gray-600 mx-auto mb-2" />
                    <p className="text-gray-500 text-sm">No reports yet</p>
                    <Link to="/report" className="text-cyan-400 text-xs hover:text-cyan-300 mt-1 inline-block">
                      Report your first hazard →
                    </Link>
                  </div>
                ) : myIncidents.map((inc) => (
                  <div key={inc.id} className="flex items-start gap-3 p-3 rounded-xl bg-white/3 hover:bg-white/5 transition-colors">
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-sm font-medium truncate">{HAZARD_LABELS[inc.hazard_type]}</p>
                      <p className="text-gray-400 text-xs truncate">{inc.location_address}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className={`text-xs px-2 py-0.5 rounded-full severity-${inc.severity}`}>
                        {inc.severity}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full status-${inc.status}`}>
                        {inc.status.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
