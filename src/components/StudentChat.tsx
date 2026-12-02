import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ImagePlus,
  Lightbulb,
  Lock,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Sparkles,
  StepForward,
  Unlock,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  ChatConversation,
  PublicUser,
  RewardNotification,
  Subject,
} from '../types';
import { SUBJECTS } from '../types';

interface StudentChatProps {
  user: PublicUser;
  onUserUpdate: (user: PublicUser) => void;
  onReward: (reward: RewardNotification) => void;
}

export function StudentChat({ user, onUserUpdate, onReward }: StudentChatProps) {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [subject, setSubject] = useState<Subject>('Toán');
  const [inputText, setInputText] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsgIds, setSavedMsgIds] = useState<Record<string, boolean>>({});
  const [quickCheckMode, setQuickCheckMode] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeConversation = conversations.find((c) => c.id === activeId) || null;

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    api
      .getConversations()
      .then((res) => {
        if (!active) return;
        setConversations(res.conversations);
        if (res.conversations.length > 0) {
          setActiveId(res.conversations[0].id);
          setSubject(res.conversations[0].subject);
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Không tải được lịch sử chat.');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [user.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.messages.length, sending]);

  const handleNewChat = async () => {
    setErrorMsg(null);
    setQuickCheckMode(false);
    try {
      const res = await api.createConversation(subject);
      setConversations((prev) => [res.conversation, ...prev]);
      setActiveId(res.conversation.id);
      setDrawerOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tạo cuộc trò chuyện mới.');
    }
  };

  const handleSelectConversation = (conv: ChatConversation) => {
    setActiveId(conv.id);
    setSubject(conv.subject);
    setQuickCheckMode(false);
    setErrorMsg(null);
    setDrawerOpen(false);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorMsg('Chỉ hỗ trợ ảnh định dạng PNG, JPG hoặc WEBP.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('Ảnh bài tập cần nhỏ hơn 4MB để tải nhanh trên điện thoại.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const dispatchAction = async (
    actionType: 'question' | 'attempt' | 'hint' | 'continue' | 'quick_check' | 'solution',
    explicitText?: string
  ) => {
    const textToSend = (explicitText !== undefined ? explicitText : inputText).trim();
    if (
      (actionType === 'question' || actionType === 'attempt' || actionType === 'quick_check') &&
      !textToSend &&
      !imageDataUrl
    ) {
      setErrorMsg('Hãy nhập câu hỏi, phần thử làm của bạn hoặc chọn ảnh bài tập.');
      return;
    }

    setSending(true);
    setErrorMsg(null);
    try {
      const res = await api.sendChatMessage({
        conversationId: activeId || undefined,
        subject: activeConversation?.subject || subject,
        content: textToSend || undefined,
        imageDataUrl: imageDataUrl || undefined,
        actionType,
      });

      setConversations((prev) => {
        const exists = prev.some((c) => c.id === res.conversation.id);
        if (exists) {
          return prev
            .map((c) => (c.id === res.conversation.id ? res.conversation : c))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        }
        return [res.conversation, ...prev];
      });
      setActiveId(res.conversation.id);
      onUserUpdate(res.user);

      if (actionType === 'question' || actionType === 'attempt' || actionType === 'quick_check') {
        setInputText('');
        setImageDataUrl(null);
        setQuickCheckMode(false);
      }
      if (res.solutionGated) {
        setQuickCheckMode(true);
      }
      if (res.rewardNotification) {
        onReward(res.rewardNotification);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gửi tin nhắn thất bại. Vui lòng thử lại.');
    } finally {
      setSending(false);
    }
  };

  const handleSaveToNotebook = async (msgId: string, content: string) => {
    try {
      const convSubject = activeConversation?.subject || subject;
      await api.createNote({
        subject: convSubject,
        title: activeConversation?.title || `Ôn tập ${convSubject}`,
        content: content.slice(0, 600),
        sourceConversationId: activeConversation?.id,
      });
      setSavedMsgIds((prev) => ({ ...prev, [msgId]: true }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không lưu được vào sổ tay.');
    }
  };

  const solutionReady = activeConversation
    ? activeConversation.solutionsUnlocked ||
      activeConversation.selfTryCount >= 2 ||
      (activeConversation.selfTryCount >= 1 && activeConversation.checksCorrect >= 1)
    : false;

  const historyListContent = (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-slate-200 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#0D6E4F] text-white text-sm font-semibold hover:bg-[#09553C] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4 shrink-0" />
          <span>Chat mới</span>
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
          aria-label="Đóng lịch sử hội thoại"
        >
          <PanelLeftClose className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {loadingList ? (
          <p className="p-3 text-xs text-slate-500">Đang tải lịch sử...</p>
        ) : conversations.length === 0 ? (
          <div className="p-4 text-xs text-slate-500 leading-relaxed">
            Chưa có cuộc trò chuyện nào. Hãy đặt câu hỏi đầu tiên bên phải để bắt đầu học cùng ThinkBridge.
          </div>
        ) : (
          conversations.map((conv) => {
            const isSelected = conv.id === activeId;
            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => handleSelectConversation(conv)}
                className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors min-h-[48px] cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-50 border border-emerald-200 text-slate-900'
                    : 'hover:bg-slate-100 text-slate-700 border border-transparent'
                }`}
              >
                <p className="text-sm font-medium truncate">{conv.title}</p>
                <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 tabular-nums">
                  <span>{conv.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span>Tự thử: {conv.selfTryCount}</span>
                </p>
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 bg-white lg:rounded-2xl lg:border lg:border-slate-200 overflow-hidden relative">
      {/* Desktop Conversation Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:shrink-0 lg:flex-col border-r border-slate-200 bg-[#F7F8F7]">
        {historyListContent}
      </aside>

      {/* Mobile Slide-Over History Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-[#F7F8F7] border-r border-slate-200 shadow-xl">
            {historyListContent}
          </aside>
        </div>
      )}

      {/* Main Chat Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-white">
        {/* Chat Sub-Header */}
        <div className="shrink-0 px-3 sm:px-5 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-white">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 shrink-0 cursor-pointer"
              aria-label="Mở lịch sử hội thoại"
            >
              <PanelLeftOpen className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 truncate">
                {activeConversation ? activeConversation.title : 'Hỏi bài cùng ThinkBridge AI'}
              </h2>
              <p className="text-xs text-slate-500 truncate tabular-nums">
                {activeConversation
                  ? `${activeConversation.subject} · Tự thử ${activeConversation.selfTryCount}/2 · Gợi ý ${activeConversation.hintsCount}`
                  : 'Chọn môn học và gửi câu hỏi hoặc ảnh bài tập'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="chat-subject" className="sr-only">
              Môn học
            </label>
            <select
              id="chat-subject"
              value={activeConversation?.subject || subject}
              disabled={Boolean(activeConversation && activeConversation.messages.length > 0)}
              onChange={(e) => setSubject(e.target.value as Subject)}
              className="min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-medium text-slate-700 disabled:opacity-75"
            >
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Messages Scroll Area */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4 space-y-4">
          {!activeConversation || activeConversation.messages.length === 0 ? (
            <div className="max-w-xl mx-auto my-6 sm:my-10 p-5 sm:p-6 rounded-2xl border border-slate-200 bg-[#F7F8F7]">
              <p className="text-xs font-medium text-[#0D6E4F] mb-1">Hướng dẫn từng bước</p>
              <h3 className="font-display text-lg font-bold text-slate-900 mb-2">
                Bạn đang vướng bài nào hôm nay?
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-4">
                Gửi đề bài bằng chữ hoặc chụp ảnh bài tập. ThinkBridge sẽ gợi ý từng bước để bạn tự nghĩ ra hướng làm và tích thêm điểm & hạt dẻ.
              </p>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {[
                  'Giải giúp mình phương trình 2x + 5 = 17 theo từng bước',
                  'Giải thích giúp em định luật II Newton bằng ví dụ đời sống',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setInputText(sample)}
                    className="text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-emerald-300 text-xs sm:text-sm text-slate-700 transition-colors cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            activeConversation.messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed break-words ${
                      isUser
                        ? 'bg-[#0D6E4F] text-white'
                        : 'bg-[#F7F8F7] border border-slate-200 text-slate-900'
                    }`}
                  >
                    {msg.imageDataUrl && (
                      <div className="mb-2.5">
                        <img
                          src={msg.imageDataUrl}
                          alt="Ảnh bài tập đính kèm"
                          className="max-h-60 w-auto rounded-xl border border-black/10 object-contain bg-white"
                        />
                      </div>
                    )}
                    <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                    <div
                      className={`mt-2 flex items-center justify-between gap-3 text-[11px] ${
                        isUser ? 'text-emerald-100' : 'text-slate-500'
                      }`}
                    >
                      <span>
                        {new Date(msg.createdAt).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {isUser && msg.isSelfTry ? ' · Đã ghi nhận tự thử' : ''}
                      </span>

                      {!isUser && (
                        <button
                          type="button"
                          onClick={() => handleSaveToNotebook(msg.id, msg.content)}
                          disabled={Boolean(savedMsgIds[msg.id])}
                          className="inline-flex items-center gap-1 font-medium text-[#0D6E4F] hover:underline disabled:text-slate-400 cursor-pointer"
                        >
                          {savedMsgIds[msg.id] ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Đã lưu sổ tay
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3.5 h-3.5" />
                              Lưu ôn tập
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-4 py-3 bg-[#F7F8F7] border border-slate-200 text-sm text-slate-600">
                ThinkBridge đang phân tích từng bước...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div
            role="alert"
            className="mx-3 sm:mx-5 mb-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 flex items-center justify-between gap-2"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="p-1 text-red-600 hover:text-red-900 cursor-pointer"
              aria-label="Ẩn thông báo lỗi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Quick Support Action Buttons + Composer (flex-shrink-0, mobile-keyboard safe) */}
        <div className="shrink-0 border-t border-slate-200 bg-white px-3 sm:px-5 pt-2.5 pb-3 space-y-2.5">
          {activeConversation && activeConversation.messages.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                disabled={sending}
                onClick={() => dispatchAction('hint', '')}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-medium text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <Lightbulb className="w-4 h-4 text-amber-600" />
                Gợi ý thêm
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => dispatchAction('continue', '')}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-medium text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <StepForward className="w-4 h-4 text-[#0D6E4F]" />
                Tiếp tục
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => setQuickCheckMode((v) => !v)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  quickCheckMode
                    ? 'border-emerald-500 bg-emerald-50 text-[#0D6E4F]'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <Sparkles className="w-4 h-4 text-[#0D6E4F]" />
                Gửi phần tự làm
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => dispatchAction('solution', '')}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer ${
                  solutionReady
                    ? 'border-emerald-300 bg-emerald-50 text-[#0D6E4F] hover:bg-emerald-100'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {solutionReady ? (
                  <Unlock className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4 text-slate-500" />
                )}
                Xem lời giải
              </button>
            </div>
          )}

          {imageDataUrl && (
            <div className="flex items-center gap-3 p-2 rounded-xl bg-slate-50 border border-slate-200">
              <img
                src={imageDataUrl}
                alt="Xem trước ảnh bài tập"
                className="w-14 h-14 rounded-lg object-cover border border-slate-200"
              />
              <span className="text-xs text-slate-600 flex-1 truncate">
                Đã chọn ảnh bài tập
              </span>
              <button
                type="button"
                onClick={() => setImageDataUrl(null)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
                aria-label="Gỡ ảnh đã chọn"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {quickCheckMode && (
            <div className="text-xs text-[#0D6E4F] font-medium px-1">
              Đang ở chế độ gửi bài tự làm / kiểm tra ngắn (được cộng điểm và mở khóa lời giải).
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              dispatchAction(
                quickCheckMode
                  ? 'quick_check'
                  : activeConversation && activeConversation.messages.length > 0
                    ? 'attempt'
                    : 'question'
              );
            }}
            className="flex items-end gap-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleImagePick}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-w-[44px] min-h-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Tải ảnh bài tập"
              title="Tải ảnh bài tập"
            >
              <ImagePlus className="w-5 h-5" />
            </button>

            <textarea
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  dispatchAction(
                    quickCheckMode
                      ? 'quick_check'
                      : activeConversation && activeConversation.messages.length > 0
                        ? 'attempt'
                        : 'question'
                  );
                }
              }}
              placeholder={
                quickCheckMode
                  ? 'Nhập câu trả lời hoặc hướng giải bạn tự thử...'
                  : activeConversation && activeConversation.messages.length > 0
                    ? 'Nhập bước bạn tự làm hoặc câu hỏi tiếp theo...'
                    : 'Nhập đề bài hoặc tải ảnh bài tập lên...'
              }
              className="flex-1 min-h-[44px] max-h-28 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#0D6E4F]"
            />

            <button
              type="submit"
              disabled={sending}
              className="min-w-[44px] min-h-[44px] px-4 rounded-xl bg-[#0D6E4F] text-white font-semibold text-sm hover:bg-[#09553C] disabled:opacity-50 flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              aria-label="Gửi tin nhắn"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Gửi</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
