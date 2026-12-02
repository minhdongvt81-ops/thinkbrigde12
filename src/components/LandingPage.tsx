import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import { api } from '../lib/api';
import type { PublicUser } from '../types';

interface LandingPageProps {
  onAuthenticated: (token: string, user: PublicUser) => void;
}

type AuthTab = 'student_login' | 'student_register' | 'teacher_login';

export function LandingPage({ onAuthenticated }: LandingPageProps) {
  const [authOpen, setAuthOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AuthTab>('student_login');
  const [adminSetupRequired, setAdminSetupRequired] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [className, setClassName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .getAuthStatus()
      .then((res) => setAdminSetupRequired(res.adminSetupRequired))
      .catch(() => setAdminSetupRequired(false));
  }, []);

  const openModal = (tab: AuthTab) => {
    setActiveTab(tab);
    setErrorMsg(null);
    setAuthOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (activeTab === 'student_register') {
      if (!fullName.trim() || !username.trim() || !password) {
        setErrorMsg('Vui lòng điền đầy đủ họ tên, tên đăng nhập và mật khẩu.');
        return;
      }
    } else if (activeTab === 'teacher_login' && adminSetupRequired) {
      if (!password || password.length < 6) {
        setErrorMsg('Vui lòng đặt mật khẩu giáo viên từ 6 ký tự trở lên.');
        return;
      }
    } else {
      if (!username.trim() || !password) {
        setErrorMsg('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
        return;
      }
    }

    setLoading(true);
    try {
      if (activeTab === 'student_register') {
        const res = await api.registerStudent({
          username,
          password,
          name: fullName,
          className: className || 'Lớp tự học',
        });
        onAuthenticated(res.token, res.user);
      } else if (activeTab === 'teacher_login' && adminSetupRequired) {
        const res = await api.setupAdmin({
          password,
          name: fullName || 'Giáo viên phụ trách',
        });
        onAuthenticated(res.token, res.user);
      } else if (activeTab === 'teacher_login') {
        const res = await api.login({
          username: username.trim() || 'admin',
          password,
          expectedRole: 'teacher',
        });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await api.login({
          username,
          password,
          expectedRole: 'student',
        });
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Có lỗi xảy ra. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8F7] text-[#111827] flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-[#0D6E4F] whitespace-nowrap shrink-0"
          >
            ThinkBridge
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#phuong-phap"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Phương pháp
            </a>
            <a
              href="#hoc-sinh"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Học sinh
            </a>
            <a
              href="#giao-vien"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Giáo viên
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openModal('student_login')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0D6E4F] text-white text-sm font-semibold hover:bg-[#09553C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Bắt đầu học
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs sm:text-sm font-medium text-slate-500 mb-3">
                Trợ lý học tập gợi mở · Dành cho học sinh & giáo viên
              </p>
              <h1
                className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.15] mb-5"
                style={{ textWrap: 'balance' }}
              >
                Hỏi bài cùng AI từng bước, rèn thói quen tự nghĩ trước
              </h1>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
                ThinkBridge không chép sẵn đáp án ngay từ đầu. Học sinh gửi câu hỏi bằng chữ hoặc ảnh bài tập, nhận gợi ý vừa sức, tích hạt dẻ khi tự thử, còn giáo viên theo dõi sát mức độ chủ động của cả lớp.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => openModal('student_login')}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0D6E4F] text-white font-semibold text-sm sm:text-base hover:bg-[#09553C] transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  Đăng nhập học sinh
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openModal('student_register')}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-800 font-semibold text-sm sm:text-base hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Đăng ký tài khoản
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUsername('admin');
                    openModal('teacher_login');
                  }}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl text-slate-700 hover:text-slate-950 font-medium text-sm underline underline-offset-4 whitespace-nowrap cursor-pointer"
                >
                  Giáo viên vào Dashboard
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-64 sm:h-80 lg:h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src="/src/assets/images/hero_thinkbridge_study_1796053922408.jpg"
                  alt="Góc học tập sáng sủa với vở toán và dụng cụ học tập của ThinkBridge"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/55 via-transparent to-transparent pointer-events-none" />
                <div className="absolute bottom-4 left-4 right-4 text-white">
                  <p className="text-xs font-medium text-emerald-100 mb-1">
                    Nguyên tắc 2 bước tự thử
                  </p>
                  <p className="text-sm sm:text-base font-semibold">
                    Hiểu bản chất bài toán trước khi mở lời giải chi tiết
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="phuong-phap" className="border-t border-slate-200 bg-white py-12 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mb-3">
                01. Học có phương pháp, không phụ thuộc đáp án có sẵn
              </h2>
              <p className="text-slate-600 text-base">
                Mọi thao tác được thiết kế gọn nhẹ để học sinh mở điện thoại lên là hỏi bài được ngay, còn giáo viên nắm tình hình lớp chỉ trong một màn hình.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              <div id="hoc-sinh" className="p-6 rounded-2xl border border-slate-200 bg-[#F7F8F7]">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-[#0D6E4F] flex items-center justify-center mb-4">
                  <BookOpen className="w-5 h-5" />
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 mb-2">
                  Gửi chữ hoặc chụp ảnh bài tập
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Học sinh nhập câu hỏi hoặc tải ảnh bài tập từ điện thoại. AI phân tích đề và gợi ý bước đầu tiên để em tự suy nghĩ.
                </p>
              </div>

              <div className="p-6 rounded-2xl border border-slate-200 bg-[#F7F8F7]">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center mb-4">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 mb-2">
                  Thưởng điểm & hạt dẻ khi tự thử
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Lời giải chi tiết chỉ mở sau khi học sinh thử làm hoặc trả lời kiểm tra ngắn. Càng chủ động, em càng tích nhiều hạt dẻ để đổi quà.
                </p>
              </div>

              <div id="giao-vien" className="p-6 rounded-2xl border border-slate-200 bg-[#F7F8F7]">
                <div className="w-10 h-10 rounded-xl bg-slate-200 text-slate-800 flex items-center justify-center mb-4">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 mb-2">
                  Dashboard thật cho giáo viên
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Lọc theo khoảng ngày và môn học để biết bạn nào đang học chủ động, bạn nào xin lời giải sớm, lưu ghi chú hỗ trợ và xuất CSV.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-[#F7F8F7] py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-slate-500">
          <span>ThinkBridge — Nền tảng học tập chủ động</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => openModal('student_login')}
              className="hover:text-slate-800 cursor-pointer"
            >
              Khu học sinh
            </button>
            <button
              type="button"
              onClick={() => {
                setUsername('admin');
                openModal('teacher_login');
              }}
              className="hover:text-slate-800 cursor-pointer"
            >
              Khu giáo viên
            </button>
          </div>
        </div>
      </footer>

      {/* Auth Modal */}
      {authOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-dialog-title"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 id="auth-dialog-title" className="font-display text-lg font-bold text-slate-900">
                Truy cập ThinkBridge
              </h2>
              <button
                type="button"
                onClick={() => setAuthOpen(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Đóng hộp thoại đăng nhập"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5">
              {/* Role / Mode Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('student_login');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'student_login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('student_register');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'student_register'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Đăng ký
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('teacher_login');
                    setUsername('admin');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'teacher_login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Giáo viên
                </button>
              </div>

              {activeTab === 'teacher_login' && adminSetupRequired && (
                <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                  Lần đầu khởi tạo tài khoản Giáo viên (<span className="font-mono font-semibold">admin</span>). Hãy đặt mật khẩu quản trị để kích hoạt Dashboard lớp học.
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700"
                >
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {(activeTab === 'student_register' ||
                  (activeTab === 'teacher_login' && adminSetupRequired)) && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      {activeTab === 'teacher_login' ? 'Tên giáo viên' : 'Họ và tên học sinh'}
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={
                        activeTab === 'teacher_login'
                          ? 'Ví dụ: Cô Minh Anh'
                          : 'Ví dụ: Nguyễn Minh Khôi'
                      }
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D6E4F]"
                    />
                  </div>
                )}

                {activeTab === 'student_register' && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Lớp</label>
                    <input
                      type="text"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      placeholder="Ví dụ: 8A1"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D6E4F]"
                    />
                  </div>
                )}

                {!(activeTab === 'teacher_login' && adminSetupRequired) && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Tên đăng nhập
                    </label>
                    <input
                      type="text"
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={
                        activeTab === 'teacher_login' ? 'admin' : 'Ví dụ: minhkhoi8a'
                      }
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D6E4F]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {activeTab === 'teacher_login' && adminSetupRequired
                      ? 'Đặt mật khẩu Giáo viên (tối thiểu 6 ký tự)'
                      : 'Mật khẩu'}
                  </label>
                  <input
                    type="password"
                    autoComplete={
                      activeTab === 'student_register' ? 'new-password' : 'current-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D6E4F]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[46px] rounded-xl bg-[#0D6E4F] text-white font-semibold text-sm hover:bg-[#09553C] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {loading
                    ? 'Đang xử lý...'
                    : activeTab === 'student_register'
                      ? 'Tạo tài khoản & Bắt đầu học'
                      : activeTab === 'teacher_login' && adminSetupRequired
                        ? 'Kích hoạt tài khoản Giáo viên'
                        : activeTab === 'teacher_login'
                          ? 'Vào Dashboard Giáo viên'
                          : 'Đăng nhập ngay'}
                </button>
              </form>

              {activeTab === 'student_login' && (
                <p className="mt-4 text-xs text-slate-500 text-center">
                  Chưa có tài khoản?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('student_register');
                      setErrorMsg(null);
                    }}
                    className="text-[#0D6E4F] font-semibold hover:underline cursor-pointer"
                  >
                    Đăng ký nhanh trong 10 giây
                  </button>
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
