/**
 * @file RoleDashboards.tsx
 * @description Compatibility dispatcher that routes dashboard rendering by `profile.role` to the
 * dedicated role dashboard pages located under `src/pages/{admin,teacher,parent,learner}/`.
 */

import React from 'react';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { TeacherDashboardPage } from '../pages/teacher/TeacherDashboardPage';
import { ParentDashboardPage } from '../pages/parent/ParentDashboardPage';
import { LearnerDashboardPage } from '../pages/learner/LearnerDashboardPage';
import type { RoleDashboardProps } from '../pages/shared/PortalWorkspaceProps';

export type DashboardProps = RoleDashboardProps;

export function RoleDashboards(props: RoleDashboardProps) {
  switch (props.profile.role) {
    case 'admin':
      return <AdminDashboardPage {...props} />;
    case 'teacher':
      return <TeacherDashboardPage {...props} />;
    case 'parent':
      return <ParentDashboardPage {...props} />;
    case 'learner':
    default:
      return <LearnerDashboardPage {...props} />;
  }
}
