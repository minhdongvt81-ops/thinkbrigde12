import type {
  ChatConversation,
  LeaderboardEntry,
  MiniGameAttempt,
  NoteStatus,
  PointTransaction,
  PublicUser,
  RedemptionRecord,
  ReviewNote,
  RewardItem,
  RewardNotification,
  RiskLevel,
  StudentJournalData,
  Subject,
  SurveyEntry,
  TeacherOverviewResponse,
  TeacherStudentDetailResponse,
  TeacherSupportNote,
  TutorSession,
} from '../types';

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Bạn đang ngoại tuyến. Vui lòng kiểm tra kết nối mạng và thử lại.');
  }

  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  let res: Response;
  try {
    res = await fetch(path, { ...options, headers });
  } catch {
    throw new Error('Không thể kết nối máy chủ. Vui lòng kiểm tra mạng hoặc thử lại sau.');
  }

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  if (!res.ok) {
    const msg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Yêu cầu thất bại (${res.status}). Vui lòng thử lại.`;
    throw new Error(msg);
  }

  return data as T;
}

export const api = {
  getAuthStatus: () => request<{ adminSetupRequired: boolean }>('/api/auth/status'),

  setupAdmin: (payload: { password: string; name?: string }) =>
    request<{ token: string; user: PublicUser }>('/api/auth/admin-setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  registerStudent: (payload: {
    username: string;
    password: string;
    name: string;
    className: string;
  }) =>
    request<{ token: string; user: PublicUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: {
    username: string;
    password: string;
    expectedRole?: 'student' | 'teacher';
  }) =>
    request<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => request<{ user: PublicUser }>('/api/auth/me'),

  getConversations: () =>
    request<{ conversations: ChatConversation[] }>('/api/chat/conversations'),

  createConversation: (subject: Subject, title?: string) =>
    request<{ conversation: ChatConversation }>('/api/chat/conversations', {
      method: 'POST',
      body: JSON.stringify({ subject, title }),
    }),

  sendChatMessage: (payload: {
    conversationId?: string;
    subject: Subject;
    content?: string;
    imageDataUrl?: string;
    actionType: 'question' | 'attempt' | 'hint' | 'continue' | 'quick_check' | 'solution';
  }) =>
    request<{
      conversation: ChatConversation;
      user: PublicUser;
      solutionGated: boolean;
      rewardNotification: RewardNotification | null;
    }>('/api/chat/message', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getTutorSessions: () => request<{ sessions: TutorSession[] }>('/api/tutor/sessions'),

  createTutorSession: (payload: {
    subject: Subject;
    title?: string;
    problemStatement: string;
  }) =>
    request<{ session: TutorSession }>('/api/tutor/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitTutorStep: (sessionId: string, answer: string) =>
    request<{
      session: TutorSession;
      user: PublicUser;
      rewardNotification: RewardNotification;
    }>(`/api/tutor/sessions/${encodeURIComponent(sessionId)}/step`, {
      method: 'POST',
      body: JSON.stringify({ answer }),
    }),

  getNotes: () => request<{ notes: ReviewNote[] }>('/api/notes'),

  createNote: (payload: {
    subject: Subject;
    title: string;
    content: string;
    sourceConversationId?: string;
  }) =>
    request<{ note: ReviewNote }>('/api/notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateNoteStatus: (noteId: string, status: NoteStatus) =>
    request<{ note: ReviewNote }>(`/api/notes/${encodeURIComponent(noteId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  deleteNote: (noteId: string) =>
    request<{ ok: boolean }>(`/api/notes/${encodeURIComponent(noteId)}`, {
      method: 'DELETE',
    }),

  getJournal: () => request<{ journal: StudentJournalData }>('/api/journal'),

  updateWeeklyGoal: (weeklyGoal: number) =>
    request<{ user: PublicUser; journal: StudentJournalData }>('/api/journal/goal', {
      method: 'PATCH',
      body: JSON.stringify({ weeklyGoal }),
    }),

  getLeaderboard: () => request<{ entries: LeaderboardEntry[] }>('/api/leaderboard'),

  getRewards: () =>
    request<{
      catalog: RewardItem[];
      chestnuts: number;
      redemptions: RedemptionRecord[];
      transactions: PointTransaction[];
    }>('/api/rewards'),

  redeemReward: (rewardId: string, note?: string) =>
    request<{ user: PublicUser; redemption: RedemptionRecord }>('/api/rewards/redeem', {
      method: 'POST',
      body: JSON.stringify({ rewardId, note }),
    }),

  getActivities: () =>
    request<{ surveys: SurveyEntry[]; minigameAttempts: MiniGameAttempt[] }>('/api/activities'),

  submitSurvey: (payload: {
    selfTryBeforeAi: 'always' | 'sometimes' | 'rarely';
    confidenceLevel: number;
    hardestSubject: Subject;
    reflection: string;
  }) =>
    request<{
      survey: SurveyEntry;
      user: PublicUser;
      rewardNotification: RewardNotification;
    }>('/api/survey', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitMiniGame: (score: number, totalQuestions: number) =>
    request<{
      attempt: MiniGameAttempt;
      user: PublicUser;
      rewardNotification: RewardNotification;
    }>('/api/minigame', {
      method: 'POST',
      body: JSON.stringify({ score, totalQuestions }),
    }),

  getTeacherOverview: (filters: {
    from?: string;
    to?: string;
    subject?: Subject | 'all';
    risk?: RiskLevel | 'all';
  }) => {
    const q = new URLSearchParams();
    if (filters.from) q.set('from', filters.from);
    if (filters.to) q.set('to', filters.to);
    if (filters.subject && filters.subject !== 'all') q.set('subject', filters.subject);
    if (filters.risk && filters.risk !== 'all') q.set('risk', filters.risk);
    const qs = q.toString();
    return request<TeacherOverviewResponse>(`/api/teacher/overview${qs ? `?${qs}` : ''}`);
  },

  getTeacherStudentDetail: (
    studentId: string,
    filters: { from?: string; to?: string; subject?: Subject | 'all' }
  ) => {
    const q = new URLSearchParams();
    if (filters.from) q.set('from', filters.from);
    if (filters.to) q.set('to', filters.to);
    if (filters.subject && filters.subject !== 'all') q.set('subject', filters.subject);
    const qs = q.toString();
    return request<TeacherStudentDetailResponse>(
      `/api/teacher/students/${encodeURIComponent(studentId)}${qs ? `?${qs}` : ''}`
    );
  },

  addTeacherSupportNote: (
    studentId: string,
    payload: { focusArea: string; planText: string }
  ) =>
    request<{ note: TeacherSupportNote }>(
      `/api/teacher/students/${encodeURIComponent(studentId)}/notes`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  downloadTeacherCsv: async (filters: {
    from?: string;
    to?: string;
    subject?: Subject | 'all';
    risk?: RiskLevel | 'all';
  }) => {
    if (!authToken) throw new Error('Chưa đăng nhập.');
    const q = new URLSearchParams();
    if (filters.from) q.set('from', filters.from);
    if (filters.to) q.set('to', filters.to);
    if (filters.subject && filters.subject !== 'all') q.set('subject', filters.subject);
    if (filters.risk && filters.risk !== 'all') q.set('risk', filters.risk);
    const qs = q.toString();
    const res = await fetch(`/api/teacher/export${qs ? `?${qs}` : ''}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (!res.ok) {
      throw new Error('Không thể xuất file báo cáo.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `thinkbridge-bao-cao-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
