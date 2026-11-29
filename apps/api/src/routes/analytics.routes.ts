import { Router } from 'express';
import explorerRoutes from './explorer.routes';
import {
  getPlacementOverview,
  getPlacementHealthScore,
  getPlacementDepartments,
  getPlacementYearComparison,
  getPlacementPackages,
  getPlacementCompanies,
  getPlacementFunnel,
  getPlacementIntelligence,
  getPlacementStudents,
  getPlacementSkills,
  getPlacementDrives,
  getActionCenter,
  getPlacementOperational,
  getFilterOptions,
} from '../controllers/analytics.controller';

import { protect, authorize } from '../middlewares/auth.middleware';

import {
  options,
  register,
  operations,
  applications,
  SALARY_BANDS,
  cohortDefinition,
  progress,
  pendingProfiles,
} from '../services/analytics/workspace.service';
import { parseAnalyticsFilters } from '../schemas/analytics.schema';
const router = Router();

// Current analytics aggregate the full institution. Keep them restricted until
// every query supports a trusted department scope.
router.use(protect, authorize('SUPER_ADMIN'));
router.use('/explorer', explorerRoutes);

// ── Core Analytics ────────────────────────────────────────
router.get('/workspace/:panel', async (req, res, next) => {
  try {
    if (req.params.panel === 'options') return res.json(await options());
    const filters = parseAnalyticsFilters(req.query);
    if (!filters.academicYear) filters.academicYear = (await options()).active;
    switch (req.params.panel) {
      case 'register':
        return res.json({
          rows: await register(filters),
          definition: cohortDefinition,
          bands: SALARY_BANDS.map((b) => b.label),
        });
      case 'profiles':
        return res.json(await pendingProfiles(filters));
      case 'operations':
        return res.json(await operations(filters));
      case 'applications':
        return res.json(await applications(filters));
      case 'progress':
        return res.json(await progress(filters));
      default:
        return res.sendStatus(404);
    }
  } catch (error) {
    next(error);
  }
});

router.get('/placement/overview', getPlacementOverview);
router.get('/placement/health-score', getPlacementHealthScore);
router.get('/placement/year-comparison', getPlacementYearComparison);
router.get('/placement/departments', getPlacementDepartments);
router.get('/placement/packages', getPlacementPackages);
router.get('/placement/companies', getPlacementCompanies);
router.get('/placement/funnel', getPlacementFunnel);
// ── Advanced Analytics ────────────────────────────────────
router.get('/placement/students', getPlacementStudents);
router.get('/placement/skills', getPlacementSkills);
router.get('/placement/drives', getPlacementDrives);

// ── Intelligence & Actions ────────────────────────────────
router.get('/placement/intelligence', getPlacementIntelligence);
router.get('/placement/action-center', getActionCenter);
router.get('/placement/operational', getPlacementOperational);

// ── Utilities ─────────────────────────────────────────────
router.get('/placement/filter-options', getFilterOptions);

// ── Legacy fallbacks ──────────────────────────────────────
router.get('/overview', getPlacementOverview);
router.get('/departments', getPlacementDepartments);
router.get('/year-comparison', getPlacementYearComparison);
router.get('/salary', getPlacementPackages);
router.get('/insights', getPlacementIntelligence);

export default router;
