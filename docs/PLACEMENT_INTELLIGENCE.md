# Placement Intelligence

The workspace lives at /admin/analytics. It shares the existing PlacementX theme, administrator session, query client and Socket.io connection.

## Run and verify

From the repository root, run npm run dev with the web and API environment configured. Sign in as a super admin and open /admin/analytics. Use the academic year and department controls, follow a department selection from a chart, and verify the filter is reflected in the URL. In Chart explorer, select a compatible type, save and pin a configuration, reload, and open the chart again. Reports and insights contains the optional placement target. Run npm run build, npm run type-check, npm run lint, npm test --workspace=@placementx/api and node --test apps/web/tests/placement-export.test.mjs.

## Sources and chart coverage

| View                    | Visualization                                                                                                                                 | Source and calculation                                                                                                                                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Executive overview      | Comparative KPIs, sparklines, department bars, application area chart                                                                         | Register placement rate and median fixed pay, plus live offer and acceptance rates. Sparklines require comparable academic years with recorded values.                                                                                            |
| Placement performance   | Department ranking, 100% stacked outcomes, academic-year lines                                                                                | ImportedStudent. Year comparisons deduplicate within each displayed year. Across all years, cross-sectional reports use the latest entry per student.                                                                                             |
| Students                | CGPA and outcome heatmap, outcome donut, graduation-batch bars                                                                                | ImportedStudent and scoped live applications joined to StudentProfile. Batch bars count distinct students within each batch.                                                                                                                      |
| Recruitment pipeline    | Department-to-current-status Sankey, company/status heatmap, drive rounds, upcoming schedule                                                  | DriveApplication, ApplicationRoundResult and SelectionRound. Flow edges count applications and describe current status. The drive view preserves round-result evidence and falls back to current statuses when historical coverage is incomplete. |
| Company intelligence    | Company and role rankings, industry/company treemap, application records                                                                      | Company, PlacementDrive and DriveApplication. Live companies use distinct company IDs when labels collide.                                                                                                                                        |
| Salary and compensation | Pay-band histogram and department median rankings                                                                                             | Valid nonnegative ImportedStudent.fixedSalaryLpa for students marked placed. Missing or invalid salaries are excluded from numeric summaries and kept as a separate distribution category.                                                        |
| Skills and industry     | Skill lollipop ranking, industry/skill heatmap, work-mode donut                                                                               | PlacementDrive.requiredSkills, Company.industry and PlacementDrive.workMode. Each normalized skill is counted once per drive.                                                                                                                     |
| Placement trends        | Daily, weekly, monthly and academic-year lines, confirmed-placement progress                                                                  | DriveApplication.appliedAt and OfferLetter.acceptedAt or confirmedAt for placement progress. Time buckets use Asia/Kolkata.                                                                                                                       |
| Advanced statistics     | Histograms, box plots, Gaussian KDE, normal Q–Q, grouped bubbles, Pearson and Spearman coefficients, parallel coordinates and a control chart | Register CGPA and fixed pay, with application-to-acceptance duration from ordered appliedAt and acceptedAt timestamps. The duration chart requires comparable daily samples. Pair-cell counts below five are suppressed.                          |
| Chart explorer          | Bar, lollipop, line, area, donut, heatmap, Sankey, treemap, sunburst and 100% stack                                                           | The semantic registry controls legal metrics, aggregations, dimensions and dependencies. Saved chart configurations can be pinned to the overview and ordered.                                                                                    |
| Reports and insights    | Filtered tables, Excel/CSV exports, SVG/PNG chart exports and browser print to PDF                                                            | Exports use the visible aggregate rows and the selected filter context. The department rule compares departments with at least 10 register observations to the selected cohort average and triggers at a gap of at least 10 percentage points.    |

Placement rate divides unique placed register students by the selected register cohort, with unknown outcomes kept in the denominator. A placement-status filter cannot narrow this denominator. No authoritative eligible population exists in the imported register. EligibilityEvaluation represents specific student/drive evaluations that can require review and does not define an institution-wide eligible cohort.

Live offer counts use one application per drive/student with explicit offer or acceptance evidence. Offer acceptance divides accepted applications by this offer count, including pending offers. Application-to-offer conversion divides offers by applications in the same scope. These measures stay separate from register placements. Changes in rates use percentage points. Fixed-pay changes use ₹ LPA. Missing values use an unavailable state.

## API and storage

All explorer endpoints are mounted under /api/admin/analytics/explorer and use the existing authentication, SUPER_ADMIN authorization, request validation, error handling and API rate limit.

| Method and route         | Purpose                                                                                                     |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| GET /options             | Database-backed filter options and the metric and dimension registry                                        |
| POST /query              | Validated, allowlisted grouping and measure request, with server-side aggregation and source scope metadata |
| POST /statistics         | Salary and CGPA diagnostics and live processing-time analysis                                               |
| GET and PUT /preferences | Read or update charts, filter presets and a personal placement-rate target                                  |

Preferences use per-admin private SystemSetting rows. They are excluded from the general settings list and cannot be modified through the general settings endpoint. No schema migration is required. Reports deliver aggregate values by default. The existing record-level recruitment view remains restricted by the admin analytics routes. No source data moves to the browser for the explorer's basic aggregations.

React Query deduplicates identical requests and aborts client requests when consumers leave. The backend coalesces concurrent queries for the same filtered dataset and discards the shared promise on completion. Read-only analytics POST requests do not broadcast mutation events. Relevant Socket.io changes trigger a debounced refetch. The explorer also polls active queries every 90 seconds and offers manual refresh. Advanced statistics and the chart builder load by tab.

## Data limits and deferred coverage

- Imported placements have no event date. Current recruitment statuses do not reconstruct each transition or its timestamp. Forecasts, offer-inventory waterfalls, and reliable shortlist or selection time-series need auditable dated events.
- OfferLetter.packageDetails has no verified, uniform currency and unit contract. The dashboard therefore publishes annual fixed pay from fixedSalaryLpa. Offered and accepted CTC, CTC trends and CTC-ranked companies require validated offer compensation fields.
- Placement tier assignments and comparable semester and intervention boundaries are unavailable for cross-cohort analysis. Evaluations for specific drives remain in the drive workflows.
- Job location is stored as free text. Location filters use recorded text and no map attempts to geocode it.
- Some specialist plots, source-record pagination in legacy endpoints, database-backed CI browser tests, cross-instance caching and large-production-cohort load testing are outside this implementation. Drill-down tables paginate in the browser. No external forecasting or AI model is used.

## Implementation files

- Entry point and dashboard: `AnalyticsDashboard.tsx` and `IntelligenceDashboard.tsx`.
- Chart rendering, controls and exports: `AnalyticsChart.tsx`, `AnalysisResult.tsx`, `StatisticalAnalytics.tsx`, `AnalyticsFilters.tsx`, `ChartExplorer.tsx`, `explorerData.ts` and `WorkspacePanel.tsx`.
- API: `analytics.routes.ts`, `explorer.routes.ts`, `explorer.schema.ts`, `explorer.service.ts` and `explorer.statistics.ts`.
- Preference isolation and data refresh: `settings.service.ts`, `realtime.middleware.ts` and `SocketContext.tsx`.
- Tests: `analytics.explorer.test.ts` and `analytics.explorer.routes.test.ts`.
- Dependency manifests: `apps/web/package.json` and `package-lock.json`.
