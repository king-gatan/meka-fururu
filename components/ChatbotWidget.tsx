'use client';

import { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  RefreshCw,
  Trash2,
  Database,
  ChevronDown,
  ChevronUp,
  Loader2,
  Square,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import MechaOwlIcon from '@/components/MechaOwlIcon';

type ToolLog = {
  name: string;
  args: Record<string, unknown>;
  summary: string;
};

type ChatMessage = {
  id: string;
  role: 'user' | 'model';
  text: string;
  toolLogs?: ToolLog[];
  routedDomains?: string[];
  isError?: boolean;
};

type PendingMap = Record<string, number>;

const SAMPLE_PROMPTS = [
  '이번 달 식비 총액과 자주 먹은 메뉴 TOP 5 같이 정리해줘',
  '이번 주 남은 플래너 일정과 진행 중인 프로젝트 작업 알려줘',
  '최근 한 달 체중 변화 추이랑 운동 횟수 요약해줘',
  '스터디 노트나 트러블슈팅에서 pgvector 관련 정리한 내용 찾아줘',
];

const DOMAIN_LABELS: Record<string, string> = {
  boardgame: '보드게임',
  boardgame_campaigns: '캠페인',
  restaurant: '식당',
  music: '음악',
  anime: '애니',
  game: '게임',
  meals: '식단',
  recipe: '레시피',
  fashion_items: '패션',
  body_metrics: '신체측정',
  symptom_logs: '증상일지',
  study_notes: '스터디',
  reviews: '리뷰',
  books: '독서',
  movies: '영화',
  project_troubleshooting_logs: '트러블슈팅',
  life_bugs: '생활버그',
  trips: '여행',
  memos: '메모',
  diaries: '일기',
};

export default function ChatbotWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});

  const [pendingByTable, setPendingByTable] = useState<PendingMap>({});
  const [totalPending, setTotalPending] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncLog, setSyncLog] = useState<string>('');
  const stopSyncRef = useRef(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  const fetchPendingStatus = async () => {
    try {
      const res = await fetch('/api/vector-sync');
      if (!res.ok) return;
      const data = await res.json();
      setPendingByTable(data.pendingByTable || {});
      setTotalPending(data.totalPending || 0);
    } catch {
      // ignore if vector-sync route is not set up yet
    }
  };

  useEffect(() => {
    fetchPendingStatus();
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchPendingStatus();
      setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending, isOpen]);

  const handleRunSync = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    stopSyncRef.current = false;
    setSyncLog('전체 도메인 PENDING 항목 확인 중...');

    let totalSyncedInRun = 0;
    let totalCleanedInRun = 0;

    try {
      while (!stopSyncRef.current) {
        const res = await fetch('/api/vector-sync', { method: 'POST' });
        const data = await res.json();

        if (res.status === 429 && data.rateLimited) {
          console.warn('Gemini 429 Detail:', data.detail);

          if (data.dailyExhausted) {
            setSyncLog(
              `중단됨: ${data.error} (오후 5시 KST 초기화 후 재시도 / 콘솔에서 상세 확인)`
            );
            break;
          }

          const waitSec = Number(data.retryAfterSec) || 65;
          for (let sec = waitSec; sec > 0; sec--) {
            if (stopSyncRef.current) break;
            setSyncLog(`분당 한도 도달 — ${sec}초 후 재시도...`);
            await new Promise((r) => setTimeout(r, 1000));
          }
          continue;
        }

        if (!res.ok) {
          setSyncLog(`동기화 오류: ${data.error || '알 수 없는 오류'}`);
          break;
        }

        setPendingByTable(data.pendingByTable || {});
        setTotalPending(data.totalPending || 0);
        totalSyncedInRun += data.syncedCount || 0;
        totalCleanedInRun += data.cleanedTotal || 0;

        if (data.done || data.syncedCount === 0) {
          if (totalSyncedInRun > 0 || totalCleanedInRun > 0) {
            const parts: string[] = [];
            if (totalSyncedInRun > 0) parts.push(`${totalSyncedInRun}건 반영`);
            if (totalCleanedInRun > 0) {
              parts.push(`오래된 벡터 ${totalCleanedInRun}건 정리`);
            }
            setSyncLog(`동기화 완료 (${parts.join(', ')})`);
          } else {
            setSyncLog('동기화할 PENDING 데이터가 없습니다.');
          }
          break;
        }

        const preview = (data.titlesPreview || []).join(', ');
        setSyncLog(
          `[${data.domainLabel}] ${data.syncedCount}건 완료${preview ? ` (${preview})` : ''} — 남음 ${data.totalPending}건`
        );
        await new Promise((r) => setTimeout(r, 1000));
      }

      if (stopSyncRef.current) {
        setSyncLog(`중단됨 (${totalSyncedInRun}건 반영 완료)`);
      }
    } catch (err: unknown) {
      setSyncLog(
        `네트워크 오류: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSend = async (overrideText?: string) => {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!overrideText) setInput('');
    setIsSending(true);

    try {
      const payloadMessages = nextMessages
        .filter((m) => !m.isError)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: payloadMessages }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'model',
            text: `오류가 발생했습니다: ${data.error || '서버 응답 실패'}`,
            isError: true,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `bot-${Date.now()}`,
            role: 'model',
            text: data.answer,
            toolLogs: data.toolLogs || [],
            routedDomains: data.routedDomains || [],
          },
        ]);
      }
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'model',
          text: `통신 오류: ${err instanceof Error ? err.message : String(err)}`,
          isError: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const pendingSummaryText = Object.entries(pendingByTable)
    .filter(([, cnt]) => cnt > 0)
    .map(([k, cnt]) => `${DOMAIN_LABELS[k] || k} ${cnt}`)
    .join(', ');

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {isOpen && (
        <div
          className={`mb-3 bg-[#f8f9fa] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden transition-all duration-200 ${
            isExpanded
              ? 'w-[calc(100vw-2.5rem)] sm:w-[640px] h-[78vh] max-h-[820px]'
              : 'w-[calc(100vw-2.5rem)] sm:w-[410px] h-[70vh] max-h-[620px]'
          }`}
        >
          {/* 헤더 */}
          <div className="bg-[#1e293b] text-white px-4 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <MechaOwlIcon className="w-7 h-7" />
              <div className="leading-tight">
                <div className="font-extrabold text-sm tracking-wide">
                  FURURU AI
                </div>
                <div className="text-[10px] text-sky-300 font-medium">
                  개인 라이프로그 · 통합 DB 어시스턴트
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMessages([])}
                disabled={messages.length === 0 || isSending}
                className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-40 cursor-pointer"
                title="대화 초기화"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                className="hidden sm:inline-flex p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                title={isExpanded ? '기본 크기' : '창 넓히기'}
              >
                {isExpanded ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                title="닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 벡터 동기화 상태 바 */}
          <div className="bg-white border-b border-slate-200 px-3.5 py-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div
                className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 min-w-0"
                title={pendingSummaryText || '동기화 대기 항목 없음'}
              >
                <Database className="w-3.5 h-3.5 text-[#156082] shrink-0" />
                <span className="shrink-0">벡터 대기:</span>
                <span
                  className={
                    totalPending > 0
                      ? 'text-amber-600 font-extrabold shrink-0'
                      : 'text-emerald-600 shrink-0'
                  }
                >
                  {totalPending}건
                </span>
                {totalPending > 0 && pendingSummaryText && (
                  <span className="text-[10px] text-slate-400 truncate max-w-[165px]">
                    ({pendingSummaryText})
                  </span>
                )}
              </div>

              {isSyncing ? (
                <button
                  type="button"
                  onClick={() => {
                    stopSyncRef.current = true;
                  }}
                  className="flex items-center gap-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold px-2.5 py-1 rounded cursor-pointer shrink-0"
                >
                  <Square className="w-3 h-3 fill-current" /> 중단
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRunSync}
                  className="flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-[11px] font-bold px-2.5 py-1 rounded cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3 h-3" /> 동기화
                </button>
              )}
            </div>
            {syncLog && (
              <div className="mt-1 text-[11px] font-semibold text-[#156082] flex items-center gap-1.5">
                {isSyncing && (
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                )}
                <span className="truncate">{syncLog}</span>
              </div>
            )}
          </div>

          {/* 메시지 영역 */}
          <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-3.5">
            {messages.length === 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 text-center shadow-sm">
                <MechaOwlIcon className="w-12 h-12 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-800 mb-1">
                  무엇을 도와드릴까요?
                </p>
                <p className="text-[11px] text-slate-500 mb-3">
                  가계부·일정·프로젝트·식단·건강·독서·여행·취미 DB를 통합 조회합니다.
                </p>
                <div className="space-y-1.5 text-left">
                  {SAMPLE_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSend(prompt)}
                      className="w-full p-2 text-[11px] font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer text-left"
                    >
                      &ldquo;{prompt}&rdquo;
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isLogExpanded = Boolean(expandedLogs[msg.id]);
              const hasDebugInfo =
                !isUser &&
                ((msg.toolLogs && msg.toolLogs.length > 0) ||
                  (msg.routedDomains && msg.routedDomains.length > 0));

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap shadow-sm ${
                      isUser
                        ? 'bg-[#156082] text-white font-medium'
                        : msg.isError
                        ? 'bg-rose-50 text-rose-700 border border-rose-200 font-semibold'
                        : 'bg-white text-slate-800 border border-slate-200'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {hasDebugInfo && (
                    <div className="mt-1 max-w-[88%] w-full">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedLogs((prev) => ({
                            ...prev,
                            [msg.id]: !prev[msg.id],
                          }))
                        }
                        className="flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-[#156082] cursor-pointer"
                      >
                        {isLogExpanded ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                        DB 도구 로그 ({msg.toolLogs?.length || 0}건)
                      </button>

                      {isLogExpanded && (
                        <div className="mt-1 space-y-2 bg-slate-900 text-slate-100 rounded-lg p-2.5 text-[11px] font-mono overflow-x-auto">
                          {msg.routedDomains && msg.routedDomains.length > 0 && (
                            <div className="text-emerald-300 font-bold border-b border-slate-700 pb-1.5">
                              [라우팅 도메인] {msg.routedDomains.join(' · ')}
                            </div>
                          )}
                          {(msg.toolLogs || []).map((log, idx) => (
                            <div
                              key={idx}
                              className="border-b border-slate-700 last:border-0 pb-1.5 last:pb-0"
                            >
                              <div className="text-sky-400 font-bold mb-0.5">
                                [{idx + 1}] {log.name} — {log.summary}
                              </div>
                              <pre className="text-slate-300 whitespace-pre-wrap break-all">
                                {log.name === 'execute_readonly_sql'
                                  ? String(log.args.sql_query || '')
                                  : JSON.stringify(log.args, null, 2)}
                              </pre>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {isSending && (
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#156082]" />
                DB 조회 및 답변 생성 중...
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* 입력 바 */}
          <div className="bg-white border-t border-slate-200 p-2.5 flex items-end gap-2 shrink-0">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="질문 입력... (Enter 전송)"
              disabled={isSending}
              className="flex-1 resize-none border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#156082] focus:ring-2 focus:ring-[#156082]/20"
            />
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={!input.trim() || isSending}
              className="h-[34px] px-3 bg-[#156082] hover:bg-[#0f4863] disabled:opacity-40 text-white font-bold rounded-xl flex items-center justify-center cursor-pointer shrink-0"
              aria-label="전송"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 우측 하단 플로팅 버튼 */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative w-14 h-14 rounded-full bg-[#156082] hover:bg-[#0f4863] text-white shadow-lg hover:shadow-xl flex items-center justify-center transition-all cursor-pointer active:scale-95 ring-2 ring-white"
        aria-label={isOpen ? '챗봇 닫기' : '챗봇 열기'}
      >
        {isOpen ? (
          <X className="w-6 h-6" />
        ) : (
          <MechaOwlIcon className="w-9 h-9" />
        )}
        {!isOpen && totalPending > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center shadow">
            {totalPending > 99 ? '99+' : totalPending}
          </span>
        )}
      </button>
    </div>
  );
}