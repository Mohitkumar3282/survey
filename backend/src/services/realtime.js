/** Thin wrapper so services can emit events without depending on the socket server. */
let io = null;
const presence = new Map(); // userId -> number of live sockets

export const setIo = (server) => { io = server; presence.clear(); };
export const emitToAdmins = (event, payload) => io?.to('admins').emit(event, payload);
export const emitToUser = (userId, event, payload) => io?.to(`user:${userId}`).emit(event, payload);
export const disconnectUser = (userId) => io?.in(`user:${userId}`).disconnectSockets(true);

export function addPresence(userId) {
  const count = (presence.get(userId) || 0) + 1;
  presence.set(userId, count);
  return count === 1;
}

export function removePresence(userId) {
  const count = (presence.get(userId) || 1) - 1;
  if (count > 0) presence.set(userId, count);
  else presence.delete(userId);
  return count <= 0;
}

export const isConnected = (userId) => presence.has(String(userId));
export const connectedIds = () => [...presence.keys()];
