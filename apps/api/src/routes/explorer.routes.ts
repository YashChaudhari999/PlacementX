import { Router } from 'express';
import { z } from 'zod';
import prisma from '../utils/prisma';
import { options } from '../services/analytics/workspace.service';
import { scopeSchema, querySchema, preferencesSchema } from '../services/analytics/explorer.schema';
import { compatible, explorerOptions, queryExplorer } from '../services/analytics/explorer.service';
import { statistics } from '../services/analytics/explorer.statistics';

// Mounted behind the existing super-admin guard.
const router = Router();
const emptyPreferences = { charts: [], presets: [], target: null };

router.get('/options', async (_req, res, next) => {
  try {
    res.json(await explorerOptions());
  } catch (error) {
    next(error);
  }
});
router.post('/query', async (req, res, next) => {
  const query = querySchema.safeParse(req.body);
  if (!query.success || !compatible(query.data))
    return res
      .status(400)
      .json({ message: 'Select a compatible metric, aggregation and dimensions.' });
  try {
    res.json(await queryExplorer(query.data));
  } catch (error) {
    next(error);
  }
});
const statsSchema = z
  .object({
    scope: scopeSchema,
    bins: z.number().int().min(4).max(30),
    method: z.enum(['pearson', 'spearman']),
  })
  .strict();
router.post('/statistics', async (req, res, next) => {
  const input = statsSchema.safeParse(req.body);
  if (!input.success)
    return res.status(400).json({ message: 'Invalid statistical analysis options.' });
  try {
    const { scope, bins, method } = input.data;
    res.json(
      await statistics(
        { ...scope, year: scope.year || (await options()).active },
        bins,
        method === 'spearman'
      )
    );
  } catch (error) {
    next(error);
  }
});
router.get('/preferences', async (req, res, next) => {
  try {
    const saved = await prisma.systemSetting.findUnique({
      where: { key: 'analytics_workspace:' + req.user!.id },
      select: { value: true },
    });
    res.json(saved?.value ?? emptyPreferences);
  } catch (error) {
    next(error);
  }
});
router.put('/preferences', async (req, res, next) => {
  const parsed = preferencesSchema.safeParse(req.body);
  if (
    !parsed.success ||
    parsed.data.charts.some((chart) => !compatible(chart.query)) ||
    new Set(parsed.data.charts.map((chart) => chart.id)).size !== parsed.data.charts.length
  )
    return res.status(400).json({ message: 'Invalid chart or dashboard configuration.' });
  const key = 'analytics_workspace:' + req.user!.id;
  try {
    const value = parsed.data;
    await prisma.systemSetting.upsert({
      where: { key },
      create: {
        key,
        value,
        category: 'ANALYTICS_PRIVATE',
        isPublic: false,
        updatedBy: req.user!.id,
      },
      update: { value, updatedBy: req.user!.id },
    });
    res.json(value);
  } catch (error) {
    next(error);
  }
});
export default router;
