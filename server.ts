import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  addTeacherSupportNote,
  advanceTutorSession,
  authenticateUser,
  buildTeacherCsv,
  createConversation,
  createStudentNote,
  createTutorSession,
  deleteStudentNote,
  getLeaderboard,
  getStudentConversationById,
  getStudentConversations,
  getStudentJournal,
  getStudentNotes,
  getStudentRedemptions,
  getStudentSurveysAndGames,
  getStudentTutorSessions,
  getTeacherOverview,
  getTeacherStudentDetail,
  getUserById,
  isAdminSetupRequired,
  REWARD_CATALOG,
  recordChatTurn,
  redeemReward,
  registerStudent,
  sanitizeSubject,
  setupInitialAdmin,
  signSessionToken,
  submitMiniGame,
  submitSurvey,
  updateStudentNoteStatus,
  updateWeeklyGoal,
  verifySessionToken,
} from './server/store.ts';
import {
  evaluateTutorStep,
  generateSocraticChatReply,
  generateTutorFirstStep,
} from './server/ai.ts';
import type { ChatMessage, NoteStatus, PublicUser, RiskLevel, Subject } from './src/types.ts';

interface AuthedRequest extends Request {
  authUser?: PublicUser;
}

function getBearerUser(req: AuthedRequest): PublicUser | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const claims = verifySessionToken(token);
  if (!claims) return null;
  return getUserById(claims.uid);
}

function requireAuth(role?: 'student' | 'teacher') {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const user = getBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
      return;
    }
    if (role && user.role !== role) {
      res.status(403).json({
        error:
          role === 'teacher'
            ? 'Khu vực này chỉ dành cho giáo viên.'
            : 'Chức năng này chỉ dành cho tài khoản học sinh.',
      });
      return;
    }
    req.authUser = user;
    next();
  };
}

function parseDateParam(val: unknown): string | null {
  if (typeof val !== 'string' || !val.trim()) return null;
  const trimmed = val.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  return trimmed;
}

function parseSubjectFilter(val: unknown): Subject | 'all' {
  if (typeof val !== 'string' || val === 'all' || !val.trim()) return 'all';
  return sanitizeSubject(val);
}

function parseRiskFilter(val: unknown): RiskLevel | 'all' {
  if (val === 'low' || val === 'watch' || val === 'high') return val;
  return 'all';
}

