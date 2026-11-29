import { useState, useEffect } from 'react';
import { Navigation, MapPin, Clock, AlertTriangle, Shield, Info, Search, Bookmark, BookmarkCheck } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import { divIcon } from 'leaflet';
import DashboardLayout from '../components/DashboardLayout';
import api from '../lib/api';
import toast from 'react-hot-toast';
import 'leaflet/dist/leaflet.css';

interface RouteHazard {
  id?: string;
  type: string;
  severity: string;
  location: string;
  lat: number;
  lng: number;
}

interface PlannedRoute {
  id: string;
  name: string;
  distance: string;
  duration: string;
  safetyScore: number;
  color: string;
  hazards: RouteHazard[];
  description: string;
  path: [number, number][];
}

const HAZARD_LABELS: Record<string, string> = {
  pothole: 'Pothole',
  poor_lighting: 'Poor Lighting',
  waterlogging: 'Flooding',
  accident: 'Accident',
  roadblock: 'Roadblock',
  debris: 'Debris',
  construction: 'Construction',
  animal: 'Animal',
  other: 'Other Hazard',
};

const SEVERITY_COLORS: Record<string, string> = {
  low: '#22c55e',
  moderate: '#eab308',
  high: '#f97316',
  critical: '#ef4444',
};

function SafetyGauge({ score }: { score: number }) {
  const color = score >= 80 ? '#22c55e' : score >= 60 ? '#eab308' : score >= 40 ? '#f97316' : '#ef4444';
  const label = score >= 80 ? 'Safe' : score >= 60 ? 'Moderate' : score >= 40 ? 'Caution' : 'High Risk';
  return (
    <div className="flex items-center gap-3">
      <div className="relative w-12 h-12">
        <svg className="w-12 h-12 -rotate-90" viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
          <circle
            cx="18"
            cy="18"
            r="15"
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeDasharray={`${(score / 100) * 94} 94`}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center text-xs font-bold" style={{ color }}>
          {score}
        </div>
      </div>
      <div>
        <div className="text-white text-sm font-medium">{label}</div>
        <div className="text-gray-400 text-xs">Safety Score</div>
      </div>
    </div>
  );
}

function RecenterRouteMap({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points && points.length > 0) {
      map.fitBounds(points, { padding: [40, 40], maxZoom: 14 });
    }
  }, [points, map]);
  return null;
}

