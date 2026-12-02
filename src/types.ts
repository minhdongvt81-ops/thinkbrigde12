export type UserRole = 'student' | 'teacher';

export type Subject =
  | 'Toán'
  | 'Vật lý'
  | 'Hóa học'
  | 'Ngữ văn'
  | 'Tiếng Anh'
  | 'Khác';

export const SUBJECTS: Subject[] = [
  'Toán',
  'Vật lý',
  'Hóa học',
  'Ngữ văn',
  'Tiếng Anh',
  'Khác',
];

export type RiskLevel = 'low' | 'watch' | 'high';

export type NoteStatus = 'todo' | 'in_progress' | 'done';

export interface PublicUser {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  className: string;
  points: number;
  chestnuts: number;
  weeklyGoal: number;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  imageDataUrl?: string;
  actionType?:
    | 'question'
    | 'attempt'
    | 'hint'
    | 'continue'
    | 'quick_check'
    | 'solution';
  isSelfTry?: boolean;
  isCheckCorrect?: boolean;
  createdAt: string;
}

export interface ChatConversation {
  id: string;
  studentId: string;
  title: string;
  subject: Subject;
  attemptsCount: number;
  selfTryCount: number;
  hintsCount: number;
  solutionRequestedCount: number;
  solutionsUnlocked: boolean;
  checksAttempted: number;
  checksCorrect: number;
  quickCheckPrompt?: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface TutorStepItem {
  stepNumber: number;
  prompt: string;
  studentAnswer?: string;
  feedback?: string;
  isCorrect?: boolean;
}

export interface TutorSession {
  id: string;
  studentId: string;
  title: string;
  subject: Subject;
  problemStatement: string;
  currentStepIndex: number;
  completed: boolean;
  steps: TutorStepItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ReviewNote {
  id: string;
  studentId: string;
  subject: Subject;
  title: string;
  content: string;
  status: NoteStatus;
  sourceConversationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PointTransaction {
  id: string;
  studentId: string;
  pointsDelta: number;
  chestnutsDelta: number;
  reason: string;
  category:
    | 'self_try'
    | 'quick_check'
    | 'tutor_step'
    | 'minigame'
    | 'survey'
    | 'redeem';
  createdAt: string;
}

export interface RewardItem {
  id: string;
  name: string;
  description: string;
  costChestnuts: number;
  imageUrl?: string;
  category: 'stationery' | 'badge' | 'perk';
  stockLabel: string;
}

export interface RedemptionRecord {
  id: string;
  studentId: string;
  rewardId: string;
  rewardName: string;
  costChestnuts: number;
  status: 'requested' | 'approved' | 'delivered';
  note?: string;
  createdAt: string;
}

export interface SurveyEntry {
  id: string;
  studentId: string;
  selfTryBeforeAi: 'always' | 'sometimes' | 'rarely';
  confidenceLevel: number;
  hardestSubject: Subject;
  reflection: string;
  createdAt: string;
}

export interface MiniGameAttempt {
  id: string;
  studentId: string;
  score: number;
  totalQuestions: number;
  pointsEarned: number;
  chestnutsEarned: number;
  createdAt: string;
}

export interface TeacherSupportNote {
  id: string;
  studentId: string;
  teacherId: string;
  teacherName: string;
  planText: string;
  focusArea: string;
  createdAt: string;
}

export interface StudentJournalDay {
  date: string;
  selfTryCount: number;
  hintCount: number;
  solutionUnlockCount: number;
  pointsEarned: number;
  chestnutsEarned: number;
  triedBeforeAsking: boolean;
}

export interface StudentBadge {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressText: string;
}

export interface StudentJournalData {
  weeklyGoal: number;
  weeklySelfTries: number;
  totalSelfTries: number;
  totalHints: number;
  totalSolutionsUnlocked: number;
  triedBeforeAskingRate: number | null;
  days: StudentJournalDay[];
  badges: StudentBadge[];
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  className: string;
  points: number;
  rankTitle: string;
  isCurrentUser: boolean;
}

export interface StudentBehaviorMetrics {
  studentId: string;
  name: string;
  username: string;
  className: string;
  points: number;
  chestnuts: number;
  conversationCount: number;
  selfTryCount: number;
  hintsCount: number;
  solutionRequestsCount: number;
  solutionsUnlockedCount: number;
  checksAttempted: number;
  checksCorrect: number;
  selfTryRate: number | null;
  accuracyRate: number | null;
  riskLevel: RiskLevel;
  riskReason: string;
  lastActiveAt: string | null;
  latestNote: TeacherSupportNote | null;
}

export interface DailyActivityPoint {
  date: string;
  selfTries: number;
  hints: number;
  solutionRequests: number;
}

export interface TeacherOverviewResponse {
  filters: {
    from: string | null;
    to: string | null;
    subject: Subject | 'all';
    risk: RiskLevel | 'all';
  };
  summary: {
    totalStudents: number;
    activeStudentsInRange: number;
    highRiskCount: number;
    watchRiskCount: number;
    lowRiskCount: number;
    totalHints: number;
    totalSolutionRequests: number;
    totalSelfTries: number;
    averageSelfTryRate: number | null;
    averageAccuracyRate: number | null;
  };
  dailyActivity: DailyActivityPoint[];
  priorityStudents: StudentBehaviorMetrics[];
  students: StudentBehaviorMetrics[];
}

export interface TeacherStudentDetailResponse {
  student: PublicUser;
  metrics: StudentBehaviorMetrics;
  recentConversations: Array<{
    id: string;
    title: string;
    subject: Subject;
    selfTryCount: number;
    hintsCount: number;
    solutionRequestedCount: number;
    solutionsUnlocked: boolean;
    checksAttempted: number;
    checksCorrect: number;
    updatedAt: string;
    messageCount: number;
  }>;
  tutorSessionsCount: number;
  reviewNotesSummary: {
    todo: number;
    in_progress: number;
    done: number;
  };
  latestSurvey: SurveyEntry | null;
  supportNotes: TeacherSupportNote[];
}

export interface RewardNotification {
  pointsEarned: number;
  chestnutsEarned: number;
  message: string;
}
