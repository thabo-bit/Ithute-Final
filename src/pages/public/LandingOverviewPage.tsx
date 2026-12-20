/**
 * @file LandingOverviewPage.tsx
 * @description Public landing overview page for Ithuteng Extra Lessons (1029 Kokotela ANC, Lawley 2),
 * presenting campus programmes, Grade R–12 CAPS tutoring overview, and the sign-in CTA.
 */

import React from 'react';
import { LandingPage } from '../../components/LandingPage';

export interface LandingOverviewPageProps {
  onGoToLogin: () => void;
}

export function LandingOverviewPage({ onGoToLogin }: LandingOverviewPageProps) {
  return <LandingPage onGoToLogin={onGoToLogin} />;
}
