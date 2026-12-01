import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Smartphone, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useOrientationPermission } from '@/hooks/useOrientationPermission';

/**
 * Shows a one-time permission dialog on iOS (orientation sensors require an
 * explicit user-gesture grant). On other platforms orientation is allowed by
 * default and nothing is shown. If the user denies, a small floating button
 * lets them re-request permission later.
 */
export default function OrientationPermissionPrompt() {
  const { state, request, dismiss } = useOrientationPermission();
  const [busy, setBusy] = useState(false);

  const handleAllow = async () => {
    setBusy(true);
    await request();
    setBusy(false);
  };

  return (
    <>
      <AnimatePresence>
        {state === 'pending' && (
          <motion.div
            className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-4 sm:items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="w-full max-w-sm rounded-3xl bg-card p-6 shadow-2xl"
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: 'spring', damping: 24, stiffness: 260 }}
            >
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15">
                <Smartphone className="h-7 w-7 text-primary" />
              </div>
              <h2 className="text-lg font-bold">Enable rotation</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Mo&rsquo;toGo needs access to your device orientation so the map,
                ride HUD and navigation views adapt when you rotate your phone.
                This is required for the app to function fully.
              </p>
              <div className="mt-5 space-y-2">
                <Button
                  size="lg"
                  className="min-h-[52px] w-full text-base"
                  onClick={handleAllow}
                  disabled={busy}
                >
                  <RotateCw className="mr-2 h-5 w-5" />
                  {busy ? 'Requesting…' : 'Allow rotation'}
                </Button>
                <Button
                  size="lg"
                  variant="ghost"
                  className="w-full text-muted-foreground"
                  onClick={dismiss}
                  disabled={busy}
                >
                  Not now
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}