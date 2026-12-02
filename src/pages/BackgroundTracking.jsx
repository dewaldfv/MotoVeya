import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ShieldCheck, MapPin, Activity, Route, Power, Check, AlertTriangle, Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import {
  startNativeLocationTracking,
  stopNativeLocationTracking,
  getMyDevices,
  setTrackingEnabled,
  revokeNativeTracking,
  getStoredDeviceToken,
  detectPlatform,
  isBackgroundLocationGranted,
  openBackgroundLocationSettings,
  isIgnoringBatteryOptimizations,
  requestBatteryOptimizationExemption,
  onNativeResume,
} from '@/lib/nativeTracking';
import PermissionActionCard from '@/components/tracking/PermissionActionCard';
import { toast } from 'sonner';

const PERMISSION_STEPS = [
  { icon: MapPin, label: 'Location — Always', desc: 'Allow location access "Always" so tracking survives a locked screen.' },
  { icon: Activity, label: 'Motion & Fitness', desc: 'Enables background crash detection via accelerometer/gyroscope.' },
  { icon: Route, label: 'Notifications', desc: 'Rider-down and ride alerts can reach you and your contacts.' },
];

export default function BackgroundTracking() {
  const navigate = useNavigate();
  const [me, setMe] = useState(null);
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const platform = detectPlatform();
  const [bgLocationGranted, setBgLocationGranted] = useState(true);
  const [batteryExempt, setBatteryExempt] = useState(true);

  useEffect(() => {
    if (platform !== 'android') return;
    // Android settings screens are separate activities: the native shell signals
    // onResume so the real permission state is re-read when the rider comes back.
    const refresh = () => {
      setBgLocationGranted(isBackgroundLocationGranted());
      setBatteryExempt(isIgnoringBatteryOptimizations());
    };
    refresh();
    return onNativeResume(refresh);
  }, [platform]);

  const load = async () => {
    setLoading(true);
    try {
      const authed = await base44.auth.isAuthenticated();
      if (!authed) return;
      const user = await base44.auth.me();
      setMe(user);
      const devs = await getMyDevices();
      setDevices(devs);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const primaryDevice = devices[0];
  const token = getStoredDeviceToken();
  // Revoking clears the local device token, so a device record without one can no
  // longer authenticate: treat it as unregistered so enabling registers cleanly.
  const hasActiveDevice = !!primaryDevice && !!token;
  const trackingOn = hasActiveDevice && primaryDevice?.tracking_enabled !== false;

  const handleEnable = async () => {
    setRegistering(true);
    try {
      const result = await startNativeLocationTracking();
      if (!result.native) {
        toast.error('Always-on tracking requires the MotoVeya Android app. A browser cannot keep GPS active with the screen locked.');
        return;
      }
      if (result.permissionDenied) {
        toast.error('Location permission is required for always-on tracking');
        return;
      }
      if (!result.started) throw new Error('Native location tracking did not start');
      toast.success('Always-on tracking is active on this device');
      setBgLocationGranted(isBackgroundLocationGranted());
      setBatteryExempt(isIgnoringBatteryOptimizations());
      await load();
    } catch (e) {
      console.error(e);
      toast.error('Could not register device');
    } finally {
      setRegistering(false);
    }
  };

  const handleToggle = async (enabled) => {
    if (!primaryDevice) return;
    try {
      await setTrackingEnabled(primaryDevice.id, enabled);
      if (enabled) {
        const result = await startNativeLocationTracking();
        if (!result.started) throw new Error(result.permissionDenied ? 'Location permission denied' : 'Native tracking could not start');
        setBgLocationGranted(isBackgroundLocationGranted());
        setBatteryExempt(isIgnoringBatteryOptimizations());
      } else {
        // Pause only stops the native service. Revoking here would discard the
        // device token, so resuming would register a duplicate device.
        stopNativeLocationTracking();
      }
      toast.success(`Always-on tracking ${enabled ? 'enabled' : 'paused'}`);
      await load();
    } catch (e) {
      if (enabled) {
        try { await setTrackingEnabled(primaryDevice.id, false); } catch {}
      }
      console.error(e);
      toast.error(enabled
        ? (e?.message === 'Location permission denied'
          ? 'Location permission is required — allow it, then try again'
          : 'Tracking could not start — check location permission')
        : 'Could not pause tracking');
    }
  };

  const handleRevoke = async () => {
    setRevoking(true);
    try {
      stopNativeLocationTracking();
      await revokeNativeTracking();
      toast.success('Background tracking revoked');
      await load();
    } catch (e) {
      console.error(e);
      toast.error('Could not revoke');
    } finally {
      setRevoking(false);
    }
  };

  const handleBackgroundPermission = () => {
    if (platform !== 'android') {
      toast.error('Location settings can only be opened from the MotoVeya Android app');
      return;
    }
    if (!openBackgroundLocationSettings()) {
      toast.error('Open Android Settings → Apps → MotoVeya → Permissions → Location');
      return;
    }
    toast.info('Choose "Allow all the time", then return to MotoVeya');
  };

  const handleBatteryExemption = () => {
    if (platform !== 'android') {
      toast.error('Battery settings can only be opened from the MotoVeya Android app');
      return;
    }
    if (!requestBatteryOptimizationExemption()) {
      toast.error('Battery settings could not open — allow MotoVeya manually in Android Settings');
      return;
    }
    toast.info('Approve the Android prompt, then return to MotoVeya');
  };

  return (
    <div className="min-h-screen bg-background pb-24" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-border bg-background/95 px-3 py-3 backdrop-blur-lg">
        <button onClick={() => navigate(-1)} className="glove-target flex items-center justify-center rounded-full" aria-label="Back">
          <ChevronLeft size={26} />
        </button>
        <h1 className="text-xl font-bold">Always-On Tracking</h1>
      </div>

      <div className="mx-auto max-w-2xl space-y-5 p-4">
        <div className="rounded-3xl bg-gradient-to-br from-primary to-orange-600 p-5 text-white shadow-lg">
          <ShieldCheck size={32} className="mb-2" />
          <h2 className="text-lg font-bold">Keep riding protected, screen off</h2>
          <p className="mt-1 text-sm text-white/85">
            {platform === 'android'
              ? 'The MotoVeya Android service can keep ride location and crash sensors active while the screen is locked.'
              : 'Always-on GPS and crash sensors require the installed MotoVeya Android app. A browser may pause location and motion sensors when it is backgrounded.'}
          </p>
        </div>

        <div>
          <p className="mb-2 px-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">Required permissions</p>
          <div className="overflow-hidden rounded-2xl bg-card">
            {PERMISSION_STEPS.map((s, i) => (
              <div key={s.label} className={`flex items-start gap-3 px-4 py-3.5 ${i === PERMISSION_STEPS.length - 1 ? '' : 'border-b border-border'}`}>
                <s.icon size={20} className="mt-0.5 shrink-0 text-primary" />
                <div>
                  <p className="text-sm font-medium">{s.label}</p>
                  <p className="text-xs text-muted-foreground">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-bold">This device</p>
              <p className="text-xs capitalize text-muted-foreground">{platform} · {hasActiveDevice ? 'Registered' : 'Not registered'}</p>
            </div>
            {hasActiveDevice ? (
              <span className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${trackingOn ? 'bg-green-600 text-white' : 'bg-secondary text-muted-foreground'}`}>
                {trackingOn ? <Check size={13} /> : <Power size={13} />} {trackingOn ? 'Active' : 'Paused'}
              </span>
            ) : null}
          </div>

          {hasActiveDevice && (
            <div className="mt-3 flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">Always-on tracking</p>
                <p className="text-[11px] text-muted-foreground">Background location & crash detection</p>
              </div>
              <button
                onClick={() => handleToggle(!trackingOn)}
                className={`relative h-7 w-12 rounded-full transition-colors ${trackingOn ? 'bg-primary' : 'bg-muted'}`}
                aria-label="Toggle always-on tracking">
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${trackingOn ? 'left-6' : 'left-1'}`} />
              </button>
            </div>
          )}

          {hasActiveDevice && primaryDevice?.last_location_at && (
            <p className="mt-3 text-[11px] text-muted-foreground">
              Last background fix: {new Date(primaryDevice.last_location_at).toLocaleString('en-ZA')}
            </p>
          )}

          {hasActiveDevice ? (
            <button
              onClick={handleRevoke}
              disabled={revoking}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-destructive active:bg-secondary disabled:opacity-50">
              {revoking ? <Loader2 size={16} className="animate-spin" /> : <Power size={16} />} Revoke & stop tracking
            </button>
          ) : (
            <button
              onClick={handleEnable}
              disabled={registering || !me}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground active:scale-[0.99] disabled:opacity-50">
              {registering ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={18} />} Enable always-on tracking
            </button>
          )}
        </div>

        {platform === 'android' && primaryDevice && trackingOn && !bgLocationGranted && (
          <PermissionActionCard
            title="Background location not granted"
            actionLabel="Open location settings"
            onAction={handleBackgroundPermission}>
            Tracking may stop when the screen locks. In Android Settings, choose Permissions &rarr; Location &rarr; <strong>Allow all the time</strong>.
          </PermissionActionCard>
        )}

        {platform === 'android' && primaryDevice && trackingOn && !batteryExempt && (
          <PermissionActionCard
            title="Battery optimisation is on"
            actionLabel="Allow background activity"
            onAction={handleBatteryExemption}>
            Android can shut the tracking service down while the phone is locked. Allow MotoVeya to run without battery restrictions.
          </PermissionActionCard>
        )}

        {token && primaryDevice && (
          <div className="rounded-2xl border border-dashed border-border bg-secondary/30 p-4">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
              <AlertTriangle size={13} /> Background service
            </p>
            <p className="text-xs text-muted-foreground">
              This device is registered with MotoVeya's native tracking service. The authentication token is stored locally and is intentionally never displayed.
            </p>
            <ul className="mt-3 space-y-1 text-[11px] text-muted-foreground">
              <li>Live GPS updates continue while the screen is locked.</li>
              <li>Temporary network failures retain the latest fix for retry.</li>
              <li>Native crash detection remains active while the foreground service is running.</li>
            </ul>
          </div>
        )}

        {loading && <p className="text-center text-xs text-muted-foreground">Loading…</p>}
      </div>
    </div>
  );
}