export function createApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Auth endpoints
  app.get('/api/auth/status', (_req, res) => {
    res.json({ adminSetupRequired: isAdminSetupRequired() });
  });

  app.post('/api/auth/admin-setup', async (req, res) => {
    try {
      const { password, name } = (req.body || {}) as { password?: string; name?: string };
      const user = await setupInitialAdmin(password || '', name);
      const token = signSessionToken(user);
      res.status(201).json({ token, user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể thiết lập admin.' });
    }
  });

  app.post('/api/auth/register', async (req, res) => {
    try {
      const { username, password, name, className } = (req.body || {}) as {
        username?: string;
        password?: string;
        name?: string;
        className?: string;
      };
      const user = await registerStudent({
        username: username || '',
        password: password || '',
        name: name || '',
        className: className || '',
      });
      const token = signSessionToken(user);
      res.status(201).json({ token, user });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Đăng ký thất bại.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { username, password, expectedRole } = (req.body || {}) as {
        username?: string;
        password?: string;
        expectedRole?: 'student' | 'teacher';
      };
      const user = await authenticateUser(username || '', password || '', expectedRole);
      const token = signSessionToken(user);
      res.json({ token, user });
    } catch (err) {
      res.status(401).json({ error: err instanceof Error ? err.message : 'Đăng nhập thất bại.' });
    }
  });

  app.get('/api/auth/me', requireAuth(), (req: AuthedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // Student Chat endpoints
  app.get('/api/chat/conversations', requireAuth('student'), (req: AuthedRequest, res) => {
    const conversations = getStudentConversations(req.authUser!.id);
    res.json({ conversations });
  });

  app.post('/api/chat/conversations', requireAuth('student'), async (req: AuthedRequest, res) => {
    try {
      const { subject, title } = (req.body || {}) as { subject?: string; title?: string };
      const conv = await createConversation(req.authUser!.id, sanitizeSubject(subject), title);
      res.status(201).json({ conversation: conv });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể tạo hội thoại.' });
    }
  });

  app.post('/api/chat/message', requireAuth('student'), async (req: AuthedRequest, res) => {
    try {
      const student = req.authUser!;
      const body = (req.body || {}) as {
        conversationId?: string;
        subject?: string;
        content?: string;
        imageDataUrl?: string;
        actionType?: 'question' | 'attempt' | 'hint' | 'continue' | 'quick_check' | 'solution';
      };

      const content = (body.content || '').trim();
      const imageDataUrl = body.imageDataUrl?.trim() || undefined;
      const actionType = body.actionType || 'question';
      const subject = sanitizeSubject(body.subject);

      if (!content && !imageDataUrl && (actionType === 'question' || actionType === 'attempt' || actionType === 'quick_check')) {
        res.status(400).json({ error: 'Vui lòng nhập nội dung câu hỏi hoặc chọn ảnh bài tập.' });
        return;
      }

      let conversation = body.conversationId
        ? getStudentConversationById(student.id, body.conversationId)
        : null;
      if (!conversation) {
        conversation = await createConversation(
          student.id,
          subject,
          content ? content.slice(0, 48) : `Bài tập ${subject}`
        );
      }

      // Check gating rule BEFORE calling AI if student asked for full solution
      const hasEnoughEffort =
        conversation.selfTryCount >= 2 ||
        (conversation.selfTryCount >= 1 && conversation.checksCorrect >= 1);

      if (actionType === 'solution' && !conversation.solutionsUnlocked && !hasEnoughEffort) {
        const userText = content || 'Em muốn xem lời giải chi tiết.';
        const gatePrompt =
          conversation.quickCheckPrompt ||
          'Trước khi mở lời giải, em hãy thử nêu 1 bước làm đầu tiên hoặc hướng giải em nghĩ tới nhé!';
        const nowUser = new Date().toISOString();
        const nowAssistant = new Date(Date.now() + 1).toISOString();

        const userMsg: ChatMessage = {
          id: `msg_${crypto.randomUUID()}`,
          conversationId: conversation.id,
          role: 'user',
          content: userText,
          actionType: 'solution',
          isSelfTry: false,
          createdAt: nowUser,
        };
        const assistantMsg: ChatMessage = {
          id: `msg_${crypto.randomUUID()}`,
          conversationId: conversation.id,
          role: 'assistant',
          content: `Chưa mở lời giải vội nhé! Bạn mới tự thử ${conversation.selfTryCount}/2 lần. ${gatePrompt}`,
          actionType: 'quick_check',
          createdAt: nowAssistant,
        };

        const saved = await recordChatTurn({
          studentId: student.id,
          conversationId: conversation.id,
          userMessage: userMsg,
          assistantMessage: assistantMsg,
          incrementSelfTry: false,
          incrementAttempt: false,
          incrementHint: false,
          incrementSolutionRequest: true,
          unlockSolution: false,
          checkAttempted: false,
          checkCorrect: false,
          quickCheckPrompt: gatePrompt,
          pointsAwarded: 0,
          chestnutsAwarded: 0,
        });

        res.json({
          conversation: saved.conversation,
          user: saved.user,
          solutionGated: true,
          rewardNotification: null,
        });
        return;
      }

      const allowFullSolution =
        actionType === 'solution' && (conversation.solutionsUnlocked || hasEnoughEffort);

      const userDisplayContent =
        content ||
        (actionType === 'hint'
          ? 'Cho em xin thêm gợi ý cho bước này.'
          : actionType === 'continue'
            ? 'Tiếp tục hướng dẫn em bước tiếp theo.'
            : actionType === 'solution'
              ? 'Cho em xem lời giải chi tiết.'
              : 'Em gửi ảnh bài tập.');

      const aiResult = await generateSocraticChatReply({
        subject: conversation.subject,
        actionType,
        userText: userDisplayContent,
        imageDataUrl,
        history: conversation.messages,
        quickCheckPrompt: conversation.quickCheckPrompt,
        allowFullSolution,
      });

      const isSelfTry =
        actionType === 'attempt' ||
        (actionType === 'quick_check' && content.length >= 4) ||
        (actionType === 'question' && aiResult.detectedSelfTry) ||
        (actionType === 'continue' && content.length >= 6 && aiResult.detectedSelfTry);

      let pointsAwarded = 0;
      let chestnutsAwarded = 0;
      let rewardReason: string | undefined;
      let rewardCategory: 'self_try' | 'quick_check' = 'self_try';

      if (actionType === 'quick_check' && aiResult.isCheckCorrect) {
        pointsAwarded = 15;
        chestnutsAwarded = 3;
        rewardReason = 'Trả lời đúng câu kiểm tra nhanh';
        rewardCategory = 'quick_check';
      } else if (isSelfTry) {
        pointsAwarded = 10;
        chestnutsAwarded = 2;
        rewardReason = 'Tự suy nghĩ và thử làm trước khi xin đáp án';
        rewardCategory = 'self_try';
      }

      const nowUser = new Date().toISOString();
      const nowAssistant = new Date(Date.now() + 1).toISOString();

      const userMsg: ChatMessage = {
        id: `msg_${crypto.randomUUID()}`,
        conversationId: conversation.id,
        role: 'user',
        content: userDisplayContent,
        imageDataUrl,
        actionType,
        isSelfTry,
        isCheckCorrect: actionType === 'quick_check' ? aiResult.isCheckCorrect : undefined,
        createdAt: nowUser,
      };

      const assistantMsg: ChatMessage = {
        id: `msg_${crypto.randomUUID()}`,
        conversationId: conversation.id,
        role: 'assistant',
        content: aiResult.replyText,
        actionType: allowFullSolution ? 'solution' : actionType,
        createdAt: nowAssistant,
      };

      const titleIfEmpty =
        content.length > 0
          ? content.slice(0, 48) + (content.length > 48 ? '...' : '')
          : `Bài tập ${conversation.subject}`;

      const saved = await recordChatTurn({
        studentId: student.id,
        conversationId: conversation.id,
        userMessage: userMsg,
        assistantMessage: assistantMsg,
        titleIfEmpty,
        incrementSelfTry: isSelfTry,
        incrementAttempt: isSelfTry || actionType === 'question',
        incrementHint: actionType === 'hint',
        incrementSolutionRequest: actionType === 'solution',
        unlockSolution: allowFullSolution,
        checkAttempted: actionType === 'quick_check',
        checkCorrect: actionType === 'quick_check' && aiResult.isCheckCorrect,
        quickCheckPrompt: allowFullSolution ? '' : aiResult.quickCheckQuestion,
        pointsAwarded,
        chestnutsAwarded,
        rewardReason,
        rewardCategory,
      });

      res.json({
        conversation: saved.conversation,
        user: saved.user,
        solutionGated: false,
        rewardNotification:
          pointsAwarded > 0
            ? {
                pointsEarned: pointsAwarded,
                chestnutsEarned: chestnutsAwarded,
                message: `Tuyệt vời! ${rewardReason}: +${pointsAwarded} điểm & +${chestnutsAwarded} hạt dẻ`,
              }
            : null,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Không thể xử lý yêu cầu chat lúc này.',
      });
    }
  });

  // Student AI Tutor endpoints
  app.get('/api/tutor/sessions', requireAuth('student'), (req: AuthedRequest, res) => {
    res.json({ sessions: getStudentTutorSessions(req.authUser!.id) });
  });

  app.post('/api/tutor/sessions', requireAuth('student'), async (req: AuthedRequest, res) => {
    try {
      const { subject, title, problemStatement } = (req.body || {}) as {
        subject?: string;
        title?: string;
        problemStatement?: string;
      };
      if (!problemStatement || !problemStatement.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập đề bài cần luyện tập.' });
        return;
      }
      const cleanSubject = sanitizeSubject(subject);
      const firstPrompt = await generateTutorFirstStep({
        subject: cleanSubject,
        problemStatement: problemStatement.trim(),
      });
      const session = await createTutorSession({
        studentId: req.authUser!.id,
        subject: cleanSubject,
        title: title?.trim() || problemStatement.trim().slice(0, 48),
        problemStatement: problemStatement.trim(),
        firstPrompt,
      });
      res.status(201).json({ session });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Không thể tạo phiên Tutor.' });
    }
  });

  app.post('/api/tutor/sessions/:id/step', requireAuth('student'), async (req: AuthedRequest, res) => {
    try {
      const { answer } = (req.body || {}) as { answer?: string };
      if (!answer || !answer.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập câu trả lời của bạn trước khi kiểm tra.' });
        return;
      }
      const sessions = getStudentTutorSessions(req.authUser!.id);
      const target = sessions.find((s) => s.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Không tìm thấy phiên học này.' });
        return;
      }
      const currentStep = target.steps[target.currentStepIndex];
      const evaluation = await evaluateTutorStep({
        subject: target.subject,
        problemStatement: target.problemStatement,
        stepNumber: currentStep.stepNumber,
        stepPrompt: currentStep.prompt,
        studentAnswer: answer.trim(),
      });
      const updated = await advanceTutorSession({
        studentId: req.authUser!.id,
        sessionId: target.id,
        studentAnswer: answer.trim(),
        feedback: evaluation.feedback,
        isCorrect: evaluation.isCorrect,
        nextPrompt: evaluation.nextPrompt,
        completed: evaluation.completed,
      });
      res.json({
        session: updated.session,
        user: updated.user,
        rewardNotification: {
          pointsEarned: updated.pointsEarned,
          chestnutsEarned: updated.chestnutsEarned,
          message: `Hoàn thành bước ${currentStep.stepNumber}: +${updated.pointsEarned} điểm & +${updated.chestnutsEarned} hạt dẻ`,
        },
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Lỗi khi kiểm tra bước học.' });
    }
  });

  // Review Notebook endpoints
  app.get('/api/notes', requireAuth('student'), (req: AuthedRequest, res) => {
    res.json({ notes: getStudentNotes(req.authUser!.id) });
  });

  app.post('/api/notes', requireAuth('student'), async (req: AuthedRequest, res) => {
    try {
      const { subject, title, content, sourceConversationId } = (req.body || {}) as {
        subject?: string;
        title?: string;
        content?: string;
        sourceConversationId?: string;
      };
      if (!title?.trim() || !content?.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập tiêu đề và nội dung cần ôn tập.' });
        return;
      }
      const note = await createStudentNote({
        studentId: req.authUser!.id,
        subject: sanitizeSubject(subject),
        title,
        content,
        sourceConversationId,
      });
      res.status(201).json({ note });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể lưu ghi chú.' });
    }
  });

  app.patch('/api/notes/:id', requireAuth('student'), async (req: AuthedRequest, res) => {
    try {
      const { status } = (req.body || {}) as { status?: NoteStatus };
      if (status !== 'todo' && status !== 'in_progress' && status !== 'done') {
        res.status(400).json({ error: 'Trạng thái không hợp lệ.' });
        return;
      }
      const note = await updateStudentNoteStatus(req.authUser!.id, String(req.params.id), status);
      res.json({ note });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Không tìm thấy ghi chú.' });
    }
  });

  app.delete('/api/notes/:id', requireAuth('student'), async (req: AuthedRequest, res) => {
    try {
      await deleteStudentNote(req.authUser!.id, String(req.params.id));
      res.json({ ok: true });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Không tìm thấy ghi chú.' });
    }
  });

  // Thinking Journal & Goal
  app.get('/api/journal', requireAuth('student'), (req: AuthedRequest, res) => {
    res.json({ journal: getStudentJournal(req.authUser!.id) });
  });

  app.patch('/api/journal/goal', requireAuth('student'), async (req: AuthedRequest, res) => {
    try {
      const { weeklyGoal } = (req.body || {}) as { weeklyGoal?: number };
      const user = await updateWeeklyGoal(req.authUser!.id, Number(weeklyGoal || 5));
      res.json({ user, journal: getStudentJournal(req.authUser!.id) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể cập nhật mục tiêu.' });
    }
  });

  // Leaderboard
  app.get('/api/leaderboard', requireAuth('student'), (req: AuthedRequest, res) => {
    res.json({ entries: getLeaderboard(req.authUser!.id) });
  });

  // Chestnut Store
  app.get('/api/rewards', requireAuth('student'), (req: AuthedRequest, res) => {
    const data = getStudentRedemptions(req.authUser!.id);
    res.json({
      catalog: REWARD_CATALOG,
      chestnuts: data.chestnuts,
      redemptions: data.redemptions,
      transactions: data.transactions,
    });
  });

  app.post('/api/rewards/redeem', requireAuth('student'), async (req: AuthedRequest, res) => {
    try {
      const { rewardId, note } = (req.body || {}) as { rewardId?: string; note?: string };
      const result = await redeemReward(req.authUser!.id, rewardId || '', note);
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Đổi quà thất bại.' });
    }
  });

  // Survey & Mini-game
  app.get('/api/activities', requireAuth('student'), (req: AuthedRequest, res) => {
    res.json(getStudentSurveysAndGames(req.authUser!.id));
  });

  app.post('/api/survey', requireAuth('student'), async (req: AuthedRequest, res) => {
    try {
      const body = (req.body || {}) as {
        selfTryBeforeAi?: 'always' | 'sometimes' | 'rarely';
        confidenceLevel?: number;
        hardestSubject?: string;
        reflection?: string;
      };
      if (!body.reflection?.trim()) {
        res.status(400).json({ error: 'Vui lòng chia sẻ ngắn gọn điều bạn muốn cải thiện.' });
        return;
      }
      const saved = await submitSurvey({
        studentId: req.authUser!.id,
        selfTryBeforeAi: body.selfTryBeforeAi || 'sometimes',
        confidenceLevel: Number(body.confidenceLevel || 3),
        hardestSubject: sanitizeSubject(body.hardestSubject),
        reflection: body.reflection,
      });
      res.status(201).json({
        ...saved,
        rewardNotification: {
          pointsEarned: saved.pointsEarned,
          chestnutsEarned: saved.chestnutsEarned,
          message: `Cảm ơn bạn đã hoàn thành khảo sát: +${saved.pointsEarned} điểm & +${saved.chestnutsEarned} hạt dẻ`,
        },
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể lưu khảo sát.' });
    }
  });

  app.post('/api/minigame', requireAuth('student'), async (req: AuthedRequest, res) => {
    try {
      const { score, totalQuestions } = (req.body || {}) as {
        score?: number;
        totalQuestions?: number;
      };
      const saved = await submitMiniGame({
        studentId: req.authUser!.id,
        score: Number(score || 0),
        totalQuestions: Number(totalQuestions || 5),
      });
      res.status(201).json({
        ...saved,
        rewardNotification: {
          pointsEarned: saved.attempt.pointsEarned,
          chestnutsEarned: saved.attempt.chestnutsEarned,
          message: `Hoàn thành thử thách (${saved.attempt.score}/${saved.attempt.totalQuestions}): +${saved.attempt.pointsEarned} điểm & +${saved.attempt.chestnutsEarned} hạt dẻ`,
        },
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể lưu kết quả.' });
    }
  });

  // Teacher Dashboard endpoints (Strict RBAC: role === 'teacher')
  app.get('/api/teacher/overview', requireAuth('teacher'), (req, res) => {
    const overview = getTeacherOverview({
      from: parseDateParam(req.query.from),
      to: parseDateParam(req.query.to),
      subject: parseSubjectFilter(req.query.subject),
      risk: parseRiskFilter(req.query.risk),
    });
    res.json(overview);
  });

  app.get('/api/teacher/export', requireAuth('teacher'), (req, res) => {
    const overview = getTeacherOverview({
      from: parseDateParam(req.query.from),
      to: parseDateParam(req.query.to),
      subject: parseSubjectFilter(req.query.subject),
      risk: parseRiskFilter(req.query.risk),
    });
    const csv = buildTeacherCsv(overview);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="thinkbridge-bao-cao-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    res.send(csv);
  });

  app.get('/api/teacher/students/:id', requireAuth('teacher'), (req, res) => {
    const detail = getTeacherStudentDetail(String(req.params.id), {
      from: parseDateParam(req.query.from),
      to: parseDateParam(req.query.to),
      subject: parseSubjectFilter(req.query.subject),
    });
    if (!detail) {
      res.status(404).json({ error: 'Không tìm thấy học sinh.' });
      return;
    }
    res.json(detail);
  });

  app.post('/api/teacher/students/:id/notes', requireAuth('teacher'), async (req: AuthedRequest, res) => {
    try {
      const { focusArea, planText } = (req.body || {}) as {
        focusArea?: string;
        planText?: string;
      };
      const note = await addTeacherSupportNote({
        studentId: String(req.params.id),
        teacherId: req.authUser!.id,
        teacherName: req.authUser!.name,
        focusArea: focusArea || 'Tư duy tự lập',
        planText: planText || '',
      });
      res.status(201).json({ note });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Không thể lưu ghi chú hỗ trợ.' });
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ThinkBridge server listening on http://0.0.0.0:${port}`);
  });
}

const isEntrypoint =
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isEntrypoint) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