export default function RoutePlannerPage() {
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [routes, setRoutes] = useState<PlannedRoute[]>([]);
  const [selectedRoute, setSelectedRoute] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [savedRouteIds, setSavedRouteIds] = useState<string[]>([]);
  const [savingRoute, setSavingRoute] = useState(false);
  const [dataSource, setDataSource] = useState<string>('database');

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!origin.trim() || !destination.trim()) return;
    setLoading(true);

    try {
      const res = await api.post('/routes/plan', { origin, destination });
      setRoutes(res.data.routes || []);
      setSelectedRoute(res.data.routes?.[0]?.id || null);
      setDataSource(res.data.source || 'live_database_correlation');
      setSearched(true);
      toast.success('Route safety analyzed based on real hazard records!');
    } catch {
      toast.error('Could not reach routing intelligence. Please check your backend connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveRoute = async (route: PlannedRoute) => {
    setSavingRoute(true);
    try {
      await api.post('/users/saved-routes', {
        name: route.name,
        origin,
        destination,
        originCoords: route.path[0],
        destinationCoords: route.path[route.path.length - 1],
      });
      setSavedRouteIds((prev) => [...prev, route.id]);
      toast.success('Route saved to your profile!');
    } catch {
      toast.error('Failed to save route');
    } finally {
      setSavingRoute(false);
    }
  };

  const selected = routes.find((r) => r.id === selectedRoute);

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="page-header">AI Safe Route Planner</h1>
        <p className="text-gray-400 text-sm">
          Compare route alternatives using live database hazards and predictive safety scoring
        </p>
      </div>

      {/* Search form */}
      <div className="glass-card p-6 mb-6">
        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm text-gray-400 mb-2 flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-green-400" /> Starting Point
              </label>
              <div className="relative">
                <MapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <input
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  className="input-field pl-10"
                  placeholder="e.g. Gandhipuram, Coimbatore"
                  required
                />
              </div>
            </div>
            <div>
              <label className="text-sm text-gray-400 mb-2 flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-red-400" /> Destination
              </label>
              <div className="relative">
                <MapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <input
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="input-field pl-10"
                  placeholder="e.g. Peelamedu, Coimbatore"
                  required
                />
              </div>
            </div>
          </div>
          <button id="route-search" type="submit" disabled={loading} className="btn-primary flex items-center gap-2">
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Analyzing Real Hazards...
              </>
            ) : (
              <>
                <Search size={16} /> Find Safe Routes
              </>
            )}
          </button>
        </form>
      </div>

      {searched && (
        <div className="grid lg:grid-cols-3 gap-6 animate-fade-in">
          {/* Route options */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 px-3 py-2 bg-cyan-500/10 border border-cyan-500/30 rounded-xl text-cyan-400 text-xs">
              <Shield size={12} />
              <span>
                Live Hazard Correlation: {dataSource.replace(/_/g, ' ')}. Evaluated against verified database hazards.
              </span>
            </div>

            {routes.map((route) => {
              const isSaved = savedRouteIds.includes(route.id);
              const isSelected = selectedRoute === route.id;
              return (
                <div
                  key={route.id}
                  onClick={() => setSelectedRoute(route.id)}
                  className={`w-full text-left glass-card p-5 transition-all duration-200 cursor-pointer ${
                    isSelected ? 'border-cyan-500/50 bg-cyan-500/5' : 'hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="text-white font-semibold text-sm">{route.name}</h3>
                      <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
                        <span className="flex items-center gap-1">
                          <Navigation size={10} /> {route.distance}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock size={10} /> {route.duration}
                        </span>
                      </div>
                    </div>
                    <SafetyGauge score={route.safetyScore} />
                  </div>

                  <p className="text-gray-400 text-xs mb-3">{route.description}</p>

                  {route.hazards.length > 0 ? (
                    <div className="space-y-1.5 mb-3">
                      <p className="text-xs text-gray-500 font-medium">Database Hazards on this corridor:</p>
                      {route.hazards.map((h, i) => (
                        <div key={i} className="flex items-center gap-2 text-xs">
                          <AlertTriangle size={10} style={{ color: SEVERITY_COLORS[h.severity] || '#eab308' }} />
                          <span className="text-gray-300">
                            {HAZARD_LABELS[h.type] || h.type} — {h.location}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-green-400/90 mb-3">✓ No active critical hazards reported on this route.</p>
                  )}

                  <div className="pt-2 border-t border-white/5 flex justify-end">
                    <button
                      type="button"
                      disabled={savingRoute || isSaved}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSaveRoute(route);
                      }}
                      className="btn-secondary py-1 px-3 text-xs flex items-center gap-1.5"
                    >
                      {isSaved ? (
                        <>
                          <BookmarkCheck size={12} className="text-green-400" /> Saved
                        </>
                      ) : (
                        <>
                          <Bookmark size={12} /> Save Route
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Safety note */}
            <div className="glass-card p-4 border-blue-500/20">
              <div className="flex items-start gap-2 text-xs text-gray-400">
                <Shield size={14} className="text-cyan-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-white font-medium mb-1">Safety Advisory</p>
                  <p>
                    Safety scores factor in active community reports, pothole records, and weather vulnerability.
                    Always adjust driving speed for prevailing road conditions.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Map */}
          <div className="lg:col-span-2">
            <div className="rounded-2xl overflow-hidden" style={{ height: '520px' }}>
              <MapContainer
                center={selected?.path?.[0] || [40.7128, -74.006]}
                zoom={13}
                style={{ height: '100%', width: '100%' }}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                {selected && <RecenterRouteMap points={selected.path} />}

                {routes.map((route) => (
                  <Polyline
                    key={route.id}
                    positions={route.path}
                    color={selectedRoute === route.id ? route.color : route.color + '60'}
                    weight={selectedRoute === route.id ? 5 : 3}
                    opacity={selectedRoute === route.id ? 1 : 0.4}
                  />
                ))}

                {selected?.hazards
                  .filter((h) => h.lat != null && h.lng != null)
                  .map((h, i) => (
                    <Marker
                      key={i}
                      position={[h.lat, h.lng]}
                      icon={divIcon({
                        html: `<div style="background:${SEVERITY_COLORS[h.severity] || '#eab308'};width:14px;height:14px;border-radius:50%;border:2px solid white;box-shadow:0 0 6px rgba(0,0,0,0.5);"></div>`,
                        iconSize: [14, 14],
                        className: '',
                      })}
                    >
                      <Popup>
                        <strong className="text-sm">{HAZARD_LABELS[h.type] || h.type}</strong>
                        <br />
                        📍 {h.location}
                        <br />
                        <span style={{ color: SEVERITY_COLORS[h.severity] || '#eab308', fontWeight: 600 }}>
                          Severity: {h.severity.toUpperCase()}
                        </span>
                      </Popup>
                    </Marker>
                  ))}
              </MapContainer>
            </div>
          </div>
        </div>
      )}

      {!searched && !loading && (
        <div className="flex flex-col items-center justify-center py-16 text-center glass-card">
          <Navigation size={48} className="text-gray-600 mb-4" />
          <h3 className="text-white font-semibold text-lg mb-2">Plan Your Safe Route</h3>
          <p className="text-gray-400 text-sm max-w-md">
            Enter your starting point and destination above to compare route safety computed from actual community-reported
            hazards and road conditions.
          </p>
        </div>
      )}
    </DashboardLayout>
  );
}
