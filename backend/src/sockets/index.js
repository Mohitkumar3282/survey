import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { authenticateToken, verifyAccess } from '../services/authService.js';
import { addPresence, emitToAdmins, removePresence, setIo } from '../services/realtime.js';
import { recordLocation } from '../services/locationService.js';
import { checkIn, checkOut } from '../services/attendanceService.js';
import { locationSchema } from '../validators/index.js';
import { ApiError } from '../utils/helpers.js';

export function createSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.frontendUrls, credentials: true },
    maxHttpBufferSize: 10000,
    pingInterval: 20000,
    pingTimeout: 20000,
  });
  setIo(io);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      const { user } = await authenticateToken(token);
      if (user.mustChangePassword) throw new ApiError(403, 'Password change required');
      socket.data = { token, userId: String(user._id), role: user.role };
      next();
    } catch (err) {
      next(new Error(err.message || 'Unauthorised'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, role } = socket.data;
    socket.join(`user:${userId}`);
    if (role === 'admin') socket.join('admins');

    // Disconnect when the access token expires; the client reconnects with a fresh one.
    const expiresIn = verifyAccess(socket.data.token).exp * 1000 - Date.now();
    const expiry = setTimeout(() => socket.disconnect(true), Math.max(0, expiresIn));

    if (role === 'agent' && addPresence(userId)) emitToAdmins('agent:online', { agentId: userId });

    socket.on('disconnect', () => {
      clearTimeout(expiry);
      if (role === 'agent' && removePresence(userId)) emitToAdmins('agent:offline', { agentId: userId, reason: 'disconnected' });
    });

    if (role !== 'agent') return; // admins only listen

    /** Identity always comes from the authenticated socket, never from the payload. */
    const handle = (event, action, schema) =>
      socket.on(event, async (payload, ack) => {
        const reply = (body) => {
          if (typeof ack === 'function') ack(body);
          if (event === 'agent:location:update') socket.emit('agent:location:ack', body);
        };
        try {
          const parsed = schema.safeParse(payload ?? {});
          if (!parsed.success) return reply({ ok: false, error: 'Invalid location data', code: 'VALIDATION_ERROR' });
          const { user } = await authenticateToken(socket.data.token); // re-check deactivation and revocation
          reply({ ok: true, ...(await action(user, parsed.data)) });
        } catch (err) {
          if (!err.status) console.error(`[socket ${event}]`, err);
          reply({ ok: false, error: err.status ? err.message : 'Server error', code: err.code });
        }
      });

    handle('agent:location:update', recordLocation, locationSchema);
    handle('agent:duty:start', async (user, fix) => ({ session: (await checkIn(user, fix))._id }), locationSchema);
    handle('agent:duty:end', async (user, fix) => {
      await checkOut(user._id, fix.lat == null ? null : fix);
      return {};
    }, locationSchema.partial());
  });

  return io;
}
