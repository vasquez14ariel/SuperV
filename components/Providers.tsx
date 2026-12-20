'use client';
import React from 'react';
import { ThemeProvider } from '@/components/Theme';
import { PwaProvider } from '@/lib/pwa';
import { StoreProvider } from '@/lib/store';
import { AuthGate } from '@/components/AuthGate';
import { Shell } from '@/components/Shell';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <PwaProvider>
        <StoreProvider>
          <AuthGate>
            <Shell>{children}</Shell>
          </AuthGate>
        </StoreProvider>
      </PwaProvider>
    </ThemeProvider>
  );
}
