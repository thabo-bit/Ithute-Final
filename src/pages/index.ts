/**
 * @file index.ts
 * @description Barrel index exporting all Ithuteng Extra Lessons role portal pages, dashboards,
 * public entry pages, access gates, and shared portal helper utilities under src/pages/.
 */

export { AdminPortalPage } from './admin/AdminPortalPage';
export { AdminDashboardPage } from './admin/AdminDashboardPage';

export { TeacherPortalPage } from './teacher/TeacherPortalPage';
export { TeacherDashboardPage } from './teacher/TeacherDashboardPage';

export { ParentPortalPage } from './parent/ParentPortalPage';
export { ParentDashboardPage } from './parent/ParentDashboardPage';

export { LearnerPortalPage } from './learner/LearnerPortalPage';
export { LearnerDashboardPage } from './learner/LearnerDashboardPage';

export { LandingOverviewPage } from './public/LandingOverviewPage';
export { LoginPortalPage } from './public/LoginPortalPage';
export { NotFoundPage } from './public/NotFoundPage';
export { MaintenancePage } from './public/MaintenancePage';

export {
  WorkspaceLoadingPage,
  AccountInactivePage,
  ForcedPasscodeModal,
  PortalStatusBanners,
} from './shared/PortalAccessGatePage';
export * from './shared/PortalWorkspaceProps';
export * from './shared/portalHelpers';
