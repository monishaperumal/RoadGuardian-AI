import { useState, useEffect } from 'react';
import { FileText, Filter, ChevronDown, ThumbsUp, Image, Clock, MapPin } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import api, { getImageUrl } from '../lib/api';
import type { Incident } from '../types';
import { formatDistanceToNow, format } from 'date-fns';
import { clsx } from 'clsx';

const HAZARD_LABELS: Record<string, string> = {
  pothole: 'Pothole', accident: 'Accident', waterlogging: 'Flooding',
  poor_lighting: 'Poor Lighting', roadblock: 'Roadblock', debris: 'Debris',
  construction: 'Construction', animal: 'Animal', other: 'Other',
};

const STATUS_STEPS = ['submitted', 'under_review', 'verified', 'resolved'];

function StatusTracker({ status }: { status: string }) {
  if (status === 'rejected') {
    return <span className="text-xs px-2 py-1 rounded-full status-rejected">Rejected</span>;
  }
  const currentIdx = STATUS_STEPS.indexOf(status);
  return (
    <div className="flex items-center gap-1">
      {STATUS_STEPS.map((step, idx) => (
        <div key={step} className="flex items-center gap-1">
          <div className={clsx(
            'w-2 h-2 rounded-full transition-all duration-300',
            idx <= currentIdx ? 'bg-cyan-400' : 'bg-white/20'
          )} title={step.replace('_', ' ')} />
          {idx < STATUS_STEPS.length - 1 && (
            <div className={clsx('h-0.5 w-4', idx < currentIdx ? 'bg-cyan-400' : 'bg-white/20')} />
          )}
        </div>
      ))}
      <span className={`text-xs px-2 py-0.5 rounded-full ml-1 status-${status}`}>
        {status.replace('_', ' ')}
      </span>
    </div>
  );
}

export default function MyReportsPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ status: '', severity: '', page: 1 });
  const [total, setTotal] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadReports = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        my_reports: 'true',
        page: filters.page.toString(),
        limit: '10'
      });
      if (filters.status) params.append('status', filters.status);
      if (filters.severity) params.append('severity', filters.severity);
      const res = await api.get(`/incidents?${params}`);
      setIncidents(res.data.incidents);
      setTotal(res.data.pagination.total);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadReports(); }, [filters]);

  const handleUpvote = async (id: string) => {
    try {
      const res = await api.post(`/incidents/${id}/upvote`);
      setIncidents(prev => prev.map(inc => inc.id === id ? { ...inc, upvotes: res.data.upvotes } : inc));
    } catch {}
  };

  return (
    <DashboardLayout>
      <div className="flex items-start justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="page-header">My Reports</h1>
          <p className="text-gray-400 text-sm">{total} total reports submitted</p>
        </div>
        <a href="/report" className="btn-primary flex items-center gap-2">
          <FileText size={16} /> New Report
        </a>
      </div>

      {/* Filters */}
      <div className="glass-card p-4 mb-6 flex flex-wrap gap-4">
        <div className="flex items-center gap-2 text-gray-400 text-sm"><Filter size={14} /> Filter:</div>
        <select className="select-field w-auto text-sm py-2" value={filters.status} onChange={e => setFilters(p => ({ ...p, status: e.target.value, page: 1 }))}>
          <option value="">All Statuses</option>
          <option value="submitted">Submitted</option>
          <option value="under_review">Under Review</option>
          <option value="verified">Verified</option>
          <option value="resolved">Resolved</option>
          <option value="rejected">Rejected</option>
        </select>
        <select className="select-field w-auto text-sm py-2" value={filters.severity} onChange={e => setFilters(p => ({ ...p, severity: e.target.value, page: 1 }))}>
          <option value="">All Severities</option>
          <option value="low">Low</option>
          <option value="moderate">Moderate</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><LoadingSpinner size="lg" label="Loading reports..." /></div>
      ) : incidents.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <FileText size={48} className="text-gray-600 mx-auto mb-4" />
          <h3 className="text-white font-semibold mb-2">No reports found</h3>
          <p className="text-gray-400 text-sm mb-6">You haven't submitted any incident reports yet, or no reports match your filters.</p>
          <a href="/report" className="btn-primary inline-flex items-center gap-2">Report a Hazard</a>
        </div>
      ) : (
        <div className="space-y-4">
          {incidents.map(inc => (
            <div key={inc.id} className="glass-card overflow-hidden hover:border-white/20 transition-all duration-300">
              <div
                className="p-5 cursor-pointer"
                onClick={() => setExpandedId(expandedId === inc.id ? null : inc.id)}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      <span className="text-white font-semibold">{HAZARD_LABELS[inc.hazard_type]}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full severity-${inc.severity}`}>{inc.severity}</span>
                    </div>
                    <p className="text-gray-400 text-sm truncate">{inc.description}</p>
                    <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                      <span className="flex items-center gap-1"><MapPin size={10} /> {inc.location_address}</span>
                      <span className="flex items-center gap-1"><Clock size={10} /> {formatDistanceToNow(new Date(inc.created_at), { addSuffix: true })}</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2 flex-shrink-0">
                    <StatusTracker status={inc.status} />
                    <div className="flex items-center gap-3">
                      {inc.image_url && <Image size={14} className="text-gray-500" />}
                      <button onClick={e => { e.stopPropagation(); handleUpvote(inc.id); }}
                        className="flex items-center gap-1 text-xs text-gray-500 hover:text-cyan-400 transition-colors">
                        <ThumbsUp size={12} /> {inc.upvotes}
                      </button>
                      <ChevronDown size={14} className={`text-gray-500 transition-transform duration-200 ${expandedId === inc.id ? 'rotate-180' : ''}`} />
                    </div>
                  </div>
                </div>
              </div>

              {expandedId === inc.id && (
                <div className="px-5 pb-5 border-t border-white/10 pt-4 animate-fade-in space-y-3">
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                    <div><span className="text-gray-500">Report ID:</span><br /><span className="text-gray-300 font-mono">{inc.id.slice(0, 8)}...</span></div>
                    <div><span className="text-gray-500">Incident Time:</span><br /><span className="text-gray-300">{format(new Date(inc.incident_time), 'PPp')}</span></div>
                    <div><span className="text-gray-500">Submitted:</span><br /><span className="text-gray-300">{format(new Date(inc.created_at), 'PPp')}</span></div>
                  </div>
                  {inc.admin_notes && (
                    <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-sm">
                      <p className="text-blue-400 font-medium text-xs mb-1">Admin Notes:</p>
                      <p className="text-gray-300">{inc.admin_notes}</p>
                    </div>
                  )}
                  {inc.image_url && (
                    <div>
                      <p className="text-gray-500 text-xs mb-2">Attached Photo:</p>
                      <img src={getImageUrl(inc.image_url)} alt="Incident" className="max-h-48 rounded-xl object-cover" />
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {/* Pagination */}
          <div className="flex justify-center gap-3 pt-4">
            <button onClick={() => setFilters(p => ({ ...p, page: p.page - 1 }))} disabled={filters.page === 1} className="btn-secondary py-2 px-4 text-sm disabled:opacity-40">
              Previous
            </button>
            <span className="text-gray-400 text-sm flex items-center">Page {filters.page}</span>
            <button onClick={() => setFilters(p => ({ ...p, page: p.page + 1 }))} disabled={incidents.length < 10} className="btn-secondary py-2 px-4 text-sm disabled:opacity-40">
              Next
            </button>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
