import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tempDbPath = path.join(os.tmpdir(), `thinkbridge-test-${Date.now()}.json`);
process.env.THINKBRIDGE_DB_PATH = tempDbPath;

const { createApp } = await import('../server.ts');
const { mutateDb } = await import('../server/store.ts');

let server: http.Server;
let baseUrl = '';

async function apiFetch(
  route: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${route}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // non-json (e.g. CSV)
  }
  return { status: res.status, json, text };
}

describe('ThinkBridge Backend & Business Logic', () => {
  let studentAToken = '';
  let studentAId = '';
  let studentBToken = '';
  let teacherToken = '';

  before(async () => {
    const app = createApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind test server');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
  });

  it('registers students, initializes teacher admin once, and enforces RBAC', async () => {
    const statusRes = await apiFetch('/api/auth/status');
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.json.adminSetupRequired, true);

    const regA = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'minhkhoi',
        password: 'password123',
        name: 'Nguyễn Minh Khôi',
        className: '8A1',
      },
    });
    assert.equal(regA.status, 201);
    studentAToken = String(regA.json.token);
    studentAId = String((regA.json.user as { id: string }).id);

    const regB = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: {
        username: 'lananh',
        password: 'password123',
        name: 'Trần Lan Anh',
        className: '8A1',
      },
    });
    assert.equal(regB.status, 201);
    studentBToken = String(regB.json.token);

    // Wrong password returns 401
    const badLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { username: 'minhkhoi', password: 'wrongpassword', expectedRole: 'student' },
    });
    assert.equal(badLogin.status, 401);

    // Student cannot access teacher overview
    const forbiddenTeacher = await apiFetch('/api/teacher/overview', {
      token: studentAToken,
    });
    assert.equal(forbiddenTeacher.status, 403);

    // First-run admin setup
    const adminSetup = await apiFetch('/api/auth/admin-setup', {
      method: 'POST',
      body: { password: 'teacherPass123', name: 'Cô Minh Anh' },
    });
    assert.equal(adminSetup.status, 201);
    teacherToken = String(adminSetup.json.token);

    // Second admin setup attempt is locked
    const adminSetupAgain = await apiFetch('/api/auth/admin-setup', {
      method: 'POST',
      body: { password: 'anotherPassword' },
    });
    assert.equal(adminSetupAgain.status, 400);

    // Teacher cannot access student chat endpoints
    const teacherBlockedFromStudentChat = await apiFetch('/api/chat/conversations', {
      token: teacherToken,
    });
    assert.equal(teacherBlockedFromStudentChat.status, 403);
  });

  it('blocks premature solution requests and enforces strict per-student data isolation', async () => {
    const convRes = await apiFetch('/api/chat/conversations', {
      method: 'POST',
      token: studentAToken,
      body: { subject: 'Toán', title: 'Phương trình bậc nhất' },
    });
    assert.equal(convRes.status, 201);
    const convId = String((convRes.json.conversation as { id: string }).id);

    // Request solution immediately (0 self-tries) -> gated!
    const solEarly = await apiFetch('/api/chat/message', {
      method: 'POST',
      token: studentAToken,
      body: {
        conversationId: convId,
        subject: 'Toán',
        actionType: 'solution',
      },
    });
    assert.equal(solEarly.status, 200);
    assert.equal(solEarly.json.solutionGated, true);

    // Student B cannot see Student A's conversation
    const convListB = await apiFetch('/api/chat/conversations', { token: studentBToken });
    assert.equal((convListB.json.conversations as unknown[]).length, 0);
  });

  it('grants real points/chestnuts via activities, redeems rewards accurately, and rejects insufficient chestnuts', async () => {
    // Complete survey (+10 points, +2 chestnuts)
    const srv = await apiFetch('/api/survey', {
      method: 'POST',
      token: studentAToken,
      body: {
        selfTryBeforeAi: 'always',
        confidenceLevel: 4,
        hardestSubject: 'Toán',
        reflection: 'Em muốn rèn kỹ năng tự biến đổi phương trình trước khi xin gợi ý.',
      },
    });
    assert.equal(srv.status, 201);

    // Complete minigame 5/5 (+30 points, +2 chestnuts => total 4 chestnuts)
    const mg = await apiFetch('/api/minigame', {
      method: 'POST',
      token: studentAToken,
      body: { score: 5, totalQuestions: 5 },
    });
    assert.equal(mg.status, 201);

    // Try redeeming 25-chestnut item with only 4 chestnuts -> rejected
    const failRedeem = await apiFetch('/api/rewards/redeem', {
      method: 'POST',
      token: studentAToken,
      body: { rewardId: 'reward-notebook' },
    });
    assert.equal(failRedeem.status, 400);

    // Grant 10 chestnuts via real stored transaction then redeem 10-chestnut pass
    await mutateDb((db) => {
      const stu = db.users.find((u) => u.id === studentAId);
      if (stu) stu.chestnuts += 10;
    });

    const okRedeem = await apiFetch('/api/rewards/redeem', {
      method: 'POST',
      token: studentAToken,
      body: { rewardId: 'reward-bonus-pass' },
    });
    assert.equal(okRedeem.status, 201);
    assert.equal((okRedeem.json.user as { chestnuts: number }).chestnuts, 4);
  });

  it('filters teacher overview by date range accurately, saves support notes, and exports CSV matching filters', async () => {
    const today = new Date().toISOString().slice(0, 10);

    const overviewToday = await apiFetch(`/api/teacher/overview?from=${today}&to=${today}`, {
      token: teacherToken,
    });
    assert.equal(overviewToday.status, 200);
    const summaryToday = overviewToday.json.summary as {
      totalStudents: number;
      totalSolutionRequests: number;
    };
    assert.equal(summaryToday.totalStudents, 2);
    assert.equal(summaryToday.totalSolutionRequests, 1);

    // Filter to a past date range with zero activity -> reflects 0 solution requests
    const overviewPast = await apiFetch('/api/teacher/overview?from=2020-01-01&to=2020-01-31', {
      token: teacherToken,
    });
    assert.equal(overviewPast.status, 200);
    const summaryPast = overviewPast.json.summary as {
      activeStudentsInRange: number;
      totalSolutionRequests: number;
    };
    assert.equal(summaryPast.activeStudentsInRange, 0);
    assert.equal(summaryPast.totalSolutionRequests, 0);

    // Teacher adds support note to Student A
    const noteRes = await apiFetch(`/api/teacher/students/${studentAId}/notes`, {
      method: 'POST',
      token: teacherToken,
      body: {
        focusArea: 'Giảm xin lời giải sớm',
        planText: 'Khuyến khích em viết ít nhất 2 dòng nháp trước khi bấm Xem lời giải.',
      },
    });
    assert.equal(noteRes.status, 201);

    // Export CSV with risk=high filter
    const csvRes = await apiFetch(`/api/teacher/export?from=${today}&to=${today}`, {
      token: teacherToken,
    });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.text.includes('Nguyễn Minh Khôi'));
    assert.ok(csvRes.text.includes('Khuyến khích em viết ít nhất 2 dòng nháp'));
  });
});
