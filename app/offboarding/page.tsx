'use client';
import { UserMinus } from 'lucide-react';
import { OFFBOARDING_ITEMS } from '@/lib/types';
import { ChecklistBoard } from '@/components/ChecklistBoard';

export default function OffboardingPage() {
  return <ChecklistBoard coll="offboarding" items={OFFBOARDING_ITEMS} title="Employee Offboarding" subtitle="Recover assets, disable access and generate a signed clearance report automatically." icon={UserMinus} dateLabel="Last day" singular="Offboarding" />;
}
