'use client';
import { UserCheck } from 'lucide-react';
import { ONBOARDING_ITEMS } from '@/lib/types';
import { ChecklistBoard } from '@/components/ChecklistBoard';

export default function OnboardingPage() {
  return <ChecklistBoard coll="onboarding" items={ONBOARDING_ITEMS} title="Employee Onboarding" subtitle="Provision everything a new starter needs on day one and track completion." icon={UserCheck} dateLabel="Start date" singular="Onboarding" />;
}
