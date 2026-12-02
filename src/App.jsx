import { Toaster } from "@/components/ui/toaster"
import { Toaster as SonnerToaster } from "@/components/ui/sonner"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { useState, useCallback, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Route, Routes, Navigate, useNavigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import { TabHistoryProvider } from '@/lib/TabHistoryContext';
import SplashScreen from '@/components/SplashScreen';
// Add page imports here
import AppLayout from '@/components/AppLayout';
import RouteFallback from '@/components/RouteFallback';

// Heavy screens are loaded on demand so the initial bundle stays small.
const CrowdClips = lazy(() => import('@/pages/CrowdClips'));
const GoPremium = lazy(() => import('@/pages/GoPremium'));
const Admin = lazy(() => import('@/pages/Admin'));
const RidePlanner = lazy(() => import('@/pages/RidePlanner'));
const FuelTracker = lazy(() => import('@/pages/FuelTracker'));
const Achievements = lazy(() => import('@/pages/Achievements'));
const ActiveGroupRide = lazy(() => import('@/pages/ActiveGroupRide'));
import Home from '@/pages/Home';
import Rides from '@/pages/Rides';
import RideHistory from '@/pages/RideHistory';
import RideDetail from '@/pages/RideDetail';
import Events from '@/pages/Events';
import EventDetail from '@/pages/EventDetail';
import Services from '@/pages/Services';
import Community from '@/pages/Community';
import Profile from '@/pages/Profile';
import Settings from '@/pages/Settings';
import PrivacySettings from '@/pages/PrivacySettings';
import LocationSharing from '@/pages/LocationSharing';
import Legal from '@/pages/Legal';
import RiderProfile from '@/pages/RiderProfile';
import { useTheme } from '@/hooks/useTheme';
import Onboarding from '@/pages/Onboarding';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import OAuthConsent from '@/pages/OAuthConsent';
import WebAuthBridge from '@/pages/WebAuthBridge';
import Welcome from '@/pages/Welcome';
import About from '@/pages/About';
import Contact from '@/pages/Contact';
import SafetyGuidelines from '@/pages/SafetyGuidelines';
import SupportCenter from '@/pages/SupportCenter';
import Unsubscribe from '@/pages/Unsubscribe';

import SavedRoutes from '@/pages/SavedRoutes';
import SavedPlaces from '@/pages/SavedPlaces';
import BikeGarage from '@/pages/BikeGarage';
import ServiceHistory from '@/pages/ServiceHistory';
import SafetyDashboard from '@/pages/SafetyDashboard';

import ServiceProviderDashboard from '@/pages/ServiceProviderDashboard';
import FriendRequest from '@/pages/FriendRequest';
import BackgroundTracking from '@/pages/BackgroundTracking';
import FirstLaunchPermissions from '@/components/permissions/FirstLaunchPermissions';
import ProviderJoin from '@/pages/ProviderJoin';
import ProviderRouteGuard from '@/components/ProviderRouteGuard';
import { hasCompletedPermissionSetup } from '@/lib/permissions';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, isAuthenticated, navigateToLogin } = useAuth();

  const navigate = useNavigate();
  const [introDone, setIntroDone] = useState(false);
  const [permissionsDone, setPermissionsDone] = useState(() => hasCompletedPermissionSetup());
  const [isFirstLaunch] = useState(() => localStorage.getItem('motogo_has_seen_intro') !== 'true');

  const loading = isLoadingAuth || isLoadingPublicSettings;

  const handleSplashComplete = useCallback(() => {
    localStorage.setItem('motogo_has_seen_intro', 'true');
    setIntroDone(true);
    if (authError) return; // let the auth error handler below deal with it
    const isGuest = localStorage.getItem('motogo_guest_mode') === 'true';
    const currentPath = window.location.pathname;
    const isPublicAuthRoute = ['/login', '/register', '/forgot-password', '/reset-password', '/welcome', '/oauth/consent', '/web-auth-bridge', '/unsubscribe'].includes(currentPath) || currentPath.startsWith('/friend/');
    if (isPublicAuthRoute) return; // let auth/public pages render for unauthenticated visitors
    if (isFirstLaunch && !isAuthenticated && !isGuest) {
      navigate('/welcome', { replace: true });
    } else if (!isAuthenticated && !isGuest) {
      navigate('/login', { replace: true });
    }
  }, [isFirstLaunch, isAuthenticated, navigate, authError]);

  // Run all hooks before the public OAuth bridge bypasses auth gating.
  if (typeof window !== 'undefined' && window.location.pathname === '/web-auth-bridge') {
    return <WebAuthBridge />;
  }

  // Show splash screen during intro animation and/or initial loading
  if (!introDone || loading) {
    return <SplashScreen isFirstLaunch={isFirstLaunch} loading={loading} onComplete={handleSplashComplete} />;
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      const currentPath = window.location.pathname;
      const isPublicAuthRoute = ['/login', '/register', '/forgot-password', '/reset-password', '/welcome', '/oauth/consent', '/web-auth-bridge', '/unsubscribe'].includes(currentPath) || currentPath.startsWith('/friend/');
      if (!isPublicAuthRoute) {
        // Redirect to login automatically
        navigateToLogin();
        return null;
      }
    }
  }

  // First launch: ask for the device permissions the app needs, one at a time.
  const permissionPath = window.location.pathname;
  const isExternalPermissionFlow = permissionPath === '/oauth/consent'
    || permissionPath === '/web-auth-bridge'
    || permissionPath === '/unsubscribe'
    || permissionPath.startsWith('/friend/');
  if (!permissionsDone && !isExternalPermissionFlow) {
    return <FirstLaunchPermissions onComplete={() => setPermissionsDone(true)} />;
  }

  // Render the main app
  return (
    <Suspense fallback={<RouteFallback />}>
    <Routes>
      {/* Auth routes */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/oauth/consent" element={<OAuthConsent />} />
      <Route path="/web-auth-bridge" element={<WebAuthBridge />} />
      <Route path="/friend/:code" element={<FriendRequest />} />
      <Route path="/welcome" element={<Welcome />} />
      <Route path="/about" element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/safety-guidelines" element={<SafetyGuidelines />} />
      <Route path="/support" element={<SupportCenter />} />
      <Route path="/unsubscribe" element={<Unsubscribe />} />
      {/* Add your page Route elements here */}
      <Route element={<AppLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/rides/history" element={<ProviderRouteGuard blockOrganizers><RideHistory /></ProviderRouteGuard>} />
        <Route path="/rides" element={<ProviderRouteGuard blockOrganizers><Rides /></ProviderRouteGuard>} />
        <Route path="/rides/:id" element={<ProviderRouteGuard blockOrganizers><RideDetail /></ProviderRouteGuard>} />
        <Route path="/events" element={<Events />} />
        <Route path="/events/:id" element={<EventDetail />} />
        <Route path="/services" element={<Services />} />
        <Route path="/community" element={<Community />} />
        <Route path="/crowd-clips" element={<CrowdClips />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/premium" element={<GoPremium />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/privacy" element={<PrivacySettings />} />
        <Route path="/location-sharing" element={<LocationSharing />} />
        <Route path="/background-tracking" element={<BackgroundTracking />} />
        <Route path="/legal/:doc" element={<Legal />} />
        <Route path="/privacy-policy" element={<Legal />} />
        <Route path="/terms-of-service" element={<Legal />} />
        <Route path="/refund-policy" element={<Legal />} />
        <Route path="/cookie-policy" element={<Legal />} />
        <Route path="/legal" element={<Legal />} />
        <Route path="/fuel-tracker" element={<FuelTracker />} />
        <Route path="/ride-planner" element={<RidePlanner />} />
        <Route path="/rides/saved" element={<ProviderRouteGuard blockOrganizers><SavedRoutes /></ProviderRouteGuard>} />
        <Route path="/saved-places" element={<SavedPlaces />} />
        <Route path="/bike-garage" element={<BikeGarage />} />
        <Route path="/service-history" element={<ServiceHistory />} />
        <Route path="/safety-dashboard" element={<ProviderRouteGuard><SafetyDashboard /></ProviderRouteGuard>} />
        <Route path="/achievements" element={<ProviderRouteGuard><Achievements /></ProviderRouteGuard>} />
        <Route path="/provider-dashboard" element={<ProviderRouteGuard blockOrganizers><ServiceProviderDashboard /></ProviderRouteGuard>} />
        <Route path="/provider/join" element={<ProviderRouteGuard blockOrganizers><ProviderJoin /></ProviderRouteGuard>} />
        <Route path="/rider/:id" element={<RiderProfile />} />
        <Route path="/ride/group/:id" element={<ProviderRouteGuard blockOrganizers><ActiveGroupRide /></ProviderRouteGuard>} />
      </Route>
      <Route path="/ride/active" element={<Navigate to="/" replace />} />
      <Route path="/onboarding" element={<Onboarding />} />
      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </Suspense>
  );
};


function App() {
  useTheme();

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <TabHistoryProvider>
            <AuthenticatedApp />
          </TabHistoryProvider>
        </Router>
        <Toaster />
        <SonnerToaster position="top-center" />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App