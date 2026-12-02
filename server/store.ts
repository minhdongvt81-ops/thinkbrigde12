import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ChatConversation,
  ChatMessage,
  DailyActivityPoint,
  LeaderboardEntry,
  MiniGameAttempt,
  NoteStatus,
  PointTransaction,
  PublicUser,
  RedemptionRecord,
  ReviewNote,
  RiskLevel,
  StudentBadge,
  StudentBehaviorMetrics,
  StudentJournalData,
  StudentJournalDay,
  Subject,
  SurveyEntry,
  TeacherOverviewResponse,
  TeacherStudentDetailResponse,
  TeacherSupportNote,
  TutorSession,
  UserRole,
} from '../src/types.ts';
import { SUBJECTS } from '../src/types.ts';

interface StoredUser {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  className: string;
  passwordSalt: string;
  passwordHash: string;
  points: number;
  chestnuts: number;
  weeklyGoal: number;
  createdAt: string;
}

interface DatabaseSchema {
  users: StoredUser[];
  conversations: ChatConversation[];
  tutorSessions: TutorSession[];
  reviewNotes: ReviewNote[];
  pointTransactions: PointTransaction[];
  redemptions: RedemptionRecord[];
  surveys: SurveyEntry[];
  minigameAttempts: MiniGameAttempt[];
  supportNotes: TeacherSupportNote[];
}

export const REWARD_CATALOG = [
  {
    id: 'reward-notebook',
    name: 'Sổ tay bìa Kraft & Bút mực ThinkBridge',
    description: 'Bộ sổ ghi chép giấy dày chống lem và bút mực xanh rừng cho buổi tự học.',
    costChestnuts: 25,
    imageUrl: '/src/assets/images/reward_notebook_set_1796053922412.jpg',
    category: 'stationery' as const,
    stockLabel: 'Có sẵn tại văn phòng lớp',
  },
  {
    id: 'reward-pin',
    name: 'Huy hiệu Cú Học Giả mạ đồng',
    description: 'Huy hiệu cài balo dành cho học sinh rèn thói quen tự thử trước khi hỏi AI.',
    costChestnuts: 15,
    imageUrl: '/src/assets/images/reward_enamel_pin_1796053922619.jpg',
    category: 'badge' as const,
    stockLabel: 'Đổi trực tiếp',
  },
  {
    id: 'reward-lamp',
    name: 'Đèn bàn học ánh sáng ấm',
    description: 'Đèn LED để bàn bảo vệ mắt cho góc học tập buổi tối.',
    costChestnuts: 60,
    imageUrl: '/src/assets/images/reward_desk_lamp_1796053923674.jpg',
    category: 'stationery' as const,
    stockLabel: 'Phần thưởng đặc biệt cuối kỳ',
  },
  {
    id: 'reward-bonus-pass',
    name: 'Phiếu cộng điểm chuyên cần',
    description: 'Quy đổi 1 phiếu ghi nhận nỗ lực tự học với giáo viên chủ nhiệm.',
    costChestnuts: 10,
    category: 'perk' as const,
    stockLabel: 'Xác nhận trực tuyến',
  },
];

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export function getDbPath(): string {
  const custom = process.env.THINKBRIDGE_DB_PATH;
  if (custom && custom.trim()) {
    return path.resolve(custom.trim());
  }
  return path.resolve(process.cwd(), 'data', 'thinkbridge-db.json');
}

function createEmptyDb(): DatabaseSchema {
  return {
    users: [],
    conversations: [],
    tutorSessions: [],
    reviewNotes: [],
    pointTransactions: [],
    redemptions: [],
    surveys: [],
    minigameAttempts: [],
    supportNotes: [],
  };
}

let writeQueue: Promise<void> = Promise.resolve();

function loadDbSync(): DatabaseSchema {
  const dbPath = getDbPath();
  if (!fs.existsSync(dbPath)) {
    return createEmptyDb();
  }
  try {
    const raw = fs.readFileSync(dbPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      tutorSessions: Array.isArray(parsed.tutorSessions) ? parsed.tutorSessions : [],
      reviewNotes: Array.isArray(parsed.reviewNotes) ? parsed.reviewNotes : [],
      pointTransactions: Array.isArray(parsed.pointTransactions) ? parsed.pointTransactions : [],
      redemptions: Array.isArray(parsed.redemptions) ? parsed.redemptions : [],
      surveys: Array.isArray(parsed.surveys) ? parsed.surveys : [],
      minigameAttempts: Array.isArray(parsed.minigameAttempts) ? parsed.minigameAttempts : [],
      supportNotes: Array.isArray(parsed.supportNotes) ? parsed.supportNotes : [],
    };
  } catch {
    return createEmptyDb();
  }
}

