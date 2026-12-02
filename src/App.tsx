import React, { useEffect, useState } from 'react';
import {
  BookMarked,
  Compass,
  Gamepad2,
  Gift,
  GraduationCap,
  LogOut,
  Menu,
  MessageCircle,
  NotebookText,
  Trophy,
  WifiOff,
  X,
} from 'lucide-react';
import { setAuthToken } from './lib/api';
import type { PublicUser, RewardNotification } from './types';
import { LandingPage } from './components/LandingPage';
import { StudentChat } from './components/StudentChat';
import {
  ActivitiesView,
  LeaderboardView,
  ReviewNotebookView,
  RewardStoreView,
  ThinkingJournalView,
  TutorView,
} from './components/StudentLearningModules';
import { TeacherDashboard } from './components/TeacherDashboard';

type StudentSection =
  | 'chat'
  | 'tutor'
  | 'notes'
  | 'journal'
  | 'leaderboard'
  | 'store'
  | 'activities';

export default function App() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [section, setSection] = useState<StudentSection>('chat');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [rewardToast, setRewardToast] = useState<RewardNotification | null>(null);

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  useEffect(() => {
    if (!rewardToast) return;
    const t = setTimeout(() => setRewardToast(null), 5000);
    return () => clearTimeout(t);
  }, [rewardToast]);

  const handleAuthenticated = (token: string, loggedUser: PublicUser) => {
    setAuthToken(token);
    setUser(loggedUser);
    setSection('chat');
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setMobileMenuOpen(false);
    setRewardToast(null);
  };

  if (!user) {
    return (
      <>
        {isOffline && (
          <div className="bg-amber-600 text-white text-xs sm:text-sm px-4 py-2 text-center flex items-center justify-center gap-2">
            <WifiOff className="w-4 h-4" />
            <span>Mất kết nối mạng. Một số thao tác sẽ tạm thời không khả dụng.</span>
          </div>
        )}
        <LandingPage onAuthenticated={handleAuthenticated} />
      </>
    );
  }

  // Strict RBAC isolation: Teacher goes directly to TeacherDashboard, never into student chat
  if (user.role === 'teacher') {
    return (
      <>
        {isOffline && (
          <div className="bg-amber-600 text-white text-xs sm:text-sm px-4 py-2 text-center flex items-center justify-center gap-2">
            <WifiOff className="w-4 h-4" />
            <span>Mất kết nối mạng. Vui lòng kiểm tra lại kết nối.</span>
          </div>
        )}
        <TeacherDashboard user={user} onLogout={handleLogout} />
      </>
    );
  }

  const navItems: Array<{ id: StudentSection; label: string; icon: React.ReactNode }> = [
    { id: 'chat', label: 'Hỏi bài AI', icon: <MessageCircle className="w-5 h-5" /> },
    { id: 'tutor', label: 'AI Tutor', icon: <GraduationCap className="w-5 h-5" /> },
    { id: 'notes', label: 'Sổ tay ôn', icon: <BookMarked className="w-5 h-5" /> },
    { id: 'journal', label: 'Nhật ký', icon: <NotebookText className="w-5 h-5" /> },
    { id: 'leaderboard', label: 'Xếp hạng', icon: <Trophy className="w-5 h-5" /> },
    { id: 'store', label: 'Đổi quà', icon: <Gift className="w-5 h-5" /> },
    { id: 'activities', label: 'Mini-game', icon: <Gamepad2 className="w-5 h-5" /> },
  ];

  const primaryBottomItems = navItems.slice(0, 4);

  return (
    <div className="h-[100dvh] flex flex-col bg-[#F7F8F7] text-[#111827] overflow-hidden">
      {isOffline && (
        <div className="shrink-0 bg-amber-600 text-white text-xs px-4 py-1.5 text-center flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Bạn đang ngoại tuyến. Tin nhắn mới chưa thể gửi.</span>
        </div>
      )}

      {/* Mobile Header (52px, compact to respect <=15% sticky height cap) */}
      <header className="lg:hidden shrink-0 h-[52px] bg-white border-b border-slate-200 px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Mở menu học tập"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display text-base font-bold text-[#0D6E4F] truncate">
            ThinkBridge
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs font-semibold text-amber-800 tabular-nums">
            {user.points}đ · {user.chestnuts} hạt dẻ
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="Đăng xuất"
            title="Đăng xuất"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Reward Notification Toast */}
      {rewardToast && (
        <div className="fixed top-14 lg:top-4 right-4 left-4 sm:left-auto sm:max-w-sm z-50 p-3.5 rounded-2xl bg-[#0D6E4F] text-white shadow-lg flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium">
            <Compass className="w-5 h-5 shrink-0 text-amber-300" />
            <span>{rewardToast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setRewardToast(null)}
            className="p-1 text-emerald-100 hover:text-white cursor-pointer"
            aria-label="Đóng thông báo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Body Grid */}
      <div className="flex-1 min-h-0 flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-white border-r border-slate-200 p-4 justify-between">
          <div className="space-y-6">
            <div>
              <span className="font-display text-xl font-bold text-[#0D6E4F]">
                ThinkBridge
              </span>
              <p className="text-xs text-slate-500 mt-1 truncate">
                {user.name} · {user.className}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#F7F8F7] border border-slate-200 flex items-center justify-between text-xs font-mono tabular-nums">
              <div>
                <p className="text-slate-500">Điểm tư duy</p>
                <p className="text-base font-bold text-[#0D6E4F]">{user.points}</p>
              </div>
              <div className="text-right">
                <p className="text-slate-500">Hạt dẻ</p>
                <p className="text-base font-bold text-amber-800">{user.chestnuts}</p>
              </div>
            </div>

            <nav className="space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full min-h-[44px] px-3 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer ${
                    section === item.id
                      ? 'bg-[#0D6E4F] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </nav>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất</span>
          </button>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col lg:p-4">
          {section === 'chat' ? (
            <div className="flex-1 min-h-0">
              <StudentChat
                user={user}
                onUserUpdate={setUser}
                onReward={setRewardToast}
              />
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto">
              {section === 'tutor' && (
                <TutorView onUserUpdate={setUser} onReward={setRewardToast} />
              )}
              {section === 'notes' && <ReviewNotebookView />}
              {section === 'journal' && <ThinkingJournalView onUserUpdate={setUser} />}
              {section === 'leaderboard' && <LeaderboardView />}
              {section === 'store' && <RewardStoreView onUserUpdate={setUser} />}
              {section === 'activities' && (
                <ActivitiesView onUserUpdate={setUser} onReward={setRewardToast} />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (54px, paired with 52px header = 106px < 15% of typical 750-850px viewport) */}
      <nav className="lg:hidden shrink-0 h-[54px] bg-white border-t border-slate-200 grid grid-cols-5 items-center">
        {primaryBottomItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
              section === item.id ? 'text-[#0D6E4F]' : 'text-slate-500'
            }`}
          >
            {item.icon}
            <span className="truncate max-w-full px-1">{item.label}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            ['leaderboard', 'store', 'activities'].includes(section)
              ? 'text-[#0D6E4F]'
              : 'text-slate-500'
          }`}
        >
          <Gift className="w-5 h-5" />
          <span>Thêm</span>
        </button>
      </nav>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full bg-white border-r border-slate-200 p-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-display text-lg font-bold text-[#0D6E4F]">ThinkBridge</p>
                  <p className="text-xs text-slate-500">
                    {user.name} · {user.className}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                  aria-label="Đóng menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full min-h-[44px] px-3 rounded-xl text-sm font-medium flex items-center gap-3 cursor-pointer ${
                      section === item.id
                        ? 'bg-[#0D6E4F] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
