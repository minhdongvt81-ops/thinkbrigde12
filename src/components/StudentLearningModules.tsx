import React, { useEffect, useState } from 'react';
import {
  Award,
  BookMarked,
  CheckCircle2,
  ClipboardList,
  Compass,
  Gamepad2,
  Gift,
  Plus,
  Send,
  Trash2,
  Trophy,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  LeaderboardEntry,
  MiniGameAttempt,
  NoteStatus,
  PointTransaction,
  PublicUser,
  RedemptionRecord,
  ReviewNote,
  RewardItem,
  RewardNotification,
  StudentJournalData,
  Subject,
  SurveyEntry,
  TutorSession,
} from '../types';
import { SUBJECTS } from '../types';

// ---------------------------------------------------------------------------
// 1. AI Tutor View (Step-by-step practice + saved sessions)
// ---------------------------------------------------------------------------
export function TutorView({
  onUserUpdate,
  onReward,
}: {
  onUserUpdate: (u: PublicUser) => void;
  onReward: (r: RewardNotification) => void;
}) {
  const [sessions, setSessions] = useState<TutorSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [subject, setSubject] = useState<Subject>('Toán');
  const [problemStatement, setProblemStatement] = useState('');
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeSession = sessions.find((s) => s.id === activeId) || null;

  useEffect(() => {
    api
      .getTutorSessions()
      .then((res) => {
        setSessions(res.sessions);
        if (res.sessions.length > 0) setActiveId(res.sessions[0].id);
      })
      .catch((err) =>
        setErrorMsg(err instanceof Error ? err.message : 'Không tải được phiên AI Tutor.')
      )
      .finally(() => setLoading(false));
  }, []);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!problemStatement.trim()) {
      setErrorMsg('Hãy nhập đề bài bạn muốn luyện từng bước.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.createTutorSession({ subject, problemStatement });
      setSessions((prev) => [res.session, ...prev]);
      setActiveId(res.session.id);
      setProblemStatement('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tạo được phiên luyện tập.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession || !answer.trim()) {
      setErrorMsg('Hãy nhập câu trả lời cho bước hiện tại.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.submitTutorStep(activeSession.id, answer);
      setSessions((prev) =>
        prev.map((s) => (s.id === res.session.id ? res.session : s))
      );
      onUserUpdate(res.user);
      onReward(res.rewardNotification);
      setAnswer('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi khi kiểm tra bước làm.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            AI Tutor từng bước
          </h1>
          <p className="text-sm text-slate-600">
            Luyện giải một bài tập theo từng chặng nhỏ và quay lại phiên đã lưu bất cứ lúc nào.
          </p>
        </div>
        {activeSession && (
          <button
            type="button"
            onClick={() => setActiveId(null)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 self-start cursor-pointer"
          >
            + Bài luyện mới
          </button>
        )}
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Saved Sessions List */}
        <div className="lg:col-span-4 space-y-3">
          <h2 className="text-sm font-semibold text-slate-700">Phiên đã lưu ({sessions.length})</h2>
          {loading ? (
            <p className="text-sm text-slate-500">Đang tải...</p>
          ) : sessions.length === 0 ? (
            <div className="p-4 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
              Chưa có dữ liệu phiên luyện tập nào.
            </div>
          ) : (
            <div className="space-y-2">
              {sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveId(s.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors min-h-[56px] cursor-pointer ${
                    s.id === activeId
                      ? 'bg-emerald-50 border-emerald-300'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900 truncate">{s.title}</p>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {s.subject} · Bước {s.steps.length} ·{' '}
                    {s.completed ? 'Đã hoàn thành' : 'Đang luyện'}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Active Tutor Stage or New Session Form */}
        <div className="lg:col-span-8">
          {!activeSession ? (
            <form
              onSubmit={handleCreateSession}
              className="p-5 sm:p-6 rounded-2xl border border-slate-200 bg-white space-y-4"
            >
              <h2 className="font-display text-lg font-bold text-slate-900">
                Bắt đầu phiên AI Tutor mới
              </h2>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Môn học</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value as Subject)}
                  className="w-full sm:w-56 min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Đề bài muốn luyện từng bước
                </label>
                <textarea
                  rows={4}
                  value={problemStatement}
                  onChange={(e) => setProblemStatement(e.target.value)}
                  placeholder="Ví dụ: Một ô tô đi quãng đường AB dài 120 km với vận tốc 40 km/h..."
                  className="w-full p-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D6E4F]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[46px] px-6 rounded-xl bg-[#0D6E4F] text-white font-semibold text-sm hover:bg-[#09553C] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Đang chuẩn bị bước 1...' : 'Bắt đầu luyện từng bước'}
              </button>
            </form>
          ) : (
            <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 bg-white space-y-5">
              <div className="pb-4 border-b border-slate-200">
                <p className="text-xs font-medium text-[#0D6E4F] mb-1">
                  {activeSession.subject} · {activeSession.completed ? 'Đã hoàn thành' : 'Đang học'}
                </p>
                <h2 className="font-display text-lg font-bold text-slate-900 break-words">
                  {activeSession.problemStatement}
                </h2>
              </div>

              <div className="space-y-4">
                {activeSession.steps.map((step) => (
                  <div
                    key={step.stepNumber}
                    className="p-4 rounded-xl bg-[#F7F8F7] border border-slate-200 space-y-2.5"
                  >
                    <p className="text-xs font-semibold text-slate-500">
                      Bước {step.stepNumber}
                    </p>
                    <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap break-words">
                      {step.prompt}
                    </p>
                    {step.studentAnswer && (
                      <div className="pt-2 border-t border-slate-200 text-sm space-y-1.5">
                        <p className="font-medium text-[#0D6E4F] break-words">
                          Bài làm của bạn: {step.studentAnswer}
                        </p>
                        {step.feedback && (
                          <p className="text-slate-700 break-words">
                            Nhận xét: {step.feedback}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {!activeSession.completed && (
                <form onSubmit={handleSubmitStep} className="space-y-3 pt-2">
                  <label className="block text-sm font-medium text-slate-800">
                    Câu trả lời của bạn cho bước hiện tại
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                      placeholder="Nhập hướng làm hoặc kết quả bước này..."
                      className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D6E4F]"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[44px] px-5 rounded-xl bg-[#0D6E4F] text-white font-semibold text-sm hover:bg-[#09553C] disabled:opacity-50 inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      {submitting ? 'Đang chấm...' : 'Kiểm tra bước'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Sổ tay ôn tập (Review Notebook)
// ---------------------------------------------------------------------------
export function ReviewNotebookView() {
  const [notes, setNotes] = useState<ReviewNote[]>([]);
  const [filterStatus, setFilterStatus] = useState<NoteStatus | 'all'>('all');
  const [subject, setSubject] = useState<Subject>('Toán');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    api
      .getNotes()
      .then((res) => setNotes(res.notes))
      .catch((err) =>
        setErrorMsg(err instanceof Error ? err.message : 'Không tải được sổ tay.')
      )
      .finally(() => setLoading(false));
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setErrorMsg('Vui lòng nhập tiêu đề và nội dung cần ôn.');
      return;
    }
    setErrorMsg(null);
    try {
      const res = await api.createNote({ subject, title, content });
      setNotes((prev) => [res.note, ...prev]);
      setTitle('');
      setContent('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không lưu được ghi chú.');
    }
  };

  const handleStatusChange = async (noteId: string, status: NoteStatus) => {
    try {
      const res = await api.updateNoteStatus(noteId, status);
      setNotes((prev) => prev.map((n) => (n.id === noteId ? res.note : n)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không cập nhật được trạng thái.');
    }
  };

  const handleDelete = async (noteId: string) => {
    try {
      await api.deleteNote(noteId);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không xóa được ghi chú.');
    }
  };

  const visibleNotes =
    filterStatus === 'all' ? notes : notes.filter((n) => n.status === filterStatus);

  const statusText: Record<NoteStatus, string> = {
    todo: 'Chưa làm',
    in_progress: 'Đang làm',
    done: 'Đã xong',
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
          Sổ tay ôn tập
        </h1>
        <p className="text-sm text-slate-600">
          Lưu lại những phần kiến thức còn vướng để luyện lại theo trạng thái rõ ràng.
        </p>
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white space-y-3"
      >
        <h2 className="font-display text-base font-semibold text-slate-900">
          Thêm mục cần ôn tập
        </h2>
        <div className="grid sm:grid-cols-3 gap-3">
          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value as Subject)}
            className="min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
          >
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tiêu đề ngắn (VD: Đổi dấu khi chuyển vế)"
            className="sm:col-span-2 min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <textarea
          rows={2}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Ghi chú chỗ hay nhầm hoặc bài tập cần xem lại..."
          className="w-full p-3 rounded-xl border border-slate-300 text-sm"
        />
        <button
          type="submit"
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0D6E4F] text-white text-sm font-semibold hover:bg-[#09553C] inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Lưu vào sổ tay
        </button>
      </form>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-fit overflow-x-auto">
        {(['all', 'todo', 'in_progress', 'done'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilterStatus(st)}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer ${
              filterStatus === st
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {st === 'all' ? 'Tất cả' : statusText[st]}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Đang tải sổ tay...</p>
      ) : visibleNotes.length === 0 ? (
        <div className="p-6 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500 flex items-center gap-3">
          <BookMarked className="w-5 h-5 text-slate-400 shrink-0" />
          <span>Chưa có dữ liệu ghi chú nào trong mục này.</span>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {visibleNotes.map((note) => (
            <div
              key={note.id}
              className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs text-slate-500">
                  {note.subject} · {new Date(note.updatedAt).toLocaleDateString('vi-VN')}
                </p>
                <h3 className="font-display text-base font-semibold text-slate-900 break-words">
                  {note.title}
                </h3>
                <p className="text-sm text-slate-600 whitespace-pre-wrap break-words">
                  {note.content}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  {(['todo', 'in_progress', 'done'] as NoteStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleStatusChange(note.id, st)}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium cursor-pointer ${
                        note.status === st
                          ? st === 'done'
                            ? 'bg-[#0D6E4F] text-white'
                            : st === 'in_progress'
                              ? 'bg-amber-600 text-white'
                              : 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {statusText[st]}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(note.id)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  aria-label="Xóa ghi chú"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Nhật ký tư duy (Thinking Journal)
// ---------------------------------------------------------------------------
export function ThinkingJournalView({ onUserUpdate }: { onUserUpdate: (u: PublicUser) => void }) {
  const [journal, setJournal] = useState<StudentJournalData | null>(null);
  const [goalInput, setGoalInput] = useState(5);
  const [savingGoal, setSavingGoal] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getJournal()
      .then((res) => {
        setJournal(res.journal);
        setGoalInput(res.journal.weeklyGoal);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGoal(true);
    try {
      const res = await api.updateWeeklyGoal(goalInput);
      setJournal(res.journal);
      onUserUpdate(res.user);
    } finally {
      setSavingGoal(false);
    }
  };

  if (loading || !journal) {
    return (
      <div className="max-w-5xl mx-auto p-6 text-sm text-slate-500">
        Đang tổng hợp nhật ký tư duy...
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
          Nhật ký tư duy trong tuần
        </h1>
        <p className="text-sm text-slate-600">
          Thống kê trực tiếp từ hành vi tự thử của bạn trên AI Chat trong 7 ngày gần nhất.
        </p>
      </div>

      {/* Real Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl border border-slate-200 bg-white">
          <p className="text-xs text-slate-500">Tự thử tuần này</p>
          <p className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {journal.weeklySelfTries}/{journal.weeklyGoal}
          </p>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 bg-white">
          <p className="text-xs text-slate-500">Tỷ lệ thử trước khi hỏi</p>
          <p className="font-display text-2xl font-bold text-[#0D6E4F] mt-1 tabular-nums">
            {journal.triedBeforeAskingRate !== null
              ? `${journal.triedBeforeAskingRate}%`
              : 'Chưa có dữ liệu'}
          </p>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 bg-white">
          <p className="text-xs text-slate-500">Tổng số gợi ý đã xin</p>
          <p className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {journal.totalHints}
          </p>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 bg-white">
          <p className="text-xs text-slate-500">Lời giải đã mở</p>
          <p className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {journal.totalSolutionsUnlocked}
          </p>
        </div>
      </div>

      {/* 7-Day Breakdown & Weekly Goal */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            7 ngày gần đây
          </h2>
          <div className="divide-y divide-slate-100">
            {journal.days.map((day) => (
              <div
                key={day.date}
                className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span className="font-mono text-xs sm:text-sm text-slate-700 tabular-nums">
                  {day.date}
                </span>
                <div className="flex items-center gap-3 text-xs sm:text-sm tabular-nums">
                  <span className={day.triedBeforeAsking ? 'text-[#0D6E4F] font-semibold' : 'text-slate-500'}>
                    {day.triedBeforeAsking ? 'Có tự thử trước' : 'Chưa phát sinh tự thử'}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-slate-600">Tự thử: {day.selfTryCount}</span>
                  <span className="text-slate-600">Gợi ý: {day.hintCount}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <form
            onSubmit={handleSaveGoal}
            className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3"
          >
            <h2 className="font-display text-base font-semibold text-slate-900">
              Mục tiêu nhỏ tuần này
            </h2>
            <p className="text-xs text-slate-600">
              Số lần bạn tự thử suy nghĩ trước khi xem đáp án trong 7 ngày.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={50}
                value={goalInput}
                onChange={(e) => setGoalInput(Number(e.target.value))}
                className="w-24 min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
              />
              <button
                type="submit"
                disabled={savingGoal}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
              >
                {savingGoal ? 'Đang lưu...' : 'Lưu mục tiêu'}
              </button>
            </div>
          </form>

          <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Huy hiệu rèn luyện
            </h2>
            <div className="space-y-2.5">
              {journal.badges.map((b) => (
                <div
                  key={b.id}
                  className={`p-3 rounded-xl border ${
                    b.unlocked
                      ? 'bg-emerald-50 border-emerald-200'
                      : 'bg-slate-50 border-slate-200 opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                      <Award
                        className={`w-4 h-4 ${
                          b.unlocked ? 'text-[#0D6E4F]' : 'text-slate-400'
                        }`}
                      />
                      {b.title}
                    </span>
                    <span className="text-xs font-mono text-slate-600 tabular-nums">
                      {b.progressText}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{b.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Bảng xếp hạng (Leaderboard)
// ---------------------------------------------------------------------------
export function LeaderboardView() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getLeaderboard()
      .then((res) => setEntries(res.entries))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-5">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
          Bảng xếp hạng tư duy
        </h1>
        <p className="text-sm text-slate-600">
          Ghi nhận điểm tích lũy lành mạnh từ nỗ lực tự thử và hoàn thành bài luyện.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Đang tải bảng xếp hạng...</p>
      ) : entries.length === 0 ? (
        <div className="p-6 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
          Chưa có dữ liệu xếp hạng.
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
          {entries.map((entry, idx) => (
            <div
              key={entry.id}
              className={`px-4 py-3.5 flex items-center justify-between gap-3 ${
                entry.isCurrentUser ? 'bg-emerald-50/70' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span className="w-7 text-center font-mono text-sm font-bold text-slate-700 shrink-0 tabular-nums">
                  #{idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {entry.name} {entry.isCurrentUser ? '(Bạn)' : ''}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {entry.className} · {entry.rankTitle}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono text-sm font-bold text-[#0D6E4F] tabular-nums">
                  {entry.points} điểm
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Cửa hàng đổi quà bằng hạt dẻ (Chestnut Store)
// ---------------------------------------------------------------------------
export function RewardStoreView({
  onUserUpdate,
}: {
  onUserUpdate: (u: PublicUser) => void;
}) {
  const [catalog, setCatalog] = useState<RewardItem[]>([]);
  const [chestnuts, setChestnuts] = useState(0);
  const [redemptions, setRedemptions] = useState<RedemptionRecord[]>([]);
  const [transactions, setTransactions] = useState<PointTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = () => {
    api
      .getRewards()
      .then((res) => {
        setCatalog(res.catalog);
        setChestnuts(res.chestnuts);
        setRedemptions(res.redemptions);
        setTransactions(res.transactions);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRedeem = async (item: RewardItem) => {
    setFeedback(null);
    if (chestnuts < item.costChestnuts) {
      const missing = item.costChestnuts - chestnuts;
      setFeedback({
        type: 'err',
        text: `Bạn hiện có ${chestnuts} hạt dẻ, cần thêm ${missing} hạt dẻ nữa để đổi "${item.name}".`,
      });
      return;
    }
    setRedeemingId(item.id);
    try {
      const res = await api.redeemReward(item.id);
      onUserUpdate(res.user);
      setChestnuts(res.user.chestnuts);
      setRedemptions((prev) => [res.redemption, ...prev]);
      setFeedback({
        type: 'ok',
        text: `Đã gửi yêu cầu đổi "${item.name}" thành công! Số dư còn lại: ${res.user.chestnuts} hạt dẻ.`,
      });
      loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Đổi quà không thành công.',
      });
    } finally {
      setRedeemingId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-5 rounded-2xl border border-slate-200 bg-white">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Cửa hàng hạt dẻ
          </h1>
          <p className="text-sm text-slate-600">
            Dùng hạt dẻ tích được từ việc tự thử suy nghĩ để đổi phần quà học tập.
          </p>
        </div>
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 shrink-0">
          <p className="text-xs text-amber-800">Số dư hiện có</p>
          <p className="font-display text-2xl font-bold text-amber-900 tabular-nums">
            {chestnuts} hạt dẻ
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`p-3.5 rounded-xl border text-sm ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-[#0D6E4F]'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Đang tải cửa hàng...</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {catalog.map((item) => {
            const enough = chestnuts >= item.costChestnuts;
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[4/3] bg-slate-100 border-b border-slate-200 flex items-center justify-center overflow-hidden">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Gift className="w-10 h-10 text-amber-700" />
                    )}
                  </div>
                  <div className="p-4 space-y-1.5">
                    <p className="text-xs text-slate-500">{item.stockLabel}</p>
                    <h2 className="font-display text-base font-bold text-slate-900 leading-snug">
                      {item.name}
                    </h2>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
                  </div>
                </div>
                <div className="p-4 pt-0 space-y-2.5">
                  <p className="font-mono text-sm font-bold text-amber-800 tabular-nums">
                    Giá: {item.costChestnuts} hạt dẻ
                  </p>
                  <button
                    type="button"
                    disabled={redeemingId === item.id}
                    onClick={() => handleRedeem(item)}
                    className={`w-full min-h-[44px] rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                      enough
                        ? 'bg-[#0D6E4F] text-white hover:bg-[#09553C]'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {redeemingId === item.id
                      ? 'Đang đổi...'
                      : enough
                        ? 'Đổi quà ngay'
                        : `Thiếu ${item.costChestnuts - chestnuts} hạt dẻ`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900">
            Lịch sử đổi quà ({redemptions.length})
          </h2>
          {redemptions.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa có giao dịch đổi quà nào.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {redemptions.map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">{r.rewardName}</p>
                    <p className="text-xs text-slate-500">
                      {new Date(r.createdAt).toLocaleDateString('vi-VN')} · Đã gửi yêu cầu
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-amber-800 shrink-0 tabular-nums">
                    -{r.costChestnuts} hạt dẻ
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900">
            Biến động điểm & hạt dẻ gần đây
          </h2>
          {transactions.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa có giao dịch nào.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {transactions.map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="text-slate-800 truncate">{t.reason}</p>
                    <p className="text-xs text-slate-500">
                      {new Date(t.createdAt).toLocaleDateString('vi-VN')}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-700 shrink-0 tabular-nums">
                    {t.pointsDelta > 0 ? `+${t.pointsDelta}đ ` : ''}
                    {t.chestnutsDelta >= 0 ? `+${t.chestnutsDelta}` : t.chestnutsDelta} hạt dẻ
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Khảo sát & Mini-game Tư duy (ActivitiesView)
// ---------------------------------------------------------------------------
const QUIZ_QUESTIONS = [
  {
    q: 'Khi gặp một bài toán khó, cách làm nào giúp não nhớ lâu nhất?',
    options: [
      'Xin ngay lời giải đầy đủ để chép cho nhanh',
      'Đọc kỹ đề, thử viết dữ kiện và hướng giải bước đầu trước khi xin gợi ý',
      'Bỏ qua bài tập',
    ],
    correctIndex: 1,
  },
  {
    q: 'Ước lượng nhanh: 198 × 5 gần với giá trị nào nhất?',
    options: ['100', '1000', '10000'],
    correctIndex: 1,
  },
  {
    q: 'Khi AI đưa ra một gợi ý, bước tiếp theo tốt nhất là gì?',
    options: [
      'Thử áp dụng gợi ý đó vào nháp rồi phản hồi kết quả của mình',
      'Bấm tiếp tục liên tục mà không đọc',
      'Tắt ứng dụng',
    ],
    correctIndex: 0,
  },
  {
    q: 'Nếu giải phương trình 3x - 6 = 9, bước biến đổi đầu tiên hợp lý là:',
    options: ['3x = 9 + 6', '3x = 9 - 6', 'x = 9 / 3'],
    correctIndex: 0,
  },
  {
    q: 'Sổ tay ôn tập dùng hiệu quả nhất khi:',
    options: [
      'Chỉ lưu cho có chứ không mở lại',
      'Lưu lại chỗ từng vướng và cập nhật trạng thái khi đã làm lại thành thạo',
      'Lưu tất cả mọi thứ giống nhau',
    ],
    correctIndex: 1,
  },
];

export function ActivitiesView({
  onUserUpdate,
  onReward,
}: {
  onUserUpdate: (u: PublicUser) => void;
  onReward: (r: RewardNotification) => void;
}) {
  const [subTab, setSubTab] = useState<'minigame' | 'survey'>('minigame');
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [gameResult, setGameResult] = useState<MiniGameAttempt | null>(null);
  const [pastGames, setPastGames] = useState<MiniGameAttempt[]>([]);
  const [pastSurveys, setPastSurveys] = useState<SurveyEntry[]>([]);

  const [selfTryBeforeAi, setSelfTryBeforeAi] = useState<'always' | 'sometimes' | 'rarely'>('sometimes');
  const [confidenceLevel, setConfidenceLevel] = useState(3);
  const [hardestSubject, setHardestSubject] = useState<Subject>('Toán');
  const [reflection, setReflection] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [surveyDoneMsg, setSurveyDoneMsg] = useState<string | null>(null);

  useEffect(() => {
    api.getActivities().then((res) => {
      setPastGames(res.minigameAttempts);
      setPastSurveys(res.surveys);
    });
  }, []);

  const handleSubmitGame = async () => {
    if (Object.keys(answers).length < QUIZ_QUESTIONS.length) {
      setErrorMsg('Hãy chọn đủ đáp án cho cả 5 câu trước khi nộp nhé.');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    let score = 0;
    QUIZ_QUESTIONS.forEach((item, idx) => {
      if (answers[idx] === item.correctIndex) score += 1;
    });
    try {
      const res = await api.submitMiniGame(score, QUIZ_QUESTIONS.length);
      setGameResult(res.attempt);
      setPastGames((prev) => [res.attempt, ...prev]);
      onUserUpdate(res.user);
      onReward(res.rewardNotification);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không lưu được kết quả.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reflection.trim()) {
      setErrorMsg('Hãy viết một câu ngắn về điều bạn muốn rèn luyện thêm.');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await api.submitSurvey({
        selfTryBeforeAi,
        confidenceLevel,
        hardestSubject,
        reflection,
      });
      setPastSurveys((prev) => [res.survey, ...prev]);
      onUserUpdate(res.user);
      onReward(res.rewardNotification);
      setReflection('');
      setSurveyDoneMsg('Đã gửi khảo sát thành công! Giáo viên có thể xem phản hồi để hỗ trợ bạn.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gửi khảo sát thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Mini-game & Khảo sát tư duy
          </h1>
          <p className="text-sm text-slate-600">
            Hoàn thành thử thách nhanh trên điện thoại để tích thêm điểm và hạt dẻ.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => {
              setSubTab('minigame');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'minigame' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
            Mini-game
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('survey');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'survey' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            Khảo sát
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {subTab === 'minigame' ? (
        <div className="space-y-4">
          {gameResult ? (
            <div className="p-6 rounded-2xl border border-emerald-200 bg-emerald-50 space-y-3">
              <div className="flex items-center gap-2 text-[#0D6E4F] font-display text-lg font-bold">
                <Trophy className="w-5 h-5" />
                Kết quả: {gameResult.score}/{gameResult.totalQuestions} câu đúng
              </div>
              <p className="text-sm text-slate-700">
                Bạn nhận được +{gameResult.pointsEarned} điểm và +{gameResult.chestnutsEarned} hạt dẻ.
              </p>
              <button
                type="button"
                onClick={() => {
                  setGameResult(null);
                  setAnswers({});
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#0D6E4F] text-white text-sm font-semibold cursor-pointer"
              >
                Chơi lượt mới
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {QUIZ_QUESTIONS.map((item, qIdx) => (
                <div key={qIdx} className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
                  <p className="text-sm sm:text-base font-semibold text-slate-900">
                    Câu {qIdx + 1}. {item.q}
                  </p>
                  <div className="space-y-2">
                    {item.options.map((opt, optIdx) => {
                      const selected = answers[qIdx] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                          className={`w-full text-left min-h-[44px] px-4 py-2.5 rounded-xl border text-sm transition-colors cursor-pointer ${
                            selected
                              ? 'border-[#0D6E4F] bg-emerald-50 text-[#0D6E4F] font-semibold'
                              : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitGame}
                className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl bg-[#0D6E4F] text-white font-semibold text-sm hover:bg-[#09553C] cursor-pointer"
              >
                {submitting ? 'Đang chấm điểm...' : 'Nộp bài Mini-game'}
              </button>
            </div>
          )}

          {pastGames.length > 0 && (
            <div className="p-4 rounded-2xl border border-slate-200 bg-white">
              <p className="text-sm font-semibold text-slate-800 mb-2">
                Lịch sử thử thách ({pastGames.length} lần)
              </p>
              <div className="space-y-1.5 text-xs sm:text-sm text-slate-600 tabular-nums">
                {pastGames.slice(0, 5).map((g) => (
                  <div key={g.id} className="flex justify-between">
                    <span>{new Date(g.createdAt).toLocaleDateString('vi-VN')}</span>
                    <span>
                      {g.score}/{g.totalQuestions} đúng (+{g.chestnutsEarned} hạt dẻ)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleSubmitSurvey}
          className="p-5 sm:p-6 rounded-2xl border border-slate-200 bg-white space-y-4"
        >
          {surveyDoneMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-[#0D6E4F] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{surveyDoneMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-2">
              1. Tuần qua bạn có tự suy nghĩ trước khi hỏi AI không?
            </label>
            <div className="grid sm:grid-cols-3 gap-2">
              {[
                { val: 'always', label: 'Luôn tự thử trước' },
                { val: 'sometimes', label: 'Thỉnh thoảng' },
                { val: 'rarely', label: 'Hay hỏi ngay' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() =>
                    setSelfTryBeforeAi(opt.val as 'always' | 'sometimes' | 'rarely')
                  }
                  className={`min-h-[44px] px-3 rounded-xl border text-sm cursor-pointer ${
                    selfTryBeforeAi === opt.val
                      ? 'border-[#0D6E4F] bg-emerald-50 text-[#0D6E4F] font-semibold'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-2">
                2. Mức tự tin tự giải bài (1–5)
              </label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setConfidenceLevel(lv)}
                    className={`min-w-[44px] min-h-[44px] rounded-xl border text-sm font-mono font-semibold cursor-pointer ${
                      confidenceLevel === lv
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {lv}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-2">
                3. Môn bạn thấy khó nhất hiện tại
              </label>
              <select
                value={hardestSubject}
                onChange={(e) => setHardestSubject(e.target.value as Subject)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-2">
              4. Điều bạn muốn cải thiện trong tuần tới
            </label>
            <textarea
              rows={3}
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              placeholder="Ví dụ: Em muốn tự giải phần tìm x trước khi bấm gợi ý..."
              className="w-full p-3.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[46px] px-6 rounded-xl bg-[#0D6E4F] text-white font-semibold text-sm hover:bg-[#09553C] cursor-pointer"
          >
            {submitting ? 'Đang gửi...' : 'Gửi khảo sát'}
          </button>

          {pastSurveys.length > 0 && (
            <p className="text-xs text-slate-500">
              Bạn đã gửi {pastSurveys.length} khảo sát phản chiếu.
            </p>
          )}
        </form>
      )}
    </div>
  );
}

// Keep Compass icon used if needed in future exports
export const StudentModuleIcons = { Compass };
