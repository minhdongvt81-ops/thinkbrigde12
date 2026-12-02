import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  LogOut,
  NotebookPen,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  PublicUser,
  RiskLevel,
  Subject,
  TeacherOverviewResponse,
  TeacherStudentDetailResponse,
} from '../types';
import { SUBJECTS } from '../types';

interface TeacherDashboardProps {
  user: PublicUser;
  onLogout: () => void;
}

function getIsoOffsetDays(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export function TeacherDashboard({ user, onLogout }: TeacherDashboardProps) {
  const [fromDate, setFromDate] = useState<string>(getIsoOffsetDays(6));
  const [toDate, setToDate] = useState<string>(getIsoOffsetDays(0));
  const [subject, setSubject] = useState<Subject | 'all'>('all');
  const [risk, setRisk] = useState<RiskLevel | 'all'>('all');

  const [overview, setOverview] = useState<TeacherOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TeacherStudentDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [focusArea, setFocusArea] = useState('Giảm xin lời giải sớm');
  const [planText, setPlanText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await api.getTeacherOverview({
        from: fromDate || undefined,
        to: toDate || undefined,
        subject,
        risk,
      });
      setOverview(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được dữ liệu lớp.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, subject, risk]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!selectedStudentId) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    api
      .getTeacherStudentDetail(selectedStudentId, {
        from: fromDate || undefined,
        to: toDate || undefined,
        subject,
      })
      .then((res) => setDetail(res))
      .catch((err) =>
        setErrorMsg(err instanceof Error ? err.message : 'Không tải được chi tiết học sinh.')
      )
      .finally(() => setLoadingDetail(false));
  }, [selectedStudentId, fromDate, toDate, subject]);

  const handleSaveSupportNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !planText.trim()) return;
    setSavingNote(true);
    try {
      const res = await api.addTeacherSupportNote(selectedStudentId, {
        focusArea,
        planText,
      });
      setDetail((prev) =>
        prev ? { ...prev, supportNotes: [res.note, ...prev.supportNotes] } : prev
      );
      setPlanText('');
      loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không lưu được ghi chú.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      await api.downloadTeacherCsv({
        from: fromDate || undefined,
        to: toDate || undefined,
        subject,
        risk,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không xuất được báo cáo CSV.');
    } finally {
      setExporting(false);
    }
  };

  const riskDisplay: Record<RiskLevel, { label: string; cls: string }> = {
    low: { label: 'Thấp · Chủ động', cls: 'text-[#0D6E4F]' },
    watch: { label: 'Cần theo dõi', cls: 'text-amber-700' },
    high: { label: 'Cao · Phụ thuộc AI', cls: 'text-red-700' },
  };

  const maxActivity = overview
    ? Math.max(
        1,
        ...overview.dailyActivity.map((d) => d.selfTries + d.hints + d.solutionRequests)
      )
    : 1;

  return (
    <div className="min-h-screen bg-[#F7F8F7] text-[#111827] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-lg sm:text-xl font-bold text-[#0D6E4F] whitespace-nowrap">
              ThinkBridge
            </span>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <span className="text-sm font-medium text-slate-600 truncate">
              Dashboard Giáo viên
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-sm text-slate-600">{user.name}</span>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700"
          >
            {errorMsg}
          </div>
        )}

        {/* Filters Bar */}
        <section className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Từ ngày</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Đến ngày</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Môn học</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value as Subject | 'all')}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="all">Tất cả môn</option>
                  {SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Mức cần quan tâm
                </label>
                <select
                  value={risk}
                  onChange={(e) => setRisk(e.target.value as RiskLevel | 'all')}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="all">Tất cả mức</option>
                  <option value="high">Cao (Phụ thuộc AI)</option>
                  <option value="watch">Cần theo dõi</option>
                  <option value="low">Thấp (Chủ động)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setFromDate(getIsoOffsetDays(6));
                  setToDate(getIsoOffsetDays(0));
                }}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
              >
                7 ngày
              </button>
              <button
                type="button"
                onClick={() => {
                  setFromDate(getIsoOffsetDays(29));
                  setToDate(getIsoOffsetDays(0));
                }}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
              >
                30 ngày
              </button>
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                }}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={loadOverview}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                Làm mới
              </button>
              <button
                type="button"
                disabled={exporting || !overview || overview.students.length === 0}
                onClick={handleExportCsv}
                className="min-h-[44px] px-4 rounded-xl bg-[#0D6E4F] text-white hover:bg-[#09553C] disabled:opacity-50 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {exporting ? 'Đang xuất...' : 'Xuất CSV'}
              </button>
            </div>
          </div>
        </section>

        {/* Detail View vs Overview */}
        {selectedStudentId ? (
          <section className="space-y-5">
            <button
              type="button"
              onClick={() => setSelectedStudentId(null)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Quay lại tổng quan lớp
            </button>

            {loadingDetail || !detail ? (
              <div className="p-6 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
                Đang tải chi tiết học sinh...
              </div>
            ) : (
              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-5">
                  <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-xl font-bold text-slate-900">
                          {detail.student.name}
                        </h2>
                        <p className="text-sm text-slate-500">
                          {detail.student.className} · @{detail.student.username}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-semibold ${
                          riskDisplay[detail.metrics.riskLevel].cls
                        }`}
                      >
                        Mức rủi ro: {riskDisplay[detail.metrics.riskLevel].label}
                      </span>
                    </div>

                    <p className="text-sm text-slate-600">{detail.metrics.riskReason}</p>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                      <div className="p-3 rounded-xl bg-[#F7F8F7] border border-slate-200">
                        <p className="text-xs text-slate-500">Số lần tự thử</p>
                        <p className="font-mono text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                          {detail.metrics.selfTryCount}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F7F8F7] border border-slate-200">
                        <p className="text-xs text-slate-500">Xin gợi ý / Lời giải</p>
                        <p className="font-mono text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                          {detail.metrics.hintsCount} / {detail.metrics.solutionRequestsCount}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F7F8F7] border border-slate-200">
                        <p className="text-xs text-slate-500">Tỷ lệ tự thử</p>
                        <p className="font-mono text-xl font-bold text-[#0D6E4F] tabular-nums mt-0.5">
                          {detail.metrics.selfTryRate !== null
                            ? `${detail.metrics.selfTryRate}%`
                            : 'Chưa có dữ liệu'}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F7F8F7] border border-slate-200">
                        <p className="text-xs text-slate-500">Tỷ lệ làm đúng</p>
                        <p className="font-mono text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                          {detail.metrics.accuracyRate !== null
                            ? `${detail.metrics.accuracyRate}%`
                            : 'Chưa có dữ liệu'}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F7F8F7] border border-slate-200">
                        <p className="text-xs text-slate-500">Điểm / Hạt dẻ</p>
                        <p className="font-mono text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                          {detail.student.points} / {detail.student.chestnuts}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F7F8F7] border border-slate-200">
                        <p className="text-xs text-slate-500">Sổ tay ôn tập</p>
                        <p className="font-mono text-sm font-semibold text-slate-800 tabular-nums mt-1">
                          {detail.reviewNotesSummary.todo} chưa ·{' '}
                          {detail.reviewNotesSummary.done} xong
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      Hội thoại trong khoảng ngày đã lọc ({detail.recentConversations.length})
                    </h3>
                    {detail.recentConversations.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        Chưa có dữ liệu hội thoại trong khoảng thời gian đã chọn.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {detail.recentConversations.map((c) => (
                          <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 truncate">{c.title}</p>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {c.subject} · {new Date(c.updatedAt).toLocaleDateString('vi-VN')}
                              </p>
                            </div>
                            <p className="text-xs font-mono text-slate-700 tabular-nums">
                              Tự thử: {c.selfTryCount} · Gợi ý: {c.hintsCount} · Xin đáp án:{' '}
                              {c.solutionRequestedCount}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Support Notes Column */}
                <div className="lg:col-span-5 space-y-5">
                  <form
                    onSubmit={handleSaveSupportNote}
                    className="p-5 rounded-2xl border border-slate-200 bg-white space-y-4"
                  >
                    <div className="flex items-center gap-2">
                      <NotebookPen className="w-5 h-5 text-[#0D6E4F]" />
                      <h3 className="font-display text-base font-bold text-slate-900">
                        Ghi chú kế hoạch hỗ trợ
                      </h3>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Trọng tâm hỗ trợ
                      </label>
                      <select
                        value={focusArea}
                        onChange={(e) => setFocusArea(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                      >
                        <option value="Giảm xin lời giải sớm">Giảm xin lời giải sớm</option>
                        <option value="Củng cố kiến thức nền">Củng cố kiến thức nền</option>
                        <option value="Khen ngợi & duy trì thói quen tốt">
                          Khen ngợi & duy trì thói quen tốt
                        </option>
                        <option value="Trao đổi thêm trên lớp">Trao đổi thêm trên lớp</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Nội dung ghi chú của giáo viên
                      </label>
                      <textarea
                        rows={3}
                        value={planText}
                        onChange={(e) => setPlanText(e.target.value)}
                        placeholder="Ví dụ: Nhắc em thử viết bước biến đổi đầu tiên trước khi bấm Gợi ý..."
                        className="w-full p-3 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingNote || !planText.trim()}
                      className="w-full min-h-[44px] rounded-xl bg-[#0D6E4F] text-white text-sm font-semibold hover:bg-[#09553C] disabled:opacity-50 cursor-pointer"
                    >
                      {savingNote ? 'Đang lưu...' : 'Lưu ghi chú hỗ trợ'}
                    </button>
                  </form>

                  <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      Lịch sử ghi chú ({detail.supportNotes.length})
                    </h3>
                    {detail.supportNotes.length === 0 ? (
                      <p className="text-sm text-slate-500">Chưa có ghi chú hỗ trợ nào.</p>
                    ) : (
                      <div className="space-y-3">
                        {detail.supportNotes.map((n) => (
                          <div
                            key={n.id}
                            className="p-3.5 rounded-xl bg-[#F7F8F7] border border-slate-200 space-y-1"
                          >
                            <p className="text-xs font-semibold text-[#0D6E4F]">
                              {n.focusArea} · {new Date(n.createdAt).toLocaleDateString('vi-VN')}
                            </p>
                            <p className="text-sm text-slate-800 whitespace-pre-wrap break-words">
                              {n.planText}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        ) : (
          <>
            {/* Overview KPI Cards */}
            <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
              <div className="p-4 rounded-2xl border border-slate-200 bg-white">
                <p className="text-xs text-slate-500">Học sinh hoạt động / Tổng</p>
                <p className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {overview
                    ? `${overview.summary.activeStudentsInRange}/${overview.summary.totalStudents}`
                    : '—'}
                </p>
              </div>
              <div className="p-4 rounded-2xl border border-slate-200 bg-white">
                <p className="text-xs text-slate-500">Cần quan tâm (Cao / Theo dõi)</p>
                <p className="font-display text-2xl font-bold text-red-700 mt-1 tabular-nums">
                  {overview
                    ? `${overview.summary.highRiskCount} / ${overview.summary.watchRiskCount}`
                    : '—'}
                </p>
              </div>
              <div className="p-4 rounded-2xl border border-slate-200 bg-white">
                <p className="text-xs text-slate-500">Tỷ lệ tự thử</p>
                <p className="font-display text-2xl font-bold text-[#0D6E4F] mt-1 tabular-nums">
                  {overview && overview.summary.averageSelfTryRate !== null
                    ? `${overview.summary.averageSelfTryRate}%`
                    : 'Chưa có dữ liệu'}
                </p>
              </div>
              <div className="p-4 rounded-2xl border border-slate-200 bg-white">
                <p className="text-xs text-slate-500">Tỷ lệ làm đúng</p>
                <p className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {overview && overview.summary.averageAccuracyRate !== null
                    ? `${overview.summary.averageAccuracyRate}%`
                    : 'Chưa có dữ liệu'}
                </p>
              </div>
              <div className="p-4 rounded-2xl border border-slate-200 bg-white col-span-2 lg:col-span-1">
                <p className="text-xs text-slate-500">Xin gợi ý / Xin lời giải</p>
                <p className="font-display text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {overview
                    ? `${overview.summary.totalHints} / ${overview.summary.totalSolutionRequests}`
                    : '—'}
                </p>
              </div>
            </section>

            {/* Daily Chart + Priority Students */}
            <section className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Biểu đồ hành vi học theo ngày
                  </h2>
                  <div className="flex items-center gap-3 text-xs text-slate-600">
                    <span>Xanh: Tự thử</span>
                    <span>Vàng: Gợi ý</span>
                    <span>Đỏ: Xin lời giải</span>
                  </div>
                </div>

                {!overview || overview.dailyActivity.length === 0 ? (
                  <div className="h-44 flex items-center justify-center rounded-xl bg-[#F7F8F7] border border-slate-200 text-sm text-slate-500">
                    Chưa có dữ liệu hoạt động trong khoảng ngày đã chọn
                  </div>
                ) : (
                  <div className="space-y-3">
                    {overview.dailyActivity.map((day) => {
                      const selfW = Math.round((day.selfTries / maxActivity) * 100);
                      const hintW = Math.round((day.hints / maxActivity) * 100);
                      const solW = Math.round((day.solutionRequests / maxActivity) * 100);
                      return (
                        <div key={day.date} className="space-y-1">
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span className="font-mono text-slate-700">{day.date}</span>
                            <span className="text-slate-600">
                              Tự thử {day.selfTries} · Gợi ý {day.hints} · Xin giải{' '}
                              {day.solutionRequests}
                            </span>
                          </div>
                          <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
                            {selfW > 0 && (
                              <div
                                style={{ width: `${selfW}%` }}
                                className="bg-[#0D6E4F] h-full"
                              />
                            )}
                            {hintW > 0 && (
                              <div
                                style={{ width: `${hintW}%` }}
                                className="bg-amber-500 h-full"
                              />
                            )}
                            {solW > 0 && (
                              <div
                                style={{ width: `${solW}%` }}
                                className="bg-red-600 h-full"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 p-5 rounded-2xl border border-slate-200 bg-white space-y-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Học sinh ưu tiên cần quan tâm
                  </h2>
                </div>

                {!overview || overview.priorityStudents.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#F7F8F7] border border-slate-200 text-sm text-slate-600 flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[#0D6E4F] shrink-0" />
                    <span>
                      {overview && overview.summary.totalStudents === 0
                        ? 'Chưa có dữ liệu học sinh.'
                        : 'Chưa ghi nhận học sinh nào có dấu hiệu phụ thuộc AI trong bộ lọc hiện tại.'}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {overview.priorityStudents.map((stu) => (
                      <button
                        key={stu.studentId}
                        type="button"
                        onClick={() => setSelectedStudentId(stu.studentId)}
                        className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-slate-400 bg-[#F7F8F7] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {stu.name} ({stu.className})
                          </span>
                          <span
                            className={`text-xs font-semibold shrink-0 ${
                              riskDisplay[stu.riskLevel].cls
                            }`}
                          >
                            {riskDisplay[stu.riskLevel].label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{stu.riskReason}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Full Student Table */}
            <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Danh sách học sinh ({overview ? overview.students.length : 0})
                </h2>
                <span className="text-xs text-slate-500">
                  Bấm vào từng học sinh để xem chi tiết & ghi chú hỗ trợ
                </span>
              </div>

              {!overview || overview.students.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Chưa có dữ liệu học sinh phù hợp với bộ lọc hiện tại.
                </div>
              ) : (
                <>
                  {/* Mobile Card List */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {overview.students.map((stu) => (
                      <button
                        key={stu.studentId}
                        type="button"
                        onClick={() => setSelectedStudentId(stu.studentId)}
                        className="w-full text-left p-4 space-y-2 hover:bg-slate-50 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {stu.name}
                          </span>
                          <span
                            className={`text-xs font-semibold shrink-0 ${
                              riskDisplay[stu.riskLevel].cls
                            }`}
                          >
                            {riskDisplay[stu.riskLevel].label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          {stu.className} · Tự thử: {stu.selfTryCount} · Gợi ý: {stu.hintsCount} ·
                          Xin giải: {stu.solutionRequestsCount}
                        </p>
                      </button>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#F7F8F7] border-b border-slate-200 text-xs text-slate-600">
                        <tr>
                          <th className="py-3 px-4 font-semibold">Học sinh</th>
                          <th className="py-3 px-4 font-semibold">Lớp</th>
                          <th className="py-3 px-4 font-semibold">Rủi ro phụ thuộc AI</th>
                          <th className="py-3 px-4 font-semibold text-right">Tự thử</th>
                          <th className="py-3 px-4 font-semibold text-right">Xin gợi ý</th>
                          <th className="py-3 px-4 font-semibold text-right">Xin lời giải</th>
                          <th className="py-3 px-4 font-semibold text-right">Tỷ lệ tự thử</th>
                          <th className="py-3 px-4 font-semibold text-right">Làm đúng</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {overview.students.map((stu) => (
                          <tr
                            key={stu.studentId}
                            onClick={() => setSelectedStudentId(stu.studentId)}
                            className="hover:bg-slate-50 cursor-pointer transition-colors"
                          >
                            <td className="py-3 px-4 font-medium text-slate-900">
                              {stu.name}
                            </td>
                            <td className="py-3 px-4 text-slate-600">{stu.className}</td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                  riskDisplay[stu.riskLevel].cls
                                }`}
                              >
                                {stu.riskLevel === 'high' && (
                                  <ShieldAlert className="w-3.5 h-3.5" />
                                )}
                                {riskDisplay[stu.riskLevel].label}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono">{stu.selfTryCount}</td>
                            <td className="py-3 px-4 text-right font-mono">{stu.hintsCount}</td>
                            <td className="py-3 px-4 text-right font-mono">
                              {stu.solutionRequestsCount}
                            </td>
                            <td className="py-3 px-4 text-right font-mono">
                              {stu.selfTryRate !== null ? `${stu.selfTryRate}%` : 'Chưa có dữ liệu'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono">
                              {stu.accuracyRate !== null
                                ? `${stu.accuracyRate}%`
                                : 'Chưa có dữ liệu'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
