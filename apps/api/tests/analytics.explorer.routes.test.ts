import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = {
  user: { findUnique: jest.fn() },
  systemSetting: { findUnique: jest.fn(), upsert: jest.fn() },
};
jest.mock('../src/utils/prisma', () => ({ __esModule: true, default: db }));
jest.mock('../src/socket', () => ({ emitDataChanged: jest.fn() }));

import { jwtConfig } from '../src/config/environment';
import { protect, authorize } from '../src/middlewares/auth.middleware';
import { emitRealtimeChanges } from '../src/middlewares/realtime.middleware';
import { emitDataChanged } from '../src/socket';
import explorer from '../src/routes/explorer.routes';

const app = express();
const path = '/api/admin/analytics/explorer';
app.use(express.json(), emitRealtimeChanges);
app.use(path, protect, authorize('SUPER_ADMIN'), explorer);
const secret = 'analytics-test-key';
const originalSecret = process.env.JWT_SECRET;
beforeAll(() => {
  process.env.JWT_SECRET = secret;
});
afterAll(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});
beforeEach(() => jest.clearAllMocks());
const authenticate = (id: string, role: string) => {
  db.user.findUnique.mockResolvedValue({ id, role });
  return 'Bearer ' + jwt.sign({ id, role: 'SUPER_ADMIN' }, secret, jwtConfig);
};

test('server revalidates the account role and denies unauthenticated and coordinator requests', async () => {
  expect((await request(app).get(path + '/preferences')).status).toBe(401);
  expect(
    (
      await request(app)
        .get(path + '/preferences')
        .set('Authorization', authenticate('person', 'COORDINATOR'))
    ).status
  ).toBe(403);
  expect(db.systemSetting.findUnique).not.toHaveBeenCalled();
});

test('preferences are owned by the authorized administrator', async () => {
  const settings = { charts: [], presets: [], target: 80 };
  const response = await request(app)
    .put(path + '/preferences')
    .set('Authorization', authenticate('owner', 'SUPER_ADMIN'))
    .send(settings);
  expect(response.status).toBe(200);
  expect(db.systemSetting.upsert).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { key: 'analytics_workspace:owner' },
      create: expect.objectContaining({ value: settings, isPublic: false }),
    })
  );
});

test('a read-only explorer POST does not announce a change', async () => {
  jest.clearAllMocks();
  const isolated = express();
  isolated.use(emitRealtimeChanges);
  isolated.post(path + '/query', (_req, res) => res.sendStatus(200));
  await request(isolated).post(path + '/query');
  expect(emitDataChanged).not.toHaveBeenCalled();
});
