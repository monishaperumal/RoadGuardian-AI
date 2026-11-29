import { useState, useEffect } from 'react';
import { User, Phone, Plus, Trash2, Shield, Star, Save, Loader, AlertTriangle, PhoneCall, Navigation } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import LoadingSpinner from '../components/LoadingSpinner';
import api from '../lib/api';
import type { EmergencyContact, SavedRoute } from '../types';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';
import { clsx } from 'clsx';

const SOS_STEPS = [
  "Move to a safe location away from traffic",
  "Call emergency services (911) if injuries or immediate danger",
  "Turn on vehicle hazard lights",
  "If safe, photograph the scene for documentation",
  "Notify your emergency contacts",
  "Await assistance — do not leave the scene unnecessarily",
];

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [savedRoutes, setSavedRoutes] = useState<SavedRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [sosActive, setSosActive] = useState(false);
  const [sosConfirm, setSosConfirm] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ fullName: user?.full_name || '', phone: user?.phone || '' });
  const [newContact, setNewContact] = useState({ name: '', phone: '', relationship: '', isPrimary: false });
  const [addingContact, setAddingContact] = useState(false);
  const [contactLoading, setContactLoading] = useState(false);

  useEffect(() => {
    api.get('/users/profile').then(res => {
      setContacts(res.data.emergencyContacts || []);
      setSavedRoutes(res.data.savedRoutes || []);
    }).finally(() => setLoading(false));
  }, []);

  const saveProfile = async () => {
    setSaving(true);
    try {
      const res = await api.put('/users/profile', form);
      updateUser(res.data.user);
      setEditMode(false);
      toast.success('Profile updated!');
    } catch {
      toast.error('Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const addContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactLoading(true);
    try {
      const res = await api.post('/users/emergency-contacts', newContact);
      setContacts(prev => [...prev, res.data.contact]);
      setNewContact({ name: '', phone: '', relationship: '', isPrimary: false });
      setAddingContact(false);
      toast.success('Emergency contact added');
    } catch (err: unknown) {
      toast.error((err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to add contact');
    } finally {
      setContactLoading(false);
    }
  };

  const removeContact = async (id: string) => {
    try {
      await api.delete(`/users/emergency-contacts/${id}`);
      setContacts(prev => prev.filter(c => c.id !== id));
      toast.success('Contact removed');
    } catch { toast.error('Failed to remove contact'); }
  };

  const removeRoute = async (id: string) => {
    try {
      await api.delete(`/users/saved-routes/${id}`);
      setSavedRoutes(prev => prev.filter(r => r.id !== id));
      toast.success('Route removed');
    } catch {
      toast.error('Failed to remove saved route');
    }
  };

  const activateSOS = () => {
    setSosActive(true);
    setSosConfirm(false);
  };

  if (loading) return (
    <DashboardLayout>
      <div className="flex justify-center py-24"><LoadingSpinner size="lg" /></div>
    </DashboardLayout>
  );

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="page-header">Profile & Emergency Setup</h1>
        <p className="text-gray-400 text-sm">Manage your profile and emergency contacts</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Profile card */}
        <div className="space-y-5">
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-white font-semibold flex items-center gap-2"><User size={16} className="text-cyan-400" /> Personal Info</h2>
              {!editMode && (
                <button onClick={() => setEditMode(true)} className="text-cyan-400 text-sm hover:text-cyan-300">Edit</button>
              )}
            </div>
            <div className="flex items-center gap-4 mb-5">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-cyan-500 to-teal-500 flex items-center justify-center text-white font-bold text-2xl">
                {user?.full_name?.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-white font-semibold">{user?.full_name}</p>
                <p className="text-gray-400 text-sm">{user?.email}</p>
                <span className="text-xs px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-400 capitalize">{user?.role}</span>
              </div>
            </div>

            {editMode ? (
              <div className="space-y-4">
                <div>
                  <label className="text-sm text-gray-400 mb-1 block">Full Name</label>
                  <input value={form.fullName} onChange={e => setForm(p => ({ ...p, fullName: e.target.value }))} className="input-field" />
                </div>
                <div>
                  <label className="text-sm text-gray-400 mb-1 block">Phone</label>
                  <input value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} className="input-field" placeholder="+1 555 000 0000" />
                </div>
                <div className="flex gap-3">
                  <button onClick={saveProfile} disabled={saving} className="btn-primary flex items-center gap-2">
                    {saving ? <Loader size={14} className="animate-spin" /> : <Save size={14} />} Save
                  </button>
                  <button onClick={() => setEditMode(false)} className="btn-secondary">Cancel</button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                <div><span className="text-gray-500">Email:</span> <span className="text-gray-300 ml-2">{user?.email}</span></div>
                <div><span className="text-gray-500">Phone:</span> <span className="text-gray-300 ml-2">{user?.phone || 'Not set'}</span></div>
                <div><span className="text-gray-500">Member since:</span> <span className="text-gray-300 ml-2">{user?.created_at ? new Date(user.created_at).toLocaleDateString() : ''}</span></div>
              </div>
            )}
          </div>

          {/* SOS Section */}
          <div className={clsx('glass-card p-6', sosActive ? 'border-red-500/50' : 'border-red-500/20')}>
            <h2 className="text-white font-semibold flex items-center gap-2 mb-4">
              <Shield size={16} className="text-red-400" /> Emergency SOS Assistant
            </h2>

            {sosActive ? (
              <div className="space-y-4 animate-fade-in">
                <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl">
                  <p className="text-red-400 font-bold text-sm mb-2">🚨 SOS ACTIVATED — Stay Calm</p>
                  <p className="text-gray-300 text-xs">Follow these steps in order of priority:</p>
                </div>
                <ol className="space-y-2">
                  {SOS_STEPS.map((step, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm">
                      <span className="w-5 h-5 rounded-full bg-red-500/20 text-red-400 text-xs flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
                      <span className="text-gray-300">{step}</span>
                    </li>
                  ))}
                </ol>
                {contacts.filter(c => c.is_primary).map(c => (
                  <div key={c.id} className="p-3 bg-green-500/10 border border-green-500/30 rounded-xl">
                    <p className="text-green-400 text-xs font-medium mb-1">Primary Emergency Contact:</p>
                    <p className="text-white font-semibold">{c.name}</p>
                    <a href={`tel:${c.phone}`} className="text-cyan-400 text-sm flex items-center gap-1 mt-1">
                      <PhoneCall size={12} /> {c.phone}
                    </a>
                  </div>
                ))}
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-400 text-xs">
                  ⚠️ Road Guardian AI cannot contact emergency services on your behalf. Call 911 for immediate emergencies.
                </div>
                <button onClick={() => setSosActive(false)} className="btn-secondary w-full text-sm">
                  Dismiss SOS
                </button>
              </div>
            ) : sosConfirm ? (
              <div className="space-y-4 animate-fade-in">
                <p className="text-white text-sm">Activate emergency SOS assistant? This provides safety guidance and emergency contact access.</p>
                <div className="flex gap-3">
                  <button onClick={activateSOS} className="flex-1 py-3 bg-red-500 text-white font-bold rounded-xl hover:bg-red-600 transition-colors">
                    Yes, Activate SOS
                  </button>
                  <button onClick={() => setSosConfirm(false)} className="flex-1 btn-secondary">Cancel</button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-gray-400 text-sm">In an emergency, activate SOS for immediate guidance and contact access.</p>
                <button
                  onClick={() => setSosConfirm(true)}
                  className="w-full py-4 bg-red-500/20 border-2 border-red-500/50 text-red-400 font-bold text-lg rounded-2xl hover:bg-red-500/30 transition-all duration-200 sos-pulse"
                >
                  🆘 EMERGENCY SOS
                </button>
                <p className="text-gray-600 text-xs text-center">A confirmation step prevents accidental activation</p>
              </div>
            )}
          </div>
        </div>

        {/* Emergency contacts */}
        <div className="space-y-5">
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-white font-semibold flex items-center gap-2">
                <Phone size={16} className="text-cyan-400" /> Emergency Contacts
              </h2>
              <button onClick={() => setAddingContact(!addingContact)} className="btn-secondary py-1.5 px-3 text-xs flex items-center gap-1">
                <Plus size={12} /> Add Contact
              </button>
            </div>

            {addingContact && (
              <form onSubmit={addContact} className="glass-card p-4 mb-4 space-y-3 border-cyan-500/20 animate-slide-up">
                <h4 className="text-white text-sm font-medium">New Emergency Contact</h4>
                <input value={newContact.name} onChange={e => setNewContact(p => ({ ...p, name: e.target.value }))}
                  className="input-field text-sm" placeholder="Full Name" required />
                <input value={newContact.phone} onChange={e => setNewContact(p => ({ ...p, phone: e.target.value }))}
                  className="input-field text-sm" placeholder="Phone Number" type="tel" required />
                <input value={newContact.relationship} onChange={e => setNewContact(p => ({ ...p, relationship: e.target.value }))}
                  className="input-field text-sm" placeholder="Relationship (e.g. Spouse, Parent)" required />
                <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
                  <input type="checkbox" checked={newContact.isPrimary} onChange={e => setNewContact(p => ({ ...p, isPrimary: e.target.checked }))} className="rounded" />
                  <Star size={12} className="text-amber-400" /> Set as primary contact
                </label>
                <div className="flex gap-2">
                  <button type="submit" disabled={contactLoading} className="btn-primary py-2 text-sm flex items-center gap-1">
                    {contactLoading ? <Loader size={12} className="animate-spin" /> : <Plus size={12} />} Add
                  </button>
                  <button type="button" onClick={() => setAddingContact(false)} className="btn-secondary py-2 text-sm">Cancel</button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {contacts.length === 0 ? (
                <div className="text-center py-6">
                  <Phone size={32} className="text-gray-600 mx-auto mb-2" />
                  <p className="text-gray-500 text-sm">No emergency contacts added yet</p>
                  <p className="text-gray-600 text-xs mt-1">Add contacts to enable SOS assistance</p>
                </div>
              ) : contacts.map(contact => (
                <div key={contact.id} className="flex items-center gap-3 p-3 rounded-xl bg-white/3 hover:bg-white/5 transition-colors">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-teal-500 to-cyan-500 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                    {contact.name.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-white text-sm font-medium">{contact.name}</p>
                      {contact.is_primary === 1 && <Star size={10} className="text-amber-400" />}
                    </div>
                    <p className="text-gray-400 text-xs">{contact.phone} · {contact.relationship}</p>
                  </div>
                  <button onClick={() => removeContact(contact.id)} className="p-1.5 text-gray-500 hover:text-red-400 transition-colors">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Saved Routes */}
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-white font-semibold flex items-center gap-2">
                <Navigation size={16} className="text-cyan-400" /> Saved Routes ({savedRoutes.length})
              </h2>
              <a href="/route-planner" className="btn-secondary py-1 px-3 text-xs flex items-center gap-1">
                <Plus size={12} /> Plan Route
              </a>
            </div>

            <div className="space-y-3">
              {savedRoutes.length === 0 ? (
                <div className="text-center py-6">
                  <Navigation size={32} className="text-gray-600 mx-auto mb-2" />
                  <p className="text-gray-500 text-sm">No saved routes yet</p>
                  <p className="text-gray-600 text-xs mt-1">Use AI Safe Route Planner to save frequent trips</p>
                </div>
              ) : savedRoutes.map(route => (
                <div key={route.id} className="flex items-center gap-3 p-3 rounded-xl bg-white/3 hover:bg-white/5 transition-colors">
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 flex-shrink-0">
                    <Navigation size={14} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white text-sm font-medium truncate">{route.name}</p>
                    <p className="text-gray-400 text-xs truncate">{route.origin} → {route.destination}</p>
                  </div>
                  <button onClick={() => removeRoute(route.id)} className="p-1.5 text-gray-500 hover:text-red-400 transition-colors">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-5 border-amber-500/20">
            <div className="flex items-start gap-2">
              <AlertTriangle size={14} className="text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-amber-400/80 space-y-1">
                <p className="font-medium">Privacy Notice</p>
                <p>Your emergency contact information is stored securely and is only accessible to you. It is never shared with third parties or made public.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