function saveDbSync(db: DatabaseSchema): void {
  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = `${dbPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tempPath, dbPath);
}

export async function mutateDb<T>(fn: (db: DatabaseSchema) => T | Promise<T>): Promise<T> {
  const next = writeQueue.then(async () => {
    const db = loadDbSync();
    const result = await fn(db);
    saveDbSync(db);
    return result;
  });
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function readDb(): DatabaseSchema {
  return loadDbSync();
}

export function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function timingSafeCompareString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function signSessionToken(user: { id: string; role: UserRole; username: string }): string {
  const payload = {
    uid: user.id,
    role: user.role,
    username: user.username,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string
): { uid: string; role: UserRole; username: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
      uid?: string;
      role?: UserRole;
      username?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.role || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return {
      uid: parsed.uid,
      role: parsed.role,
      username: parsed.username || '',
    };
  } catch {
    return null;
  }
}

export function toPublicUser(u: StoredUser): PublicUser {
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    role: u.role,
    className: u.className,
    points: u.points,
    chestnuts: u.chestnuts,
    weeklyGoal: u.weeklyGoal,
    createdAt: u.createdAt,
  };
}

export function isAdminSetupRequired(): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) {
    return false;
  }
  const db = loadDbSync();
  return !db.users.some((u) => u.role === 'teacher');
}

export async function setupInitialAdmin(password: string, name?: string): Promise<PublicUser> {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) {
    throw new Error('Tài khoản giáo viên đã được cấu hình qua biến môi trường.');
  }
  if (!password || password.length < 6) {
    throw new Error('Mật khẩu giáo viên phải có ít nhất 6 ký tự.');
  }
  return mutateDb((db) => {
    const existingTeacher = db.users.find((u) => u.role === 'teacher');
    if (existingTeacher) {
      throw new Error('Tài khoản quản trị giáo viên đã được thiết lập trước đó.');
    }
    const { salt, hash } = hashPassword(password);
    const adminUser: StoredUser = {
      id: `teacher_${crypto.randomUUID()}`,
      username: 'admin',
      name: name?.trim() || 'Giáo viên phụ trách',
      role: 'teacher',
      className: 'Quản trị lớp học',
      passwordSalt: salt,
      passwordHash: hash,
      points: 0,
      chestnuts: 0,
      weeklyGoal: 0,
      createdAt: new Date().toISOString(),
    };
    db.users.push(adminUser);
    return toPublicUser(adminUser);
  });
}

export async function registerStudent(input: {
  username: string;
  password: string;
  name: string;
  className: string;
}): Promise<PublicUser> {
  const username = input.username.trim().toLowerCase();
  const name = input.name.trim();
  const className = input.className.trim() || 'Lớp tự học';
  if (!username || username.length < 3 || !/^[a-z0-9._@-]+$/.test(username)) {
    throw new Error('Tên đăng nhập cần từ 3 ký tự trở lên (chữ thường, số, ., _, -, @).');
  }
  if (username === 'admin') {
    throw new Error('Tên đăng nhập "admin" được dành riêng cho tài khoản giáo viên.');
  }
  if (!name || name.length < 2) {
    throw new Error('Vui lòng nhập họ và tên đầy đủ.');
  }
  if (!input.password || input.password.length < 6) {
    throw new Error('Mật khẩu cần tối thiểu 6 ký tự.');
  }

  return mutateDb((db) => {
    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      throw new Error('Tên đăng nhập này đã tồn tại. Vui lòng chọn tên khác.');
    }
    const { salt, hash } = hashPassword(input.password);
    const student: StoredUser = {
      id: `stu_${crypto.randomUUID()}`,
      username,
      name,
      role: 'student',
      className,
      passwordSalt: salt,
      passwordHash: hash,
      points: 0,
      chestnuts: 0,
      weeklyGoal: 5,
      createdAt: new Date().toISOString(),
    };
    db.users.push(student);
    return toPublicUser(student);
  });
}

export async function authenticateUser(
  usernameRaw: string,
  password: string,
  expectedRole?: UserRole
): Promise<PublicUser> {
  const username = usernameRaw.trim().toLowerCase();
  if (!username || !password) {
    throw new Error('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
  }

  const envAdminPass = process.env.ADMIN_PASSCODE?.trim();
  if (username === 'admin' && envAdminPass && envAdminPass.length > 0) {
    if (!timingSafeCompareString(password, envAdminPass)) {
      throw new Error('Mật khẩu giáo viên không chính xác.');
    }
    if (expectedRole && expectedRole !== 'teacher') {
      throw new Error('Tài khoản admin thuộc khu vực giáo viên. Vui lòng chuyển sang tab Giáo viên.');
    }
    return mutateDb((db) => {
      let admin = db.users.find((u) => u.role === 'teacher' && u.username === 'admin');
      if (!admin) {
        const { salt, hash } = hashPassword(envAdminPass);
        admin = {
          id: 'teacher_admin',
          username: 'admin',
          name: 'Giáo viên phụ trách',
          role: 'teacher',
          className: 'Quản trị lớp học',
          passwordSalt: salt,
          passwordHash: hash,
          points: 0,
          chestnuts: 0,
          weeklyGoal: 0,
          createdAt: new Date().toISOString(),
        };
        db.users.push(admin);
      }
      return toPublicUser(admin);
    });
  }

  const db = loadDbSync();
  const user = db.users.find((u) => u.username.toLowerCase() === username);
  if (!user) {
    throw new Error('Không tìm thấy tài khoản này. Vui lòng kiểm tra lại hoặc đăng ký mới.');
  }
  if (expectedRole && user.role !== expectedRole) {
    if (user.role === 'teacher') {
      throw new Error('Tài khoản giáo viên vui lòng đăng nhập tại mục Giáo viên.');
    }
    throw new Error('Tài khoản học sinh không có quyền truy cập khu vực giáo viên.');
  }
  if (!verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    throw new Error('Mật khẩu không đúng. Vui lòng kiểm tra lại.');
  }
  return toPublicUser(user);
}

export function getUserById(userId: string): PublicUser | null {
  const db = loadDbSync();
  const found = db.users.find((u) => u.id === userId);
  return found ? toPublicUser(found) : null;
}

export function getRankTitle(points: number): string {
  if (points >= 250) return 'Học giả ThinkBridge';
  if (points >= 120) return 'Nhà tư duy';
  if (points >= 40) return 'Người khám phá';
  return 'Mầm non tư duy';
}

export function sanitizeSubject(subject?: string): Subject {
  if (subject && SUBJECTS.includes(subject as Subject)) {
    return subject as Subject;
  }
  return 'Toán';
}

function isWithinDateRange(isoDate: string, from: string | null, to: string | null): boolean {
  const day = isoDate.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

export function getStudentConversations(studentId: string): ChatConversation[] {
  const db = loadDbSync();
  return db.conversations
    .filter((c) => c.studentId === studentId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getStudentConversationById(
  studentId: string,
  conversationId: string
): ChatConversation | null {
  const db = loadDbSync();
  const conv = db.conversations.find(
    (c) => c.id === conversationId && c.studentId === studentId
  );
  return conv || null;
}

export async function createConversation(
  studentId: string,
  subject: Subject,
  title?: string
): Promise<ChatConversation> {
  return mutateDb((db) => {
    const now = new Date().toISOString();
    const conv: ChatConversation = {
      id: `conv_${crypto.randomUUID()}`,
      studentId,
      title: title?.trim() || `Hỏi bài ${subject}`,
      subject,
      attemptsCount: 0,
      selfTryCount: 0,
      hintsCount: 0,
      solutionRequestedCount: 0,
      solutionsUnlocked: false,
      checksAttempted: 0,
      checksCorrect: 0,
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    db.conversations.push(conv);
    return conv;
  });
}

export async function recordChatTurn(params: {
  studentId: string;
  conversationId: string;
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
  titleIfEmpty?: string;
  incrementSelfTry: boolean;
  incrementAttempt: boolean;
  incrementHint: boolean;
  incrementSolutionRequest: boolean;
  unlockSolution: boolean;
  checkAttempted: boolean;
  checkCorrect: boolean;
  quickCheckPrompt?: string;
  pointsAwarded: number;
  chestnutsAwarded: number;
  rewardReason?: string;
  rewardCategory?: PointTransaction['category'];
}): Promise<{
  conversation: ChatConversation;
  user: PublicUser;
}> {
  return mutateDb((db) => {
    const conv = db.conversations.find(
      (c) => c.id === params.conversationId && c.studentId === params.studentId
    );
    if (!conv) {
      throw new Error('Không tìm thấy cuộc trò chuyện.');
    }
    const student = db.users.find((u) => u.id === params.studentId);
    if (!student) {
      throw new Error('Không tìm thấy tài khoản học sinh.');
    }

    if (conv.messages.length === 0 && params.titleIfEmpty) {
      conv.title = params.titleIfEmpty;
    }

    conv.messages.push(params.userMessage, params.assistantMessage);
    if (params.incrementAttempt) conv.attemptsCount += 1;
    if (params.incrementSelfTry) conv.selfTryCount += 1;
    if (params.incrementHint) conv.hintsCount += 1;
    if (params.incrementSolutionRequest) conv.solutionRequestedCount += 1;
    if (params.unlockSolution) conv.solutionsUnlocked = true;
    if (params.checkAttempted) conv.checksAttempted += 1;
    if (params.checkCorrect) conv.checksCorrect += 1;
    if (params.quickCheckPrompt !== undefined) {
      conv.quickCheckPrompt = params.quickCheckPrompt || undefined;
    }
    conv.updatedAt = params.assistantMessage.createdAt;

    if (params.pointsAwarded > 0 || params.chestnutsAwarded > 0) {
      student.points += params.pointsAwarded;
      student.chestnuts += params.chestnutsAwarded;
      db.pointTransactions.push({
        id: `tx_${crypto.randomUUID()}`,
        studentId: student.id,
        pointsDelta: params.pointsAwarded,
        chestnutsDelta: params.chestnutsAwarded,
        reason: params.rewardReason || 'Học tập chủ động cùng ThinkBridge',
        category: params.rewardCategory || 'self_try',
        createdAt: params.assistantMessage.createdAt,
      });
    }

    return {
      conversation: conv,
      user: toPublicUser(student),
    };
  });
}

export function getStudentTutorSessions(studentId: string): TutorSession[] {
  const db = loadDbSync();
  return db.tutorSessions
    .filter((s) => s.studentId === studentId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function createTutorSession(params: {
  studentId: string;
  subject: Subject;
  title: string;
  problemStatement: string;
  firstPrompt: string;
}): Promise<TutorSession> {
  return mutateDb((db) => {
    const now = new Date().toISOString();
    const session: TutorSession = {
      id: `tutor_${crypto.randomUUID()}`,
      studentId: params.studentId,
      title: params.title,
      subject: params.subject,
      problemStatement: params.problemStatement,
      currentStepIndex: 0,
      completed: false,
      steps: [
        {
          stepNumber: 1,
          prompt: params.firstPrompt,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    db.tutorSessions.push(session);
    return session;
  });
}

export async function advanceTutorSession(params: {
  studentId: string;
  sessionId: string;
  studentAnswer: string;
  feedback: string;
  isCorrect: boolean;
  nextPrompt?: string;
  completed: boolean;
}): Promise<{ session: TutorSession; user: PublicUser; pointsEarned: number; chestnutsEarned: number }> {
  return mutateDb((db) => {
    const session = db.tutorSessions.find(
      (s) => s.id === params.sessionId && s.studentId === params.studentId
    );
    if (!session) throw new Error('Không tìm thấy phiên AI Tutor.');
    const student = db.users.find((u) => u.id === params.studentId);
    if (!student) throw new Error('Không tìm thấy học sinh.');

    const current = session.steps[session.currentStepIndex];
    if (!current) throw new Error('Không tìm thấy bước học hiện tại.');

    current.studentAnswer = params.studentAnswer;
    current.feedback = params.feedback;
    current.isCorrect = params.isCorrect;

    const now = new Date().toISOString();
    if (params.completed) {
      session.completed = true;
    } else if (params.nextPrompt) {
      session.steps.push({
        stepNumber: session.steps.length + 1,
        prompt: params.nextPrompt,
      });
      session.currentStepIndex = session.steps.length - 1;
    }
    session.updatedAt = now;

    const pointsEarned = params.isCorrect ? 15 : 8;
    const chestnutsEarned = params.isCorrect ? 3 : 1;
    student.points += pointsEarned;
    student.chestnuts += chestnutsEarned;
    db.pointTransactions.push({
      id: `tx_${crypto.randomUUID()}`,
      studentId: student.id,
      pointsDelta: pointsEarned,
      chestnutsDelta: chestnutsEarned,
      reason: params.completed ? 'Hoàn thành bài luyện AI Tutor' : 'Hoàn thành 1 bước AI Tutor',
      category: 'tutor_step',
      createdAt: now,
    });

    return {
      session,
      user: toPublicUser(student),
      pointsEarned,
      chestnutsEarned,
    };
  });
}

export function getStudentNotes(studentId: string): ReviewNote[] {
  const db = loadDbSync();
  return db.reviewNotes
    .filter((n) => n.studentId === studentId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function createStudentNote(params: {
  studentId: string;
  subject: Subject;
  title: string;
  content: string;
  sourceConversationId?: string;
}): Promise<ReviewNote> {
  return mutateDb((db) => {
    const now = new Date().toISOString();
    const note: ReviewNote = {
      id: `note_${crypto.randomUUID()}`,
      studentId: params.studentId,
      subject: params.subject,
      title: params.title.trim(),
      content: params.content.trim(),
      status: 'todo',
      sourceConversationId: params.sourceConversationId,
      createdAt: now,
      updatedAt: now,
    };
    db.reviewNotes.push(note);
    return note;
  });
}

export async function updateStudentNoteStatus(
  studentId: string,
  noteId: string,
  status: NoteStatus
): Promise<ReviewNote> {
  return mutateDb((db) => {
    const note = db.reviewNotes.find((n) => n.id === noteId && n.studentId === studentId);
    if (!note) throw new Error('Không tìm thấy ghi chú ôn tập.');
    note.status = status;
    note.updatedAt = new Date().toISOString();
    return note;
  });
}

export async function deleteStudentNote(studentId: string, noteId: string): Promise<void> {
  return mutateDb((db) => {
    const idx = db.reviewNotes.findIndex((n) => n.id === noteId && n.studentId === studentId);
    if (idx === -1) throw new Error('Không tìm thấy ghi chú ôn tập.');
    db.reviewNotes.splice(idx, 1);
  });
}

export async function updateWeeklyGoal(studentId: string, goal: number): Promise<PublicUser> {
  const clamped = Math.max(1, Math.min(50, Math.round(goal)));
  return mutateDb((db) => {
    const student = db.users.find((u) => u.id === studentId && u.role === 'student');
    if (!student) throw new Error('Không tìm thấy học sinh.');
    student.weeklyGoal = clamped;
    return toPublicUser(student);
  });
}

export function getStudentJournal(studentId: string): StudentJournalData {
  const db = loadDbSync();
  const student = db.users.find((u) => u.id === studentId);
  const weeklyGoal = student?.weeklyGoal || 5;

  const convs = db.conversations.filter((c) => c.studentId === studentId);
  const txs = db.pointTransactions.filter((t) => t.studentId === studentId);

  const today = new Date();
  const days: StudentJournalDay[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const isoDay = d.toISOString().slice(0, 10);

    let selfTryCount = 0;
    let hintCount = 0;
    let solutionUnlockCount = 0;

    for (const c of convs) {
      for (const m of c.messages) {
        if (m.createdAt.slice(0, 10) !== isoDay) continue;
        if (m.role === 'user' && m.isSelfTry) selfTryCount += 1;
        if (m.role === 'user' && m.actionType === 'hint') hintCount += 1;
        if (m.role === 'assistant' && m.actionType === 'solution') solutionUnlockCount += 1;
      }
    }

    let pointsEarned = 0;
    let chestnutsEarned = 0;
    for (const t of txs) {
      if (t.createdAt.slice(0, 10) === isoDay) {
        if (t.pointsDelta > 0) pointsEarned += t.pointsDelta;
        if (t.chestnutsDelta > 0) chestnutsEarned += t.chestnutsDelta;
      }
    }

    days.push({
      date: isoDay,
      selfTryCount,
      hintCount,
      solutionUnlockCount,
      pointsEarned,
      chestnutsEarned,
      triedBeforeAsking: selfTryCount > 0,
    });
  }

  let totalSelfTries = 0;
  let totalHints = 0;
  let totalSolutionsUnlocked = 0;
  let convsWithAttemptFirst = 0;

  for (const c of convs) {
    totalSelfTries += c.selfTryCount;
    totalHints += c.hintsCount;
    if (c.solutionsUnlocked) totalSolutionsUnlocked += 1;
    if (c.selfTryCount > 0) convsWithAttemptFirst += 1;
  }

  const weeklySelfTries = days.reduce((sum, d) => sum + d.selfTryCount, 0);
  const activeDaysInWeek = days.filter((d) => d.triedBeforeAsking).length;
  const triedBeforeAskingRate =
    convs.length > 0 ? Math.round((convsWithAttemptFirst / convs.length) * 100) : null;

  const badges: StudentBadge[] = [
    {
      id: 'badge-starter',
      title: 'Người khởi đầu',
      description: 'Hoàn thành lần tự thử suy nghĩ đầu tiên trước khi mở lời giải.',
      unlocked: totalSelfTries >= 1,
      progressText: `${Math.min(totalSelfTries, 1)}/1 lần tự thử`,
    },
    {
      id: 'badge-independent',
      title: 'Tư duy độc lập',
      description: 'Đạt ít nhất 5 lần tự giải hoặc đưa ra hướng nghĩ riêng.',
      unlocked: totalSelfTries >= 5,
      progressText: `${Math.min(totalSelfTries, 5)}/5 lần tự thử`,
    },
    {
      id: 'badge-streak-3',
      title: 'Bền bỉ 3 ngày',
      description: 'Có ít nhất 3 ngày trong tuần tự thử trước khi hỏi đáp án.',
      unlocked: activeDaysInWeek >= 3,
      progressText: `${Math.min(activeDaysInWeek, 3)}/3 ngày trong tuần`,
    },
    {
      id: 'badge-scholar',
      title: 'Đạt mục tiêu tuần',
      description: `Hoàn thành mục tiêu ${weeklyGoal} lần tự thử trong 7 ngày qua.`,
      unlocked: weeklySelfTries >= weeklyGoal,
      progressText: `${weeklySelfTries}/${weeklyGoal} lần tuần này`,
    },
  ];

  return {
    weeklyGoal,
    weeklySelfTries,
    totalSelfTries,
    totalHints,
    totalSolutionsUnlocked,
    triedBeforeAskingRate,
    days,
    badges,
  };
}

export function getLeaderboard(currentUserId: string): LeaderboardEntry[] {
  const db = loadDbSync();
  return db.users
    .filter((u) => u.role === 'student')
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
    .map((u) => ({
      id: u.id,
      name: u.name,
      className: u.className,
      points: u.points,
      rankTitle: getRankTitle(u.points),
      isCurrentUser: u.id === currentUserId,
    }));
}

export function getStudentRedemptions(studentId: string): {
  chestnuts: number;
  redemptions: RedemptionRecord[];
  transactions: PointTransaction[];
} {
  const db = loadDbSync();
  const student = db.users.find((u) => u.id === studentId);
  return {
    chestnuts: student?.chestnuts ?? 0,
    redemptions: db.redemptions
      .filter((r) => r.studentId === studentId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    transactions: db.pointTransactions
      .filter((t) => t.studentId === studentId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 20),
  };
}

export async function redeemReward(
  studentId: string,
  rewardId: string,
  note?: string
): Promise<{ user: PublicUser; redemption: RedemptionRecord }> {
  const item = REWARD_CATALOG.find((r) => r.id === rewardId);
  if (!item) {
    throw new Error('Không tìm thấy phần quà này.');
  }

  return mutateDb((db) => {
    const student = db.users.find((u) => u.id === studentId && u.role === 'student');
    if (!student) {
      throw new Error('Không tìm thấy tài khoản học sinh.');
    }
    if (student.chestnuts < item.costChestnuts) {
      const missing = item.costChestnuts - student.chestnuts;
      throw new Error(`Bạn còn thiếu ${missing} hạt dẻ nữa để đổi "${item.name}".`);
    }

    const now = new Date().toISOString();
    student.chestnuts -= item.costChestnuts;
    const redemption: RedemptionRecord = {
      id: `red_${crypto.randomUUID()}`,
      studentId: student.id,
      rewardId: item.id,
      rewardName: item.name,
      costChestnuts: item.costChestnuts,
      status: 'requested',
      note: note?.trim() || undefined,
      createdAt: now,
    };
    db.redemptions.push(redemption);
    db.pointTransactions.push({
      id: `tx_${crypto.randomUUID()}`,
      studentId: student.id,
      pointsDelta: 0,
      chestnutsDelta: -item.costChestnuts,
      reason: `Đổi quà: ${item.name}`,
      category: 'redeem',
      createdAt: now,
    });

    return {
      user: toPublicUser(student),
      redemption,
    };
  });
}

export function getStudentSurveysAndGames(studentId: string): {
  surveys: SurveyEntry[];
  minigameAttempts: MiniGameAttempt[];
} {
  const db = loadDbSync();
  return {
    surveys: db.surveys
      .filter((s) => s.studentId === studentId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    minigameAttempts: db.minigameAttempts
      .filter((m) => m.studentId === studentId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

export async function submitSurvey(params: {
  studentId: string;
  selfTryBeforeAi: 'always' | 'sometimes' | 'rarely';
  confidenceLevel: number;
  hardestSubject: Subject;
  reflection: string;
}): Promise<{ survey: SurveyEntry; user: PublicUser; pointsEarned: number; chestnutsEarned: number }> {
  return mutateDb((db) => {
    const student = db.users.find((u) => u.id === params.studentId && u.role === 'student');
    if (!student) throw new Error('Không tìm thấy tài khoản học sinh.');

    const now = new Date().toISOString();
    const survey: SurveyEntry = {
      id: `srv_${crypto.randomUUID()}`,
      studentId: student.id,
      selfTryBeforeAi: params.selfTryBeforeAi,
      confidenceLevel: Math.max(1, Math.min(5, Math.round(params.confidenceLevel))),
      hardestSubject: params.hardestSubject,
      reflection: params.reflection.trim(),
      createdAt: now,
    };
    db.surveys.push(survey);

    const pointsEarned = 10;
    const chestnutsEarned = 2;
    student.points += pointsEarned;
    student.chestnuts += chestnutsEarned;
    db.pointTransactions.push({
      id: `tx_${crypto.randomUUID()}`,
      studentId: student.id,
      pointsDelta: pointsEarned,
      chestnutsDelta: chestnutsEarned,
      reason: 'Hoàn thành khảo sát phản chiếu thói quen học',
      category: 'survey',
      createdAt: now,
    });

    return {
      survey,
      user: toPublicUser(student),
      pointsEarned,
      chestnutsEarned,
    };
  });
}

export async function submitMiniGame(params: {
  studentId: string;
  score: number;
  totalQuestions: number;
}): Promise<{ attempt: MiniGameAttempt; user: PublicUser }> {
  return mutateDb((db) => {
    const student = db.users.find((u) => u.id === params.studentId && u.role === 'student');
    if (!student) throw new Error('Không tìm thấy tài khoản học sinh.');

    const totalQuestions = Math.max(1, Math.min(10, Math.round(params.totalQuestions)));
    const score = Math.max(0, Math.min(totalQuestions, Math.round(params.score)));
    const pointsEarned = score * 5 + 5;
    const chestnutsEarned = score >= 3 ? 2 : 1;
    const now = new Date().toISOString();

    const attempt: MiniGameAttempt = {
      id: `mg_${crypto.randomUUID()}`,
      studentId: student.id,
      score,
      totalQuestions,
      pointsEarned,
      chestnutsEarned,
      createdAt: now,
    };
    db.minigameAttempts.push(attempt);

    student.points += pointsEarned;
    student.chestnuts += chestnutsEarned;
    db.pointTransactions.push({
      id: `tx_${crypto.randomUUID()}`,
      studentId: student.id,
      pointsDelta: pointsEarned,
      chestnutsDelta: chestnutsEarned,
      reason: `Hoàn thành Mini-game tư duy (${score}/${totalQuestions})`,
      category: 'minigame',
      createdAt: now,
    });

    return {
      attempt,
      user: toPublicUser(student),
    };
  });
}

function computeRiskLevel(params: {
  selfTryCount: number;
  hintsCount: number;
  solutionRequestsCount: number;
  solutionsUnlockedCount: number;
  totalEvents: number;
}): { riskLevel: RiskLevel; riskReason: string } {
  const { selfTryCount, hintsCount, solutionRequestsCount, solutionsUnlockedCount, totalEvents } =
    params;
  if (totalEvents === 0) {
    return {
      riskLevel: 'low',
      riskReason: 'Chưa phát sinh tương tác trong khoảng ngày này',
    };
  }
  const prematureRequests = Math.max(0, solutionRequestsCount - solutionsUnlockedCount);
  const dependencyPressure = solutionRequestsCount * 2 + hintsCount;
  if (
    (solutionRequestsCount >= 2 && selfTryCount <= 1) ||
    prematureRequests >= 2 ||
    (dependencyPressure >= 6 && selfTryCount * 2 < dependencyPressure)
  ) {
    return {
      riskLevel: 'high',
      riskReason: 'Thường xin lời giải sớm hoặc dựa vào gợi ý nhiều hơn tự thử',
    };
  }
  if (hintsCount > selfTryCount || prematureRequests === 1 || solutionRequestsCount > selfTryCount) {
    return {
      riskLevel: 'watch',
      riskReason: 'Số lần xin gợi ý/lời giải đang cao hơn số lần tự thử',
    };
  }
  return {
    riskLevel: 'low',
    riskReason: 'Chủ động tự thử trước khi nhận hỗ trợ',
  };
}

function computeStudentMetricsInRange(
  db: DatabaseSchema,
  student: StoredUser,
  from: string | null,
  to: string | null,
  subjectFilter: Subject | 'all'
): StudentBehaviorMetrics {
  const studentConvs = db.conversations.filter(
    (c) =>
      c.studentId === student.id &&
      (subjectFilter === 'all' || c.subject === subjectFilter)
  );

  let conversationCount = 0;
  let selfTryCount = 0;
  let hintsCount = 0;
  let solutionRequestsCount = 0;
  let solutionsUnlockedCount = 0;
  let checksAttempted = 0;
  let checksCorrect = 0;
  let lastActiveAt: string | null = null;

  for (const conv of studentConvs) {
    const msgsInRange = conv.messages.filter((m) => isWithinDateRange(m.createdAt, from, to));
    if (msgsInRange.length === 0) continue;
    conversationCount += 1;
    let convUnlockedInRange = false;

    for (const m of msgsInRange) {
      if (!lastActiveAt || m.createdAt > lastActiveAt) {
        lastActiveAt = m.createdAt;
      }
      if (m.role === 'user') {
        if (m.isSelfTry) selfTryCount += 1;
        if (m.actionType === 'hint') hintsCount += 1;
        if (m.actionType === 'solution') solutionRequestsCount += 1;
        if (m.actionType === 'quick_check') {
          checksAttempted += 1;
          if (m.isCheckCorrect) checksCorrect += 1;
        }
      } else if (m.role === 'assistant' && m.actionType === 'solution') {
        convUnlockedInRange = true;
      }
    }
    if (convUnlockedInRange) solutionsUnlockedCount += 1;
  }

  // Include tutor sessions in accuracy and activity within date range
  const tutorSessions = db.tutorSessions.filter(
    (s) =>
      s.studentId === student.id &&
      (subjectFilter === 'all' || s.subject === subjectFilter) &&
      isWithinDateRange(s.updatedAt, from, to)
  );
  for (const s of tutorSessions) {
    if (!lastActiveAt || s.updatedAt > lastActiveAt) {
      lastActiveAt = s.updatedAt;
    }
    for (const step of s.steps) {
      if (step.studentAnswer) {
        selfTryCount += 1;
        checksAttempted += 1;
        if (step.isCorrect) checksCorrect += 1;
      }
    }
  }

  const totalGuidanceEvents = selfTryCount + hintsCount + solutionRequestsCount;
  const selfTryRate =
    totalGuidanceEvents > 0 ? Math.round((selfTryCount / totalGuidanceEvents) * 100) : null;
  const accuracyRate =
    checksAttempted > 0 ? Math.round((checksCorrect / checksAttempted) * 100) : null;

  const { riskLevel, riskReason } = computeRiskLevel({
    selfTryCount,
    hintsCount,
    solutionRequestsCount,
    solutionsUnlockedCount,
    totalEvents: totalGuidanceEvents,
  });

  const latestNote =
    db.supportNotes
      .filter((n) => n.studentId === student.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;

  return {
    studentId: student.id,
    name: student.name,
    username: student.username,
    className: student.className,
    points: student.points,
    chestnuts: student.chestnuts,
    conversationCount,
    selfTryCount,
    hintsCount,
    solutionRequestsCount,
    solutionsUnlockedCount,
    checksAttempted,
    checksCorrect,
    selfTryRate,
    accuracyRate,
    riskLevel,
    riskReason,
    lastActiveAt,
    latestNote,
  };
}

export function getTeacherOverview(filters: {
  from: string | null;
  to: string | null;
  subject: Subject | 'all';
  risk: RiskLevel | 'all';
}): TeacherOverviewResponse {
  const db = loadDbSync();
  const allStudents = db.users.filter((u) => u.role === 'student');

  const allMetrics = allStudents.map((stu) =>
    computeStudentMetricsInRange(db, stu, filters.from, filters.to, filters.subject)
  );

  const filteredStudents =
    filters.risk === 'all'
      ? allMetrics
      : allMetrics.filter((m) => m.riskLevel === filters.risk);

  const highRiskCount = filteredStudents.filter((s) => s.riskLevel === 'high').length;
  const watchRiskCount = filteredStudents.filter((s) => s.riskLevel === 'watch').length;
  const lowRiskCount = filteredStudents.filter((s) => s.riskLevel === 'low').length;

  const totalHints = filteredStudents.reduce((sum, s) => sum + s.hintsCount, 0);
  const totalSolutionRequests = filteredStudents.reduce(
    (sum, s) => sum + s.solutionRequestsCount,
    0
  );
  const totalSelfTries = filteredStudents.reduce((sum, s) => sum + s.selfTryCount, 0);
  const activeStudentsInRange = filteredStudents.filter(
    (s) => s.conversationCount > 0 || s.selfTryCount > 0 || s.hintsCount > 0
  ).length;

  const totalGuidance = totalSelfTries + totalHints + totalSolutionRequests;
  const averageSelfTryRate =
    totalGuidance > 0 ? Math.round((totalSelfTries / totalGuidance) * 100) : null;

  const totalChecksAttempted = filteredStudents.reduce((sum, s) => sum + s.checksAttempted, 0);
  const totalChecksCorrect = filteredStudents.reduce((sum, s) => sum + s.checksCorrect, 0);
  const averageAccuracyRate =
    totalChecksAttempted > 0
      ? Math.round((totalChecksCorrect / totalChecksAttempted) * 100)
      : null;

  // Build daily activity series from real filtered student conversations
  const allowedStudentIds = new Set(filteredStudents.map((s) => s.studentId));
  const dayBuckets = new Map<string, DailyActivityPoint>();

  for (const conv of db.conversations) {
    if (!allowedStudentIds.has(conv.studentId)) continue;
    if (filters.subject !== 'all' && conv.subject !== filters.subject) continue;
    for (const msg of conv.messages) {
      if (!isWithinDateRange(msg.createdAt, filters.from, filters.to)) continue;
      if (msg.role !== 'user') continue;
      const day = msg.createdAt.slice(0, 10);
      const bucket = dayBuckets.get(day) || {
        date: day,
        selfTries: 0,
        hints: 0,
        solutionRequests: 0,
      };
      if (msg.isSelfTry) bucket.selfTries += 1;
      if (msg.actionType === 'hint') bucket.hints += 1;
      if (msg.actionType === 'solution') bucket.solutionRequests += 1;
      dayBuckets.set(day, bucket);
    }
  }

  for (const s of db.tutorSessions) {
    if (!allowedStudentIds.has(s.studentId)) continue;
    if (filters.subject !== 'all' && s.subject !== filters.subject) continue;
    if (!isWithinDateRange(s.updatedAt, filters.from, filters.to)) continue;
    const day = s.updatedAt.slice(0, 10);
    const bucket = dayBuckets.get(day) || {
      date: day,
      selfTries: 0,
      hints: 0,
      solutionRequests: 0,
    };
    for (const step of s.steps) {
      if (step.studentAnswer) bucket.selfTries += 1;
    }
    dayBuckets.set(day, bucket);
  }

  const dailyActivity = Array.from(dayBuckets.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const riskOrder: Record<RiskLevel, number> = { high: 0, watch: 1, low: 2 };
  const sortedStudents = [...filteredStudents].sort(
    (a, b) =>
      riskOrder[a.riskLevel] - riskOrder[b.riskLevel] ||
      b.solutionRequestsCount - a.solutionRequestsCount ||
      a.name.localeCompare(b.name)
  );

  const priorityStudents = sortedStudents.filter(
    (s) => s.riskLevel === 'high' || s.riskLevel === 'watch'
  );

  return {
    filters,
    summary: {
      totalStudents: filteredStudents.length,
      activeStudentsInRange,
      highRiskCount,
      watchRiskCount,
      lowRiskCount,
      totalHints,
      totalSolutionRequests,
      totalSelfTries,
      averageSelfTryRate,
      averageAccuracyRate,
    },
    dailyActivity,
    priorityStudents,
    students: sortedStudents,
  };
}

export function getTeacherStudentDetail(
  studentId: string,
  filters: { from: string | null; to: string | null; subject: Subject | 'all' }
): TeacherStudentDetailResponse | null {
  const db = loadDbSync();
  const student = db.users.find((u) => u.id === studentId && u.role === 'student');
  if (!student) return null;

  const metrics = computeStudentMetricsInRange(
    db,
    student,
    filters.from,
    filters.to,
    filters.subject
  );

  const recentConversations = db.conversations
    .filter(
      (c) =>
        c.studentId === student.id &&
        (filters.subject === 'all' || c.subject === filters.subject)
    )
    .map((c) => {
      const msgs = c.messages.filter((m) => isWithinDateRange(m.createdAt, filters.from, filters.to));
      return {
        conv: c,
        msgs,
      };
    })
    .filter((item) => item.msgs.length > 0)
    .sort((a, b) => b.conv.updatedAt.localeCompare(a.conv.updatedAt))
    .slice(0, 15)
    .map(({ conv, msgs }) => ({
      id: conv.id,
      title: conv.title,
      subject: conv.subject,
      selfTryCount: msgs.filter((m) => m.role === 'user' && m.isSelfTry).length,
      hintsCount: msgs.filter((m) => m.role === 'user' && m.actionType === 'hint').length,
      solutionRequestedCount: msgs.filter((m) => m.role === 'user' && m.actionType === 'solution')
        .length,
      solutionsUnlocked: msgs.some((m) => m.role === 'assistant' && m.actionType === 'solution'),
      checksAttempted: msgs.filter((m) => m.role === 'user' && m.actionType === 'quick_check')
        .length,
      checksCorrect: msgs.filter(
        (m) => m.role === 'user' && m.actionType === 'quick_check' && m.isCheckCorrect
      ).length,
      updatedAt: conv.updatedAt,
      messageCount: msgs.length,
    }));

  const tutorSessionsCount = db.tutorSessions.filter(
    (s) =>
      s.studentId === student.id &&
      (filters.subject === 'all' || s.subject === filters.subject) &&
      isWithinDateRange(s.updatedAt, filters.from, filters.to)
  ).length;

  const notes = db.reviewNotes.filter((n) => n.studentId === student.id);
  const reviewNotesSummary = {
    todo: notes.filter((n) => n.status === 'todo').length,
    in_progress: notes.filter((n) => n.status === 'in_progress').length,
    done: notes.filter((n) => n.status === 'done').length,
  };

  const latestSurvey =
    db.surveys
      .filter(
        (s) =>
          s.studentId === student.id && isWithinDateRange(s.createdAt, filters.from, filters.to)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;

  const supportNotes = db.supportNotes
    .filter((n) => n.studentId === student.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    student: toPublicUser(student),
    metrics,
    recentConversations,
    tutorSessionsCount,
    reviewNotesSummary,
    latestSurvey,
    supportNotes,
  };
}

export async function addTeacherSupportNote(params: {
  studentId: string;
  teacherId: string;
  teacherName: string;
  focusArea: string;
  planText: string;
}): Promise<TeacherSupportNote> {
  if (!params.planText.trim()) {
    throw new Error('Vui lòng nhập nội dung ghi chú hỗ trợ.');
  }
  return mutateDb((db) => {
    const student = db.users.find((u) => u.id === params.studentId && u.role === 'student');
    if (!student) throw new Error('Không tìm thấy học sinh.');

    const note: TeacherSupportNote = {
      id: `sn_${crypto.randomUUID()}`,
      studentId: student.id,
      teacherId: params.teacherId,
      teacherName: params.teacherName,
      focusArea: params.focusArea.trim() || 'Tư duy tự lập',
      planText: params.planText.trim(),
      createdAt: new Date().toISOString(),
    };
    db.supportNotes.push(note);
    return note;
  });
}

function escapeCsvCell(value: string | number | null): string {
  const str = value === null || value === undefined ? 'Chưa có dữ liệu' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildTeacherCsv(overview: TeacherOverviewResponse): string {
  const riskLabel: Record<RiskLevel, string> = {
    low: 'Thấp',
    watch: 'Cần theo dõi',
    high: 'Cao',
  };
  const header = [
    'Họ và tên',
    'Tên đăng nhập',
    'Lớp',
    'Mức rủi ro phụ thuộc AI',
    'Số cuộc hội thoại',
    'Số lần tự thử',
    'Số lần xin gợi ý',
    'Số lần xin lời giải',
    'Lời giải đã mở',
    'Tỷ lệ tự thử (%)',
    'Tỷ lệ làm đúng (%)',
    'Điểm tư duy',
    'Hạt dẻ',
    'Ghi chú hỗ trợ gần nhất',
  ].map(escapeCsvCell);

  const rows = overview.students.map((s) =>
    [
      s.name,
      s.username,
      s.className,
      riskLabel[s.riskLevel],
      s.conversationCount,
      s.selfTryCount,
      s.hintsCount,
      s.solutionRequestsCount,
      s.solutionsUnlockedCount,
      s.selfTryRate !== null ? s.selfTryRate : 'Chưa có dữ liệu',
      s.accuracyRate !== null ? s.accuracyRate : 'Chưa có dữ liệu',
      s.points,
      s.chestnuts,
      s.latestNote ? s.latestNote.planText : 'Chưa có ghi chú',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return '\uFEFF' + [header.join(','), ...rows].join('\r\n');
}
