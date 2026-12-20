'use client';
import React, { useState } from 'react';
import { Download, Share, SquarePlus } from 'lucide-react';
import { usePwa } from '@/lib/pwa';
import { useStore } from '@/lib/store';
import { Button, Modal } from '@/components/ui';

/** Shows only when the browser can install the app (or on iOS, where install is manual). */
export function InstallButton({ className, always }: { className?: string; always?: boolean }) {
  const pwa = usePwa();
  const { logActivity } = useStore();
  const [help, setHelp] = useState(false);
  if (pwa.installed) return always ? <Button size="sm" disabled className={className}><Download className="h-4 w-4" /> Installed</Button> : null;
  if (!pwa.canInstall && !pwa.isIOS && !always) return null;

  const click = async () => {
    if (pwa.canInstall) { const r = await pwa.promptInstall(); if (r === 'accepted') logActivity('system', 'Installed the app on this device'); }
    else setHelp(true);
  };
  return (
    <>
      <Button variant="primary" size="sm" onClick={click} className={className}><Download className="h-4 w-4" /> Install App</Button>
      <Modal open={help} onClose={() => setHelp(false)} title="Install IT Command Center" size="sm" footer={<Button variant="primary" onClick={() => setHelp(false)}>Got it</Button>}>
        {pwa.isIOS ? (
          <ol className="space-y-3 text-sm">
            <li className="flex items-center gap-3"><Share className="h-5 w-5 text-accent" /> Tap the <b>Share</b> button in Safari.</li>
            <li className="flex items-center gap-3"><SquarePlus className="h-5 w-5 text-accent" /> Choose <b>Add to Home Screen</b>.</li>
            <li>Open it from your home screen. It works offline and keeps your data on the device.</li>
          </ol>
        ) : (
          <p className="text-sm text-muted">Your browser has not offered installation yet. In Chrome or Edge, open the browser menu and choose <b>Install app</b> (or use the install icon in the address bar). The app must be served over HTTPS and opened once online.</p>
        )}
      </Modal>
    </>
  );
}
