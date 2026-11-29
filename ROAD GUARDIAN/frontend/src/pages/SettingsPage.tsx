import { useState, useEffect } from 'react';
import { Settings, Bell, Shield, Lock, Eye, EyeOff, Save, Loader, CheckCircle } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import api from '../lib/api';
import toast from 'react-hot-toast';
import { clsx } from 'clsx';

interface Prefs {
  notification_email: number;
  notification_push: number;
  notification_sms: number;
  privacy_share_location: number;
}

function Toggle({ enabled, onChange, label, description }: { enabled: boolean; onChange: (v: boolean) => void; label: string; description: string }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-white/5 last:border-0">
      <div className="flex-1 pr-4">
        <p className="text-white text-sm font-medium">{label}</p>
        <p className="text-gray-400 text-xs mt-0.5">{description}</p>
      </div>
      <button
        onClick={() => onChange(!enabled)}
        className={clsx(
          'relative inline-flex h-6 w-11 items-center rounded-full transition-all duration-200 flex-shrink-0',
          enabled ? 'bg-cyan-500' : 'bg-white/20'
        )}
      >
        <span className={clsx(
          'inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200',
          enabled ? 'translate-x-6' : 'translate-x-1'
        )} />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const [prefs, setPrefs] = useState<Prefs>({
    notification_email: 1, notification_push: 1, notification_sms: 0, privacy_share_location: 0
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pwForm, setPwForm] = useState({ current: '', newPw: '', confirm: '' });
  const [showPw, setShowPw] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.get('/users/profile').then(res => {
      if (res.data.preferences) setPrefs(res.data.preferences);
    }).finally(() => setLoading(false));
  }, []);

  const savePrefs = async () => {
    setSaving(true);
    try {
      await api.put('/users/preferences', prefs);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      toast.success('Settings saved!');
    } catch {
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const setToggle = (key: keyof Prefs) => (val: boolean) => {
    setPrefs(prev => ({ ...prev, [key]: val ? 1 : 0 }));
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwForm.current) { toast.error('Current password is required'); return; }
    if (pwForm.newPw !== pwForm.confirm) { toast.error('Passwords do not match'); return; }
    if (pwForm.newPw.length < 8) { toast.error('Password must be at least 8 characters'); return; }
    setPwLoading(true);
    try {
      const res = await api.put('/users/change-password', {
        currentPassword: pwForm.current,
        newPassword: pwForm.newPw
      });
      toast.success(res.data.message || 'Password changed successfully!');
      setPwForm({ current: '', newPw: '', confirm: '' });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to change password';
      toast.error(msg);
    } finally {
      setPwLoading(false);
    }
  };

  if (loading) return (
    <DashboardLayout>
      <div className="flex justify-center py-24">
        <div className="w-8 h-8 border-2 border-cyan-500/30 border-t-cyan-400 rounded-full animate-spin" />
      </div>
    </DashboardLayout>
  );

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="page-header">Settings & Privacy</h1>
        <p className="text-gray-400 text-sm">Manage your preferences, notifications, and privacy settings</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 max-w-4xl">
        {/* Notifications */}
        <div className="glass-card p-6">
          <h2 className="text-white font-semibold flex items-center gap-2 mb-4">
            <Bell size={16} className="text-cyan-400" /> Notification Preferences
          </h2>
          <div className="space-y-1">
            <Toggle enabled={!!prefs.notification_email} onChange={setToggle('notification_email')}
              label="Email Notifications" description="Receive updates about your reports and area hazards via email" />
            <Toggle enabled={!!prefs.notification_push} onChange={setToggle('notification_push')}
              label="Push Notifications" description="In-app notifications for important safety updates" />
            <Toggle enabled={!!prefs.notification_sms} onChange={setToggle('notification_sms')}
              label="SMS Alerts" description="Critical hazard alerts via text message (requires phone number)" />
          </div>
        </div>

        {/* Privacy */}
        <div className="glass-card p-6">
          <h2 className="text-white font-semibold flex items-center gap-2 mb-4">
            <Eye size={16} className="text-cyan-400" /> Privacy Settings
          </h2>
          <div className="space-y-1">
            <Toggle enabled={!!prefs.privacy_share_location} onChange={setToggle('privacy_share_location')}
              label="Share Location Data" description="Allow your reported incident locations to be shown on the community map" />
          </div>
          <div className="mt-4 p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl">
            <div className="flex items-start gap-2 text-xs text-blue-400">
              <Shield size={12} className="flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium mb-1">Data Protection</p>
                <p className="text-gray-400">Your personal data is encrypted and stored securely. Emergency contacts are never shared. You can request data deletion at any time.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Save button */}
        <div className="lg:col-span-2">
          <button onClick={savePrefs} disabled={saving || saved} className="btn-primary flex items-center gap-2">
            {saving ? <><Loader size={16} className="animate-spin" /> Saving...</>
              : saved ? <><CheckCircle size={16} /> Saved!</>
              : <><Save size={16} /> Save Preferences</>}
          </button>
        </div>

        {/* Change password */}
        <div className="glass-card p-6 lg:col-span-2">
          <h2 className="text-white font-semibold flex items-center gap-2 mb-4">
            <Lock size={16} className="text-cyan-400" /> Change Password
          </h2>
          <form onSubmit={changePassword} className="grid md:grid-cols-3 gap-4">
            <div className="relative">
              <input type={showPw ? 'text' : 'password'} value={pwForm.current}
                onChange={e => setPwForm(p => ({ ...p, current: e.target.value }))}
                className="input-field pr-10" placeholder="Current password" />
              <button type="button" onClick={() => setShowPw(!showPw)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300">
                {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            <input type="password" value={pwForm.newPw}
              onChange={e => setPwForm(p => ({ ...p, newPw: e.target.value }))}
              className="input-field" placeholder="New password (8+ chars)" />
            <input type="password" value={pwForm.confirm}
              onChange={e => setPwForm(p => ({ ...p, confirm: e.target.value }))}
              className="input-field" placeholder="Confirm new password" />
            <div className="md:col-span-3">
              <button type="submit" disabled={pwLoading} className="btn-secondary flex items-center gap-2">
                {pwLoading ? <Loader size={14} className="animate-spin" /> : <Lock size={14} />}
                Update Password
              </button>
            </div>
          </form>
        </div>

        {/* About */}
        <div className="glass-card p-6 lg:col-span-2">
          <h2 className="text-white font-semibold flex items-center gap-2 mb-3">
            <Settings size={16} className="text-cyan-400" /> About Road Guardian AI
          </h2>
          <div className="grid md:grid-cols-3 gap-4 text-sm">
            <div><p className="text-gray-500">Version</p><p className="text-white">1.0.0</p></div>
            <div><p className="text-gray-500">AI Mode</p><p className="text-white">Guardian Intelligence (Rule-Based + Optional LLM)</p></div>
            <div><p className="text-gray-500">Map Data</p><p className="text-white">OpenStreetMap (Community)</p></div>
          </div>
          <div className="mt-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-400">
            ⚠️ Road Guardian AI is an informational tool. Always call 911 in emergencies. AI suggestions do not replace professional road safety assessments.
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
