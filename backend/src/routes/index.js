import { Router } from 'express';
import * as auth from '../controllers/authController.js';
import * as agents from '../controllers/agentController.js';
import * as surveys from '../controllers/surveyController.js';
import * as field from '../controllers/fieldController.js';
import * as system from '../controllers/systemController.js';
import { authenticate, csrfGuard, imageUpload, loginLimiter, requireRole, validate, validateId } from '../middleware/index.js';
import * as v from '../validators/index.js';

const admin = requireRole('admin');
const agent = requireRole('agent');
const router = (...params) => {
  const r = Router();
  for (const p of params.length ? params : ['id']) r.param(p, validateId);
  return r;
};

const authRoutes = router();
authRoutes.post('/login', loginLimiter, validate(v.loginSchema), auth.login);
authRoutes.post('/refresh', csrfGuard, auth.refresh);
authRoutes.post('/logout', csrfGuard, auth.logout);
authRoutes.get('/me', authenticate, auth.me);
authRoutes.patch('/change-password', authenticate, loginLimiter, validate(v.changePasswordSchema), auth.changePassword);

const agentRoutes = router();
agentRoutes.use(authenticate);
agentRoutes.get('/me/performance', agent, agents.myPerformance);
agentRoutes.use(admin);
agentRoutes.post('/', validate(v.createAgentSchema), agents.create);
agentRoutes.get('/', agents.list);
agentRoutes.get('/:id', agents.get);
agentRoutes.patch('/:id', validate(v.updateAgentSchema), agents.update);
agentRoutes.patch('/:id/status', validate(v.statusSchema), agents.status);
agentRoutes.patch('/:id/reset-password', validate(v.resetPasswordSchema), agents.resetPassword);
agentRoutes.get('/:id/performance', agents.performance);

const surveyRoutes = router();
surveyRoutes.use(authenticate);
surveyRoutes.post('/', agent, validate(v.surveyDraftSchema), surveys.create);
surveyRoutes.get('/', admin, surveys.list);
surveyRoutes.get('/my', agent, surveys.mine);
surveyRoutes.get('/directory', admin, surveys.directory);
surveyRoutes.get('/duplicates', admin, surveys.duplicates);
surveyRoutes.get('/:id', surveys.get);
surveyRoutes.patch('/:id', agent, validate(v.surveyUpdateSchema), surveys.update);
surveyRoutes.delete('/:id', surveys.remove);
surveyRoutes.post('/:id/submit', agent, validate(v.submitSchema), surveys.submit);
surveyRoutes.patch('/:id/verify', admin, validate(v.verifySchema), surveys.verify);
surveyRoutes.get('/:id/history', surveys.history);

const locationRoutes = router('agentId');
locationRoutes.use(authenticate);
locationRoutes.post('/update', agent, validate(v.locationSchema), field.updateLocation);
locationRoutes.get('/config', agent, field.trackingConfig);
locationRoutes.get('/live', admin, field.live);
locationRoutes.get('/:agentId/current', admin, field.current);
locationRoutes.get('/:agentId/history', admin, field.locationHistory);

const attendanceRoutes = router();
attendanceRoutes.use(authenticate);
attendanceRoutes.post('/check-in', agent, validate(v.locationSchema), field.checkIn);
attendanceRoutes.post('/check-out', agent, validate(v.locationSchema.partial()), field.checkOut);
attendanceRoutes.get('/', admin, field.allAttendance);
attendanceRoutes.get('/my', agent, field.myAttendance);

const areaRoutes = router();
areaRoutes.use(authenticate);
areaRoutes.post('/', admin, validate(v.areaSchema), field.createArea);
areaRoutes.get('/', admin, field.listAreas);
areaRoutes.get('/my', agent, field.myAreas);
areaRoutes.get('/:id', field.getArea);
areaRoutes.patch('/:id', admin, validate(v.areaUpdateSchema), field.updateArea);
areaRoutes.patch('/:id/assign', admin, validate(v.assignSchema), field.assignArea);
areaRoutes.delete('/:id', admin, field.deleteArea);

const dashboardRoutes = router();
dashboardRoutes.use(authenticate);
dashboardRoutes.get('/admin', admin, system.adminDashboard);
dashboardRoutes.get('/agent', agent, system.agentDashboard);

const reportRoutes = router();
reportRoutes.use(authenticate, admin);
reportRoutes.get('/surveys', system.surveyReport);
reportRoutes.get('/agents', system.agentReport);
reportRoutes.get('/attendance', system.attendanceReport);
reportRoutes.get('/export', system.exportReport);

const notificationRoutes = router();
notificationRoutes.use(authenticate);
notificationRoutes.get('/', system.notifications);
notificationRoutes.patch('/read-all', system.readAllNotifications);
notificationRoutes.patch('/:id/read', system.readNotification);

const uploadRoutes = router();
uploadRoutes.get('/files/:id', system.file); // authorised by a short-lived signature
uploadRoutes.post('/', authenticate, imageUpload, system.upload);

const api = Router();
api.get('/health', (_req, res) => res.json({ success: true, data: { status: 'ok', time: new Date() } }));
api.use('/auth', authRoutes);
api.use('/agents', agentRoutes);
api.use('/surveys', surveyRoutes);
api.use('/locations', locationRoutes);
api.use('/attendance', attendanceRoutes);
api.use('/areas', areaRoutes);
api.use('/dashboard', dashboardRoutes);
api.use('/reports', reportRoutes);
api.use('/notifications', notificationRoutes);
api.use('/uploads', uploadRoutes);
api.get('/settings', authenticate, admin, system.settings);
api.patch('/settings', authenticate, admin, validate(v.settingsSchema), system.updateSettings);
api.get('/audit-logs', authenticate, admin, system.auditLogs);

export default api;
