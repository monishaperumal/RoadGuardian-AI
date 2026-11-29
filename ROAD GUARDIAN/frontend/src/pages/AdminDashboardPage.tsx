import { useState, useEffect } from 'react';
import {
  Shield, Users, AlertTriangle, CheckCircle, Search,
  Filter, Eye, TrendingUp, Activity, RefreshCw, ChevronDown, ChevronUp,
  Building2, Plus, Trash2, Edit3
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import DashboardLayout from '../components/DashboardLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import api, { getImageUrl } from '../lib/api';
import type { Incident, Authority } from '../types';
import { formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';
import { clsx } from 'clsx';

const HAZARD_LABELS: Record<string, string> = {
  pothole: 'Pothole', accident: 'Accident', waterlogging: 'Flooding',
  poor_lighting: 'Poor Lighting', roadblock: 'Roadblock', debris: 'Debris',
  construction: 'Construction', animal: 'Animal', other: 'Other',
};
const SEVERITY_COLORS: Record<string, string> = {
  low: '#22c55e', moderate: '#eab308', high: '#f97316', critical: '#ef4444'
};

interface DashboardStats {
  users: number; activeUsers: number; totalIncidents: number;
  pendingReview: number; resolvedIncidents: number; recentIncidents: number;
  byType: { hazard_type: string; count: number }[];
  byStatus: { status: string; count: number }[];
  bySeverity: { severity: string; count: number }[];
}

export default function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'incidents' | 'users' | 'authorities'>('overview');
  const [dashStats, setDashStats] = useState<DashboardStats | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [users, setUsers] = useState<{ id: string; full_name: string; email: string; role: string; is_active: number; created_at: string }[]>([]);
  const [authorities, setAuthorities] = useState<Authority[]>([]);
  const [editingAuthId, setEditingAuthId] = useState<string | null>(null);
  const [authForm, setAuthForm] = useState({
    state: '', district: '', municipality: '', area: '',
    department: '', officer_designation: '', officer_name: '', official_email: '',
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [expandedIncident, setExpandedIncident] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  useEffect(() => { loadDashboard(); }, []);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [statsRes, incRes] = await Promise.all([
        api.get('/admin/dashboard'),
        api.get('/admin/incidents?limit=20'),
      ]);
      setDashStats(statsRes.data.stats);
      setIncidents(incRes.data.incidents);
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async () => {
    const res = await api.get('/admin/users?limit=30');
    setUsers(res.data.users);
  };

  const loadAuthorities = async () => {
    const res = await api.get('/authorities?include_inactive=true');
    setAuthorities(res.data.authorities || []);
  };

  const saveAuthority = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingAuthId) {
        const res = await api.put(`/authorities/${editingAuthId}`, { ...authForm, is_demo: 0 });
        setAuthorities(prev => prev.map(a => a.id === editingAuthId ? res.data.authority : a));
        toast.success('Authority updated');
      } else {
        const res = await api.post('/authorities', { ...authForm, is_demo: 0 });
        setAuthorities(prev => [res.data.authority, ...prev]);
        toast.success('Authority added to directory');
      }
      setEditingAuthId(null);
      setAuthForm({
        state: '', district: '', municipality: '', area: '',
        department: '', officer_designation: '', officer_name: '', official_email: '',
      });
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to save authority');
    }
  };

  const deleteAuthority = async (id: string) => {
    try {
      await api.delete(`/authorities/${id}`);
      setAuthorities(prev => prev.filter(a => a.id !== id));
      toast.success('Authority deleted');
    } catch {
      toast.error('Failed to delete authority');
    }
  };

  const updateStatus = async (id: string, status: string) => {
    setUpdating(id);
    try {
      await api.put(`/admin/incidents/${id}/status`, { status, notes });
      setIncidents(prev => prev.map(inc => inc.id === id ? { ...inc, status: status as Incident['status'], admin_notes: notes } : inc));
      setExpandedIncident(null);
      setNotes('');
      toast.success(`Status updated to "${status}"`);
    } catch {
      toast.error('Failed to update status');
    } finally {
      setUpdating(null);
    }
  };

  const updateRole = async (userId: string, role: string) => {
    try {
      await api.put(`/admin/users/${userId}/role`, { role });
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role } : u));
      toast.success(`Role updated to "${role}"`);
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to update role');
    }
  };

  const filteredIncidents = incidents.filter(inc => {
    const matchSearch = !search || inc.description.toLowerCase().includes(search.toLowerCase()) || inc.location_address.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !statusFilter || inc.status === statusFilter;
    return matchSearch && matchStatus;
  });

  if (loading) return (
    <DashboardLayout>
      <div className="flex justify-center py-24"><LoadingSpinner size="lg" label="Loading admin panel..." /></div>
    </DashboardLayout>
  );

  return (
    <DashboardLayout>
      <div className="mb-6 flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="page-header flex items-center gap-2">
            <Shield size={24} className="text-cyan-400" /> Admin Dashboard
          </h1>
          <p className="text-gray-400 text-sm">Manage incidents, users, and platform oversight</p>
        </div>
        <button onClick={loadDashboard} className="btn-secondary flex items-center gap-2 text-sm">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* Tab navigation */}
      <div className="flex flex-wrap gap-2 mb-6 p-1 glass-card w-fit">
        {[
          { id: 'overview', label: 'Overview', icon: TrendingUp },
          { id: 'incidents', label: 'Incidents', icon: AlertTriangle },
          { id: 'users', label: 'Users', icon: Users },
          { id: 'authorities', label: 'Authorities', icon: Building2 },
        ].map(tab => (
          <button key={tab.id} onClick={() => {
            setActiveTab(tab.id as typeof activeTab);
            if (tab.id === 'users') loadUsers();
            if (tab.id === 'authorities') loadAuthorities();
          }}
            className={clsx(
              'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200',
              activeTab === tab.id ? 'bg-gradient-to-r from-cyan-500 to-teal-500 text-white' : 'text-gray-400 hover:text-white'
            )}>
            <tab.icon size={14} />{tab.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && dashStats && (
        <div className="space-y-6 animate-fade-in">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { label: 'Total Users', value: dashStats.users, icon: Users, color: 'text-cyan-400 bg-cyan-500/10' },
              { label: 'Total Reports', value: dashStats.totalIncidents, icon: AlertTriangle, color: 'text-orange-400 bg-orange-500/10' },
              { label: 'Pending Review', value: dashStats.pendingReview, icon: Eye, color: 'text-yellow-400 bg-yellow-500/10' },
              { label: 'This Week', value: dashStats.recentIncidents, icon: Activity, color: 'text-blue-400 bg-blue-500/10' },
              { label: 'Resolved', value: dashStats.resolvedIncidents, icon: CheckCircle, color: 'text-green-400 bg-green-500/10' },
              { label: 'Active Users', value: dashStats.activeUsers, icon: Shield, color: 'text-purple-400 bg-purple-500/10' },
            ].map(stat => (
              <div key={stat.label} className="glass-card p-5">
                <div className={`w-10 h-10 rounded-xl ${stat.color.split(' ')[1]} flex items-center justify-center mb-3`}>
                  <stat.icon size={18} className={stat.color.split(' ')[0]} />
                </div>
                <div className={`text-3xl font-bold ${stat.color.split(' ')[0]}`}>{stat.value}</div>
                <div className="text-gray-400 text-xs mt-1">{stat.label}</div>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="glass-card p-6">
              <h3 className="text-white font-semibold mb-4">Hazards by Type</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={dashStats.byType.map(d => ({ name: HAZARD_LABELS[d.hazard_type] || d.hazard_type, count: d.count }))}>
                  <XAxis dataKey="name" tick={{ fill: '#9ca3af', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#9ca3af', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: '#0d1629', border: '1px solid rgba(34,211,238,0.3)', borderRadius: 8, color: '#e2e8f0' }} />
                  <Bar dataKey="count" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="glass-card p-6">
              <h3 className="text-white font-semibold mb-4">Severity Breakdown</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={dashStats.bySeverity.map(d => ({ name: d.severity.charAt(0).toUpperCase() + d.severity.slice(1), count: d.count, sev: d.severity }))}>
                  <XAxis dataKey="name" tick={{ fill: '#9ca3af', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#9ca3af', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: '#0d1629', border: '1px solid rgba(34,211,238,0.3)', borderRadius: 8, color: '#e2e8f0' }} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {dashStats.bySeverity.map((entry, idx) => <Cell key={idx} fill={SEVERITY_COLORS[entry.severity]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* INCIDENTS TAB */}
      {activeTab === 'incidents' && (
        <div className="space-y-4 animate-fade-in">
          <div className="glass-card p-4 flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-48">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input value={search} onChange={e => setSearch(e.target.value)}
                className="input-field pl-9 text-sm py-2" placeholder="Search incidents..." />
            </div>
            <div className="flex items-center gap-2">
              <Filter size={14} className="text-gray-400" />
              <select className="select-field text-sm py-2 w-auto" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="">All Statuses</option>
                <option value="submitted">Submitted</option>
                <option value="under_review">Under Review</option>
                <option value="verified">Verified</option>
                <option value="resolved">Resolved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          <div className="space-y-3">
            {filteredIncidents.map(inc => (
              <div key={inc.id} className="glass-card overflow-hidden hover:border-white/20 transition-all">
                <div className="p-4 cursor-pointer" onClick={() => setExpandedIncident(expandedIncident === inc.id ? null : inc.id)}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="text-white font-medium text-sm">{HAZARD_LABELS[inc.hazard_type]}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full severity-${inc.severity}`}>{inc.severity}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full status-${inc.status}`}>{inc.status.replace('_', ' ')}</span>
                      </div>
                      <p className="text-gray-400 text-xs truncate">{inc.description}</p>
                      <p className="text-gray-500 text-xs mt-1">
                        📍 {inc.location_address} · by {(inc as Incident & { reporter_name?: string }).reporter_name} · {formatDistanceToNow(new Date(inc.created_at), { addSuffix: true })}
                      </p>
                    </div>
                    {expandedIncident === inc.id ? <ChevronUp size={16} className="text-gray-500 flex-shrink-0" /> : <ChevronDown size={16} className="text-gray-500 flex-shrink-0" />}
                  </div>
                </div>

                {expandedIncident === inc.id && (
                  <div className="px-4 pb-4 border-t border-white/10 pt-4 space-y-4 animate-fade-in">
                    <p className="text-gray-300 text-sm">{inc.description}</p>

                    {inc.image_url && (
                      <img src={getImageUrl(inc.image_url)} alt="Incident" className="max-h-40 rounded-xl object-cover" />
                    )}

                    <div>
                      <label className="text-xs text-gray-400 mb-1 block">Admin Notes (optional)</label>
                      <textarea value={notes} onChange={e => setNotes(e.target.value)}
                        className="input-field text-sm" rows={2} placeholder="Add review notes..." />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {['under_review', 'verified', 'resolved', 'rejected'].map(status => (
                        <button key={status} onClick={() => updateStatus(inc.id, status)}
                          disabled={updating === inc.id || inc.status === status}
                          className={clsx(
                            'px-3 py-1.5 text-xs rounded-xl border font-medium transition-all duration-200 disabled:opacity-40',
                            status === 'resolved' ? 'bg-green-500/20 border-green-500/40 text-green-400 hover:bg-green-500/30' :
                            status === 'rejected' ? 'bg-red-500/20 border-red-500/40 text-red-400 hover:bg-red-500/30' :
                            status === 'verified' ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-400 hover:bg-cyan-500/30' :
                            'bg-yellow-500/20 border-yellow-500/40 text-yellow-400 hover:bg-yellow-500/30'
                          )}>
                          {updating === inc.id ? '...' : status.replace('_', ' ').charAt(0).toUpperCase() + status.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {filteredIncidents.length === 0 && (
              <div className="glass-card p-12 text-center">
                <AlertTriangle size={36} className="text-gray-600 mx-auto mb-3" />
                <p className="text-gray-400">No incidents match your filters</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* USERS TAB */}
      {activeTab === 'users' && (
        <div className="space-y-3 animate-fade-in">
          {users.length === 0 ? (
            <div className="flex justify-center py-16"><LoadingSpinner size="md" label="Loading users..." /></div>
          ) : users.map(u => (
            <div key={u.id} className="glass-card p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-500 to-teal-500 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                  {u.full_name.charAt(0)}
                </div>
                <div>
                  <p className="text-white text-sm font-medium">{u.full_name}</p>
                  <p className="text-gray-400 text-xs">{u.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {u.is_active === 0 && <span className="text-xs text-red-400 bg-red-500/10 px-2 py-0.5 rounded-full">Inactive</span>}
                <select
                  value={u.role}
                  onChange={e => updateRole(u.id, e.target.value)}
                  className="select-field text-xs py-1.5 px-2 w-auto"
                >
                  <option value="user">User</option>
                  <option value="responder">Responder</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* AUTHORITIES DIRECTORY TAB */}
      {activeTab === 'authorities' && (
        <div className="space-y-6 animate-fade-in">
          <form onSubmit={saveAuthority} className="glass-card p-5 space-y-4">
            <h3 className="text-white font-semibold text-sm flex items-center gap-2">
              <Plus size={15} className="text-cyan-400" />
              {editingAuthId ? 'Edit Authority Directory Entry' : 'Add Authority Directory Entry'}
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input required value={authForm.state} onChange={e => setAuthForm(p => ({ ...p, state: e.target.value }))} className="input-field py-2 text-xs" placeholder="State *" />
              <input required value={authForm.district} onChange={e => setAuthForm(p => ({ ...p, district: e.target.value }))} className="input-field py-2 text-xs" placeholder="District *" />
              <input required value={authForm.municipality} onChange={e => setAuthForm(p => ({ ...p, municipality: e.target.value }))} className="input-field py-2 text-xs" placeholder="Municipality / Corporation *" />
              <input required value={authForm.area} onChange={e => setAuthForm(p => ({ ...p, area: e.target.value }))} className="input-field py-2 text-xs" placeholder="Area / Locality *" />
              <input required value={authForm.department} onChange={e => setAuthForm(p => ({ ...p, department: e.target.value }))} className="input-field py-2 text-xs" placeholder="Department *" />
              <input required value={authForm.officer_designation} onChange={e => setAuthForm(p => ({ ...p, officer_designation: e.target.value }))} className="input-field py-2 text-xs" placeholder="Officer Designation *" />
              <input required value={authForm.officer_name} onChange={e => setAuthForm(p => ({ ...p, officer_name: e.target.value }))} className="input-field py-2 text-xs" placeholder="Officer Name *" />
              <input required type="email" value={authForm.official_email} onChange={e => setAuthForm(p => ({ ...p, official_email: e.target.value }))} className="input-field py-2 text-xs" placeholder="Official Email *" />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary py-2 px-4 text-xs">
                {editingAuthId ? 'Update Authority' : 'Add Authority'}
              </button>
              {editingAuthId && (
                <button type="button" onClick={() => {
                  setEditingAuthId(null);
                  setAuthForm({ state: '', district: '', municipality: '', area: '', department: '', officer_designation: '', officer_name: '', official_email: '' });
                }} className="btn-secondary py-2 px-4 text-xs">
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="space-y-3">
            {authorities.map(auth => (
              <div key={auth.id} className="glass-card p-4 flex items-start justify-between gap-4 flex-wrap">
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-white font-semibold text-sm">{auth.area}, {auth.district}</span>
                    <span className="text-gray-400">({auth.state})</span>
                    {auth.is_demo === 1 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px]">Demo Data</span>
                    )}
                  </div>
                  <p className="text-gray-300">{auth.municipality} — {auth.department}</p>
                  <p className="text-gray-400">{auth.officer_name} · {auth.officer_designation}</p>
                  <p className="text-cyan-400 font-mono">{auth.official_email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setEditingAuthId(auth.id);
                      setAuthForm({
                        state: auth.state,
                        district: auth.district,
                        municipality: auth.municipality,
                        area: auth.area,
                        department: auth.department,
                        officer_designation: auth.officer_designation,
                        officer_name: auth.officer_name,
                        official_email: auth.official_email,
                      });
                    }}
                    className="btn-secondary py-1.5 px-3 text-xs flex items-center gap-1"
                  >
                    <Edit3 size={12} /> Edit
                  </button>
                  <button
                    onClick={() => deleteAuthority(auth.id)}
                    className="btn-danger py-1.5 px-3 text-xs flex items-center gap-1"
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
