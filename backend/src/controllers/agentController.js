import * as agents from '../services/agentService.js';
import { ok, pageMeta, paging } from '../utils/helpers.js';

export async function create(req, res) {
  ok(res, await agents.createAgent(req.body, req), undefined, 201);
}

export async function list(req, res) {
  const page = paging(req.query, '-createdAt', ['createdAt', 'name', 'lastLogin', 'status']);
  const { items, total } = await agents.listAgents(req.query, page);
  ok(res, items, pageMeta(page.page, page.limit, total));
}

export async function get(req, res) {
  ok(res, await agents.getAgent(req.params.id));
}

export async function update(req, res) {
  ok(res, await agents.updateAgent(req.params.id, req.body, req));
}

export async function status(req, res) {
  ok(res, await agents.setStatus(req.params.id, req.body.status, req));
}

export async function resetPassword(req, res) {
  await agents.resetPassword(req.params.id, req.body.temporaryPassword, req);
  ok(res, { reset: true });
}

export async function performance(req, res) {
  ok(res, await agents.performance(req.params.id));
}

export async function myPerformance(req, res) {
  ok(res, await agents.performance(req.user._id));
}
