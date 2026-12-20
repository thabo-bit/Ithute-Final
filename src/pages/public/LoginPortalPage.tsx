/**
 * @file LoginPortalPage.tsx
 * @description Public authentication page providing PHP session email/password login,
 * password reset request flow, and first-time institutional Admin account bootstrap.
 */

import React from 'react';
import { AuthScreen } from '../../components/AuthScreen';

export interface LoginPortalPageProps {
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onCreateBootstrapAdmin: (email: string, fullName: string, password: string) => Promise<void>;
  loading: boolean;
  error: string | null;
  onBackToOverview: () => void;
}

export function LoginPortalPage(props: LoginPortalPageProps) {
  return <AuthScreen {...props} />;
}
