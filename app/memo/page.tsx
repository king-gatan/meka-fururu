'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { Gaegu } from 'next/font/google';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Pin,
  Sparkles,
  Check,
  X,
  Tag,
  Loader2,
  AlertCircle,
  Save,
  RotateCcw,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import MechaOwlIcon from '@/components/MechaOwlIcon';

const memoHandwriting = Gaegu({
  subsets: ['latin'],
  weight: ['400', '700'],
  display: 'swap',
});

type MemoColor = 'YELLOW' | 'ORANGE' | 'LIGHT_GREEN' | 'LIGHT_BLUE' | 'PINK';

type MemoItem = {
  id: string;
  content: string;
  tags: string[];
  color: MemoColor;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  /** 메모 추가 직후 아직 DB에 내용 저장 전인 상태 */
  isDraft?: boolean;
};

type BoardPlacement = {
  order: number;
  offsetX: number;
  offsetY: number;
  rotate: number;
  pinTilt: number;
};

const COLOR_STYLES: Record<
  MemoColor,
  {
    label: string;
    paperBg: string;
    foldBg: string;
    border: string;
    dotBg: string;
    tagBg: string;
    pinColor: string;
  }
> = {
  YELLOW: {
    label: '노랑',
    paperBg: 'bg-[#fef3a1]',
    foldBg: 'bg-[#ebd96b]',
    border: 'border-[#e6d263]',
    dotBg: 'bg-[#facc15]',
    tagBg: 'bg-[#f5df66]/80 text-[#713f12]',
    pinColor: '#dc2626',
  },
  ORANGE: {
    label: '주황',
    paperBg: 'bg-[#ffd8a8]',
    foldBg: 'bg-[#f3b97a]',
    border: 'border-[#eeb576]',
    dotBg: 'bg-[#fb923c]',
    tagBg: 'bg-[#fdbb74]/80 text-[#7c2d12]',
    pinColor: '#ea580c',
  },
  LIGHT_GREEN: {
    label: '연두',
    paperBg: 'bg-[#ccf5be]',
    foldBg: 'bg-[#a6e095]',
    border: 'border-[#a5db96]',
    dotBg: 'bg-[#4ade80]',
    tagBg: 'bg-[#9ae688]/80 text-[#14532d]',
    pinColor: '#16a34a',
  },
  LIGHT_BLUE: {
    label: '하늘',
    paperBg: 'bg-[#c4e8ff]',
    foldBg: 'bg-[#99cef2]',
    border: 'border-[#96c9ec]',
    dotBg: 'bg-[#38bdf8]',
    tagBg: 'bg-[#8fd0fb]/80 text-[#0c4a6e]',
    pinColor: '#2563eb',
  },
  PINK: {
    label: '분홍',
    paperBg: 'bg-[#ffd1e3]',
    foldBg: 'bg-[#f0a8c5]',
    border: 'border-[#eba4c0]',
    dotBg: 'bg-[#f472b6]',
    tagBg: 'bg-[#f8acc9]/80 text-[#831843]',
    pinColor: '#db2777',
  },
};

const COLOR_KEYS: MemoColor[] = ['YELLOW', 'ORANGE', 'LIGHT_GREEN', 'LIGHT_BLUE', 'PINK'];

/**
 * 본문에서 #태그를 추출하고, 본문(content)에서는 #태그와 태그만 있던 빈 줄을 깔끔하게 제거
 */
function parseContentAndTags(rawText: string): {
  cleanContent: string;
  extractedTags: string[];
} {
  const tagSet = new Set<string>();
  const lines = rawText.split('\n');
  const cleanedLines: string[] = [];

  for (const line of lines) {
    let hadTag = false;
    const withoutTags = line.replace(
      /(^|\s)#([가-힣a-zA-Z0-9_-]+)/g,
      (_match, prefix: string, tag: string) => {
        if (tag) tagSet.add(tag);
        hadTag = true;
        return prefix;
      }
    );

    const normalized = hadTag
      ? withoutTags.replace(/[ \t]{2,}/g, ' ').trim()
      : line;

    // #태그만 적혀 있던 줄은 통째로 제거해 불필요한 공백 줄 방지
    if (hadTag && normalized === '') {
      continue;
    }
    cleanedLines.push(normalized);
  }

  // 마지막에 남은 빈 줄 정리
  while (cleanedLines.length > 0 && cleanedLines[cleanedLines.length - 1].trim() === '') {
    cleanedLines.pop();
  }

  return {
    cleanContent: cleanedLines.join('\n'),
    extractedTags: Array.from(tagSet),
  };
}

/** 날짜 포맷 (YY.MM.DD HH:mm) */
function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yy}.${mm}.${dd} ${hh}:${min}`;
}

/** 포스트잇 1장의 랜덤 위치/기울기 생성 (클라이언트 효과/이벤트 전용) */
function createRandomPlacement(order: number): BoardPlacement {
  return {
    order,
    offsetX: Math.round((Math.random() - 0.5) * 28),
    offsetY: Math.round((Math.random() - 0.5) * 24),
    rotate: Number(((Math.random() - 0.5) * 8.4).toFixed(2)),
    pinTilt: Math.round((Math.random() - 0.5) * 16),
  };
}

/** Fisher-Yates 셔플로 매 방문마다 배치 순서 재구성 */
function buildRandomPlacements(items: MemoItem[]): Record<string, BoardPlacement> {
  const indices = items.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const map: Record<string, BoardPlacement> = {};
  items.forEach((item, idx) => {
    map[item.id] = createRandomPlacement(indices[idx]);
  });
  return map;
}

export default function MemoPage() {
  const [memos, setMemos] = useState<MemoItem[]>([]);
  const [placements, setPlacements] = useState<Record<string, BoardPlacement>>({});
  const [zIndexMap, setZIndexMap] = useState<Record<string, number>>({});
  const topZRef = useRef(10);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 포커스 / 편집 상태 (본문과 태그 분리 관리)
  const [activeMemoId, setActiveMemoId] = useState<string | null>(null);
  const [editingMemoId, setEditingMemoId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [isSavingId, setIsSavingId] = useState<string | null>(null);

  // 삭제 선택 모드 및 찢어지는 애니메이션 상태
  const [isDeleteMode, setIsDeleteMode] = useState(false);
  const [selectedForDelete, setSelectedForDelete] = useState<Set<string>>(new Set());
  const [tearingIds, setTearingIds] = useState<Set<string>>(new Set());
  const [isDeleting, setIsDeleting] = useState(false);

  // 색상/태그 필터
  const [colorFilter, setColorFilter] = useState<MemoColor | 'ALL'>('ALL');
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  // 1. 메모 목록 로드 + 방문 시마다 랜덤 위치 재구성
  const fetchMemos = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('memos')
      .select('id, content, tags, color, is_pinned, created_at, updated_at, deleted_at')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMsg(`메모 불러오기 실패: ${error.message}`);
      setIsLoading(false);
      return;
    }

    const loaded = ((data || []) as MemoItem[]).map((m) => ({
      ...m,
      tags: Array.isArray(m.tags) ? m.tags : [],
      isDraft: false,
    }));

    setMemos(loaded);
    setPlacements(buildRandomPlacements(loaded));
    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchMemos();
  }, [fetchMemos]);

  // 포스트잇을 맨 앞으로 끌어올리기
  const bringToFront = useCallback((id: string) => {
    topZRef.current += 1;
    setZIndexMap((prev) => ({ ...prev, [id]: topZRef.current }));
    setActiveMemoId(id);
  }, []);

  // 편집 모드 닫기 헬퍼
  const closeEditor = () => {
    setEditingMemoId(null);
    setEditDraft('');
    setEditTags([]);
    setTagInput('');
  };

  // 2. [메모 추가] 버튼: 빈 포스트잇 생성 (내용 입력 전까지 NEW 아이콘 표시)
  const handleAddMemo = () => {
    if (isDeleteMode) {
      setIsDeleteMode(false);
      setSelectedForDelete(new Set());
    }
    setColorFilter('ALL');
    setTagFilter(null);
    setErrorMsg('');

    const nowIso = new Date().toISOString();
    const newId = crypto.randomUUID();
    const newMemo: MemoItem = {
      id: newId,
      content: '',
      tags: [],
      color: 'YELLOW',
      is_pinned: false,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
      isDraft: true,
    };

    setMemos((prev) => [newMemo, ...prev]);
    setPlacements((prev) => ({
      ...prev,
      [newId]: createRandomPlacement(-1 - Object.keys(prev).length),
    }));
    bringToFront(newId);
    setToastMsg('새 포스트잇이 붙었습니다. 더블 클릭해 내용을 입력해 주세요.');
  };

  // 3. 포스트잇 단일 클릭
  const handleCardClick = (memo: MemoItem) => {
    if (tearingIds.has(memo.id)) return;

    if (isDeleteMode) {
      setSelectedForDelete((prev) => {
        const next = new Set(prev);
        if (next.has(memo.id)) next.delete(memo.id);
        else next.add(memo.id);
        return next;
      });
      return;
    }

    bringToFront(memo.id);
  };

  // 4. 포스트잇 더블 클릭 -> 인라인 편집 진입 (기존 본문에 남아 있던 #태그도 자동 분리)
  const handleCardDoubleClick = (memo: MemoItem) => {
    if (isDeleteMode || tearingIds.has(memo.id)) return;
    bringToFront(memo.id);

    const { cleanContent, extractedTags } = parseContentAndTags(memo.content);
    const mergedInitialTags = Array.from(new Set([...memo.tags, ...extractedTags]));

    setEditingMemoId(memo.id);
    setEditDraft(cleanContent);
    setEditTags(mergedInitialTags);
    setTagInput('');
  };

  // 편집 중 태그 입력창에서 태그 추가
  const handleAddTagFromInput = () => {
    const cleaned = tagInput
      .trim()
      .replace(/^#+/, '')
      .replace(/[^가-힣a-zA-Z0-9_-]/g, '');
    if (!cleaned) {
      setTagInput('');
      return;
    }
    setEditTags((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]));
    setTagInput('');
  };

  // 편집 중 특정 태그 삭제
  const handleRemoveEditTag = (targetTag: string) => {
    setEditTags((prev) => prev.filter((t) => t !== targetTag));
  };

  // 5. 메모 내용 UPSERT 저장 (#태그는 tags로 분리하고 content에서는 제거)
  const handleSaveMemo = async (memo: MemoItem) => {
    const { cleanContent, extractedTags } = parseContentAndTags(editDraft);
    const pendingTag = tagInput
      .trim()
      .replace(/^#+/, '')
      .replace(/[^가-힣a-zA-Z0-9_-]/g, '');

    const finalTags = Array.from(
      new Set([...editTags, ...extractedTags, ...(pendingTag ? [pendingTag] : [])])
    );

    // 새로 추가한 빈 메모에 본문도 태그도 없으면 NEW 상태 유지
    if (memo.isDraft && cleanContent.trim() === '' && finalTags.length === 0) {
      closeEditor();
      return;
    }

    const nowIso = new Date().toISOString();

    setIsSavingId(memo.id);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('memos')
      .upsert(
        {
          id: memo.id,
          content: cleanContent,
          tags: finalTags,
          color: memo.color,
          is_pinned: memo.is_pinned,
          created_at: memo.created_at,
          updated_at: nowIso,
          deleted_at: null,
        },
        { onConflict: 'id' }
      )
      .select('id, content, tags, color, is_pinned, created_at, updated_at, deleted_at')
      .single();

    setIsSavingId(null);

    if (error) {
      setErrorMsg(`메모 저장(UPSERT) 실패: ${error.message}`);
      return;
    }

    const saved = data as MemoItem;
    setMemos((prev) =>
      prev.map((m) =>
        m.id === memo.id
          ? {
              ...saved,
              tags: Array.isArray(saved.tags) ? saved.tags : finalTags,
              isDraft: false,
            }
          : m
      )
    );
    closeEditor();
    setToastMsg('메모가 저장되었습니다.');
  };

  // 6. 포스트잇 색상 변경 (카테고리별 분류)
  const handleColorChange = async (memo: MemoItem, nextColor: MemoColor) => {
    if (memo.color === nextColor) return;
    const nowIso = new Date().toISOString();

    setMemos((prev) =>
      prev.map((m) => (m.id === memo.id ? { ...m, color: nextColor, updated_at: nowIso } : m))
    );

    if (memo.isDraft) return;

    const { error } = await supabase
      .from('memos')
      .update({ color: nextColor, updated_at: nowIso })
      .eq('id', memo.id);

    if (error) {
      setErrorMsg(`색상 변경 실패: ${error.message}`);
      fetchMemos();
    }
  };

  // 7. 상단 고정(압정 핀) 토글
  const handleTogglePin = async (memo: MemoItem) => {
    const nextPinned = !memo.is_pinned;
    const nowIso = new Date().toISOString();

    setMemos((prev) =>
      prev.map((m) => (m.id === memo.id ? { ...m, is_pinned: nextPinned, updated_at: nowIso } : m))
    );

    if (memo.isDraft) return;

    const { error } = await supabase
      .from('memos')
      .update({ is_pinned: nextPinned, updated_at: nowIso })
      .eq('id', memo.id);

    if (error) {
      setErrorMsg(`고정 상태 변경 실패: ${error.message}`);
      fetchMemos();
    }
  };

  // 8. [메모 제거] 버튼: 1차 클릭(선택 모드 진입) -> 2차 클릭(찢어지는 애니메이션 후 삭제)
  const handleDeleteButtonClick = async () => {
    if (isDeleting) return;

    // 1단계: 삭제 모드 진입
    if (!isDeleteMode) {
      closeEditor();
      setIsDeleteMode(true);
      setSelectedForDelete(new Set());
      setToastMsg('제거할 포스트잇을 선택한 뒤 [메모 제거] 버튼을 다시 눌러주세요.');
      return;
    }

    // 선택 없이 다시 누르면 삭제 모드 해제
    if (selectedForDelete.size === 0) {
      setIsDeleteMode(false);
      setToastMsg('');
      return;
    }

    // 2단계: 선택된 메모들에 찢어지는 애니메이션 실행 후 DB 소프트 삭제
    const targetIds = Array.from(selectedForDelete);
    const targetMemos = memos.filter((m) => selectedForDelete.has(m.id));
    const persistedMemos = targetMemos.filter((m) => !m.isDraft);

    setIsDeleting(true);
    setErrorMsg('');
    setTearingIds(new Set(targetIds));

    // 클라이언트/서버 시계 오차로 chk_memos_deleted_after_created 위반 방지
    const maxCreatedMs = persistedMemos.reduce(
      (max, m) => Math.max(max, new Date(m.created_at).getTime()),
      0
    );
    const safeNowIso = new Date(Math.max(Date.now(), maxCreatedMs + 1000)).toISOString();

    const animWait = new Promise((resolve) => setTimeout(resolve, 680));
    const dbDeletePromise =
      persistedMemos.length > 0
        ? supabase
            .from('memos')
            .update({ deleted_at: safeNowIso, updated_at: safeNowIso })
            .in(
              'id',
              persistedMemos.map((m) => m.id)
            )
        : Promise.resolve({ error: null });

    const [, dbRes] = await Promise.all([animWait, dbDeletePromise]);

    if (dbRes.error) {
      setErrorMsg(`메모 제거 실패: ${dbRes.error.message}`);
      setTearingIds(new Set());
      setIsDeleting(false);
      return;
    }

    setMemos((prev) => prev.filter((m) => !selectedForDelete.has(m.id)));
    setSelectedForDelete(new Set());
    setTearingIds(new Set());
    setIsDeleteMode(false);
    setIsDeleting(false);
    setToastMsg(`${targetIds.length}개의 포스트잇을 게시판에서 떼어냈습니다.`);
  };

  // 전체 사용 중인 #태그 목록 집계
  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    memos.forEach((m) => {
      m.tags.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1));
    });
    return Array.from(counts.entries()).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')
    );
  }, [memos]);

  // 필터링 + 고정(is_pinned) 우선 + 랜덤 슬롯 순서 정렬
  const displayedMemos = useMemo(() => {
    return memos
      .filter((m) => {
        if (colorFilter !== 'ALL' && m.color !== colorFilter) return false;
        if (tagFilter && !m.tags.includes(tagFilter)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.isDraft !== b.isDraft) return a.isDraft ? -1 : 1;
        if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
        const orderA = placements[a.id]?.order ?? 0;
        const orderB = placements[b.id]?.order ?? 0;
        return orderA - orderB;
      });
  }, [memos, colorFilter, tagFilter, placements]);

  // 편집 중인 본문에서 새로 감지된 #태그 미리보기 (저장 시 본문에서 제거되고 태그로 이동)
  const draftPendingTags = useMemo(() => {
    if (!editingMemoId) return [];
    const { extractedTags } = parseContentAndTags(editDraft);
    return extractedTags.filter((t) => !editTags.includes(t));
  }, [editingMemoId, editDraft, editTags]);

  return (
    <main className="min-h-screen bg-[#f4f1ea] px-4 sm:px-8 py-7">
      {/* 코르크 질감 & 포스트잇 찢어짐 애니메이션 스타일 */}
      <style>{`
        .corkboard-surface {
          background-color: #c2935b;
          background-image:
            radial-gradient(rgba(82, 48, 17, 0.24) 1px, transparent 0),
            radial-gradient(rgba(255, 232, 194, 0.28) 1px, transparent 0),
            radial-gradient(rgba(110, 68, 28, 0.16) 1.5px, transparent 0),
            linear-gradient(135deg, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.08) 100%);
          background-size: 16px 16px, 22px 22px, 31px 31px, 100% 100%;
          background-position: 0 0, 7px 9px, 13px 4px, 0 0;
        }
        .wood-frame {
          background: linear-gradient(145deg, #d7b180 0%, #b88751 45%, #9e6e3c 100%);
          box-shadow:
            0 18px 40px rgba(38, 24, 10, 0.24),
            inset 0 2px 3px rgba(255, 244, 224, 0.55),
            inset 0 -3px 5px rgba(74, 44, 18, 0.45);
        }
        @keyframes postitRipOff {
          0% {
            transform: translate(0, 0) rotate(0deg) scale(1);
            opacity: 1;
            clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%);
          }
          22% {
            transform: translate(6px, -6px) rotate(-6deg) skewY(-3deg) scale(1.03);
            opacity: 1;
            clip-path: polygon(
              0 10%, 12% 4%, 24% 12%, 37% 5%, 50% 11%, 63% 4%, 76% 12%, 88% 5%, 100% 11%,
              100% 100%, 0 100%
            );
          }
          58% {
            transform: translate(28px, 46px) rotate(18deg) skewX(-8deg) scale(0.92);
            opacity: 0.85;
            clip-path: polygon(
              0 14%, 12% 7%, 24% 15%, 37% 8%, 50% 14%, 63% 7%, 76% 15%, 88% 8%, 100% 14%,
              100% 100%, 0 100%
            );
          }
          100% {
            transform: translate(64px, 170px) rotate(42deg) skewX(-14deg) scale(0.62);
            opacity: 0;
            clip-path: polygon(
              0 16%, 12% 9%, 24% 17%, 37% 10%, 50% 16%, 63% 9%, 76% 17%, 88% 10%, 100% 16%,
              100% 100%, 0 100%
            );
          }
        }
        .animate-postit-rip {
          animation: postitRipOff 0.68s cubic-bezier(0.32, 0.08, 0.24, 1) forwards;
          pointer-events: none;
        }
      `}</style>

      <div className="max-w-[1380px] mx-auto">
        {/* 상단 헤더 */}
        <header className="grid grid-cols-3 items-center mb-6">
          <Link
            href="/"
            className="justify-self-start inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <div className="flex items-center justify-center gap-2.5">
            <MechaOwlIcon className="w-8 h-8" />
            <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
              메모
            </h1>
          </div>

          <div className="justify-self-end text-xs font-bold text-slate-500">
            활성 메모 {memos.length}건
          </div>
        </header>

        {/* 상단 액션 바: [메모 추가] [메모 제거] + 색상/태그 분류 필터 */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAddMemo}
              disabled={isDeleting}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm disabled:opacity-40 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 메모 추가
            </button>

            <button
              type="button"
              onClick={handleDeleteButtonClick}
              disabled={isDeleting || memos.length === 0}
              className={`flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold rounded-xl shadow-sm disabled:opacity-40 cursor-pointer transition-all ${
                isDeleteMode
                  ? selectedForDelete.size > 0
                    ? 'bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-300'
                    : 'bg-rose-100 text-rose-700 border border-rose-300'
                  : 'bg-[#1b4d5c] hover:bg-[#133844] text-white'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              {isDeleteMode
                ? selectedForDelete.size > 0
                  ? `메모 제거 (${selectedForDelete.size}건)`
                  : '메모 제거 (선택 대기)'
                : '메모 제거'}
            </button>

            {isDeleteMode && (
              <button
                type="button"
                onClick={() => {
                  setIsDeleteMode(false);
                  setSelectedForDelete(new Set());
                  setToastMsg('');
                }}
                className="flex items-center gap-1 px-3 py-2 text-xs font-extrabold rounded-xl bg-white border border-slate-300 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> 취소
              </button>
            )}
          </div>

          {/* 우측 색상 분류 필터 */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-xs">
              <button
                type="button"
                onClick={() => setColorFilter('ALL')}
                className={`px-2 py-0.5 text-[11px] font-extrabold rounded-lg cursor-pointer transition-colors ${
                  colorFilter === 'ALL'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                전체
              </button>
              {COLOR_KEYS.map((colorKey) => {
                const st = COLOR_STYLES[colorKey];
                const isSelected = colorFilter === colorKey;
                return (
                  <button
                    key={colorKey}
                    type="button"
                    onClick={() =>
                      setColorFilter((prev) => (prev === colorKey ? 'ALL' : colorKey))
                    }
                    className={`w-5 h-5 rounded-full ${st.dotBg} border border-black/15 cursor-pointer transition-transform ${
                      isSelected ? 'scale-125 ring-2 ring-slate-800 ring-offset-1' : 'hover:scale-110'
                    }`}
                    title={`${st.label} 포스트잇만 보기`}
                    aria-label={`${st.label} 필터`}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setPlacements(buildRandomPlacements(memos))}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-white/90 hover:bg-white border border-slate-200 text-slate-600 rounded-xl shadow-xs cursor-pointer"
              title="포스트잇 위치 다시 섞기"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 재배치
            </button>
          </div>
        </div>

        {/* #태그 필터 바 */}
        {allTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mb-4">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-slate-500 mr-1">
              <Tag className="w-3.5 h-3.5" /> 태그:
            </span>
            {tagFilter && (
              <button
                type="button"
                onClick={() => setTagFilter(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-slate-800 text-white cursor-pointer"
              >
                전체 보기 <X className="w-3 h-3" />
              </button>
            )}
            {allTags.map(([tag, count]) => (
              <button
                key={tag}
                type="button"
                onClick={() => setTagFilter((prev) => (prev === tag ? null : tag))}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                  tagFilter === tag
                    ? 'bg-[#1b4d5c] text-white border-[#1b4d5c]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#1b4d5c]'
                }`}
              >
                #{tag} <span className="opacity-65">({count})</span>
              </button>
            ))}
          </div>
        )}

        {/* 상태 안내 배너 */}
        {isDeleteMode && (
          <div className="mb-3 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-extrabold flex items-center justify-between">
            <span>
              제거 모드: 떼어낼 포스트잇을 클릭해 선택한 뒤, 상단의 [메모 제거] 버튼을 다시 누르면 게시판에서 뜯겨 제거됩니다.
            </span>
            <span className="shrink-0 ml-3">{selectedForDelete.size}개 선택됨</span>
          </div>
        )}

        {errorMsg && (
          <div className="mb-3 flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-3 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {toastMsg && !errorMsg && (
          <div className="mb-3 flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold px-4 py-2 rounded-xl">
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="cursor-pointer opacity-60 hover:opacity-100"
            >
              닫기
            </button>
          </div>
        )}

        {/* 코르크 게시판 (원목 프레임 + 상단 걸이 고리) */}
        <section className="relative pt-2">
          <div className="pointer-events-none flex justify-between px-16 sm:px-28 -mb-2 relative z-10">
            <div className="w-6 h-3.5 rounded-t-full border-2 border-slate-500 bg-slate-300/70 shadow-xs" />
            <div className="w-6 h-3.5 rounded-t-full border-2 border-slate-500 bg-slate-300/70 shadow-xs" />
          </div>

          <div className="wood-frame rounded-2xl p-3.5 sm:p-5">
            <div className="corkboard-surface relative min-h-[640px] rounded-lg shadow-[inset_0_4px_18px_rgba(45,25,8,0.45)] p-6 sm:p-10 overflow-x-hidden">
              {isLoading ? (
                <div className="h-[520px] flex items-center justify-center gap-2 text-white font-extrabold text-sm drop-shadow">
                  <Loader2 className="w-5 h-5 animate-spin" /> 게시판 메모를 불러오는 중...
                </div>
              ) : displayedMemos.length === 0 ? (
                <div className="h-[520px] flex flex-col items-center justify-center text-center">
                  <div className="bg-[#fef3a1] border border-[#e6d263] shadow-lg px-7 py-6 rounded-sm -rotate-2 max-w-xs">
                    <p
                      className={`${memoHandwriting.className} text-xl font-bold text-slate-800 mb-1`}
                    >
                      {memos.length === 0
                        ? '게시판이 비어 있어요'
                        : '선택한 필터에 맞는 메모가 없어요'}
                    </p>
                    <p className="text-xs text-slate-600">
                      좌측 상단의 <strong>[메모 추가]</strong> 버튼으로 새 포스트잇을 붙여보세요.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-10 items-start">
                  {displayedMemos.map((memo) => {
                    const style = COLOR_STYLES[memo.color] || COLOR_STYLES.YELLOW;
                    const placement = placements[memo.id] || {
                      order: 0,
                      offsetX: 0,
                      offsetY: 0,
                      rotate: 0,
                      pinTilt: 0,
                    };
                    const isEditing = editingMemoId === memo.id;
                    const isSelectedDelete = selectedForDelete.has(memo.id);
                    const isTearing = tearingIds.has(memo.id);
                    const isActive = activeMemoId === memo.id;
                    const showNewBadge = Boolean(
                      memo.isDraft && memo.content.trim() === '' && memo.tags.length === 0
                    );

                    const cardTransform = isEditing
                      ? 'translate(0px, 0px) rotate(0deg) scale(1.05)'
                      : `translate(${placement.offsetX}px, ${placement.offsetY}px) rotate(${placement.rotate}deg)`;

                    const cardZIndex = isEditing
                      ? 50
                      : isTearing
                      ? 45
                      : zIndexMap[memo.id] || (isActive ? 20 : 1);

                    return (
                      <div
                        key={memo.id}
                        className="relative flex justify-center"
                        style={{ zIndex: cardZIndex }}
                      >
                        {/* 뜯어질 때 압정에 살짝 남아있는 찢어진 종이 조각 연출 */}
                        {isTearing && (
                          <div
                            className={`absolute top-0 w-[240px] h-7 ${style.paperBg} shadow-sm z-20`}
                            style={{
                              transform: `translate(${placement.offsetX}px, ${placement.offsetY}px) rotate(${placement.rotate}deg)`,
                              clipPath:
                                'polygon(0 0, 100% 0, 100% 58%, 88% 35%, 76% 70%, 63% 32%, 50% 66%, 37% 34%, 24% 72%, 12% 38%, 0 64%)',
                            }}
                          />
                        )}

                        {/* 포스트잇 본체 */}
                        <article
                          onClick={() => handleCardClick(memo)}
                          onDoubleClick={() => handleCardDoubleClick(memo)}
                          style={{
                            transform: isTearing ? undefined : cardTransform,
                          }}
                          className={`group relative w-full max-w-[270px] min-h-[245px] ${
                            style.paperBg
                          } border ${style.border} rounded-[2px] px-4 pt-6 pb-3 flex flex-col justify-between select-none transition-all duration-200 ${
                            isTearing
                              ? 'animate-postit-rip'
                              : isDeleteMode
                              ? isSelectedDelete
                                ? 'cursor-pointer ring-4 ring-rose-500 shadow-2xl scale-[1.02]'
                                : 'cursor-pointer opacity-90 hover:opacity-100 hover:ring-2 hover:ring-rose-300 shadow-[4px_8px_16px_rgba(32,18,6,0.28)]'
                              : isEditing
                              ? 'shadow-[0_22px_45px_rgba(20,12,4,0.42)] ring-2 ring-[#1b4d5c]'
                              : 'cursor-pointer shadow-[4px_9px_16px_rgba(32,18,6,0.3)] hover:shadow-[6px_14px_22px_rgba(32,18,6,0.38)]'
                          }`}
                        >
                          {/* 상단 중앙 압정(Pushpin) — 클릭 시 상단 고정 토글 */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!isDeleteMode) handleTogglePin(memo);
                            }}
                            title={memo.is_pinned ? '상단 고정 해제' : '게시판 상단에 고정'}
                            className="absolute -top-3 left-1/2 -translate-x-1/2 z-30 w-7 h-7 flex items-center justify-center cursor-pointer group/pin"
                            style={{ transform: `translateX(-50%) rotate(${placement.pinTilt}deg)` }}
                          >
                            <span
                              className={`w-4 h-4 rounded-full shadow-[0_3px_5px_rgba(0,0,0,0.45)] border border-white/50 flex items-center justify-center transition-transform group-hover/pin:scale-125 ${
                                memo.is_pinned ? 'ring-2 ring-amber-300 scale-110' : ''
                              }`}
                              style={{
                                background: memo.is_pinned
                                  ? 'radial-gradient(circle at 35% 30%, #fef08a, #dc2626 70%)'
                                  : `radial-gradient(circle at 35% 30%, #ffffff, ${style.pinColor} 70%)`,
                              }}
                            >
                              {memo.is_pinned && <Pin className="w-2.5 h-2.5 text-white" />}
                            </span>
                          </button>

                          {/* NEW 아이콘 (빈 메모 추가 후 데이터 입력 전까지 표시) */}
                          {showNewBadge && !isEditing && (
                            <span className="absolute -top-2.5 -left-2.5 z-30 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black tracking-wider shadow-md animate-pulse">
                              <Sparkles className="w-3 h-3" /> NEW
                            </span>
                          )}

                          {/* 삭제 모드 체크 표시 */}
                          {isDeleteMode && (
                            <span
                              className={`absolute top-2.5 right-2.5 z-30 w-6 h-6 rounded-full flex items-center justify-center border-2 transition-colors ${
                                isSelectedDelete
                                  ? 'bg-rose-600 border-rose-700 text-white'
                                  : 'bg-white/80 border-slate-400 text-transparent'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" strokeWidth={3} />
                            </span>
                          )}

                          {/* 포스트잇 상단 색상 선택 팔레트 */}
                          {!isDeleteMode && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={`flex items-center justify-between mb-2 transition-opacity ${
                                isEditing || isActive || showNewBadge
                                  ? 'opacity-100'
                                  : 'opacity-40 group-hover:opacity-100'
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                {COLOR_KEYS.map((cKey) => (
                                  <button
                                    key={cKey}
                                    type="button"
                                    onClick={() => handleColorChange(memo, cKey)}
                                    className={`w-3.5 h-3.5 rounded-full ${COLOR_STYLES[cKey].dotBg} border border-black/20 cursor-pointer transition-transform ${
                                      memo.color === cKey
                                        ? 'scale-125 ring-1 ring-slate-800 ring-offset-1'
                                        : 'hover:scale-110'
                                    }`}
                                    title={`색상: ${COLOR_STYLES[cKey].label}`}
                                  />
                                ))}
                              </div>

                              {memo.is_pinned && (
                                <span className="text-[10px] font-extrabold text-rose-700/80">
                                  고정됨
                                </span>
                              )}
                            </div>
                          )}

                          {/* 포스트잇 본문 영역 (보기 vs 더블클릭 편집) */}
                          {isEditing ? (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              onDoubleClick={(e) => e.stopPropagation()}
                              className="flex-1 flex flex-col gap-2"
                            >
                              <textarea
                                autoFocus
                                rows={5}
                                value={editDraft}
                                onChange={(e) => setEditDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveMemo(memo);
                                  }
                                  if (e.key === 'Escape') {
                                    e.preventDefault();
                                    closeEditor();
                                  }
                                }}
                                placeholder="메모 내용을 입력하세요...&#10;(#태그 입력 시 저장할 때 하단 태그로 자동 분리)"
                                className={`${memoHandwriting.className} w-full flex-1 resize-none bg-white/70 border border-black/15 rounded-md p-2 text-[19px] leading-[1.35] text-slate-900 outline-none focus:bg-white/95 focus:border-[#1b4d5c] select-text`}
                              />

                              {/* 편집 중 태그 관리 영역 (기존 태그 삭제 + 본문 #태그 미리보기 + 직접 추가) */}
                              <div className="space-y-1.5">
                                {(editTags.length > 0 || draftPendingTags.length > 0) && (
                                  <div className="flex flex-wrap gap-1">
                                    {editTags.map((tag) => (
                                      <span
                                        key={tag}
                                        className={`inline-flex items-center gap-0.5 text-[10px] font-extrabold pl-1.5 pr-1 py-0.5 rounded ${style.tagBg}`}
                                      >
                                        #{tag}
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveEditTag(tag)}
                                          className="hover:text-rose-700 cursor-pointer"
                                          title="태그 제거"
                                        >
                                          <X className="w-2.5 h-2.5" />
                                        </button>
                                      </span>
                                    ))}
                                    {draftPendingTags.map((tag) => (
                                      <span
                                        key={`pending-${tag}`}
                                        className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/70 text-[#156082] border border-dashed border-[#156082]/50"
                                        title="저장 시 본문에서 제거되고 태그로 이동됩니다"
                                      >
                                        +#{tag}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <div className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={tagInput}
                                    onChange={(e) => setTagInput(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                        e.preventDefault();
                                        handleAddTagFromInput();
                                      }
                                    }}
                                    placeholder="#태그 추가 (Enter)"
                                    className="flex-1 min-w-0 bg-white/75 border border-black/15 rounded px-2 py-1 text-[11px] text-slate-800 outline-none focus:bg-white focus:border-[#1b4d5c] select-text"
                                  />
                                  <button
                                    type="button"
                                    onClick={handleAddTagFromInput}
                                    className="px-2 py-1 text-[10px] font-extrabold rounded bg-black/10 hover:bg-black/15 text-slate-700 cursor-pointer shrink-0"
                                  >
                                    추가
                                  </button>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-1.5 pt-1">
                                <span className="text-[10px] text-slate-600 font-semibold">
                                  Ctrl+Enter 저장
                                </span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={closeEditor}
                                    className="px-2 py-1 text-[11px] font-bold rounded bg-black/10 hover:bg-black/15 text-slate-700 cursor-pointer"
                                  >
                                    취소
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSavingId === memo.id}
                                    onClick={() => handleSaveMemo(memo)}
                                    className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-extrabold rounded bg-[#1b4d5c] hover:bg-[#133844] text-white disabled:opacity-50 cursor-pointer"
                                  >
                                    {isSavingId === memo.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Save className="w-3 h-3" />
                                    )}
                                    저장
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex-1 flex flex-col justify-between">
                              <div
                                className={`${memoHandwriting.className} text-[20px] leading-[1.4] text-slate-900 whitespace-pre-wrap break-words min-h-[115px]`}
                              >
                                {memo.content.trim() ? (
                                  memo.content
                                ) : (
                                  <p className="text-[17px] text-slate-500/80 pt-3">
                                    더블 클릭하여 메모를 작성하세요...
                                    <br />
                                    <span className="text-[15px]">
                                      (#태그 입력 시 하단 태그로 자동 분리)
                                    </span>
                                  </p>
                                )}
                              </div>

                              {/* 태그 칩 영역 */}
                              {memo.tags.length > 0 && (
                                <div className="mt-2.5 flex flex-wrap gap-1">
                                  {memo.tags.map((tag) => (
                                    <button
                                      key={tag}
                                      type="button"
                                      onClick={(e) => {
                                        if (isDeleteMode) return;
                                        e.stopPropagation();
                                        setTagFilter((prev) => (prev === tag ? null : tag));
                                      }}
                                      className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded cursor-pointer transition-opacity hover:opacity-80 ${style.tagBg}`}
                                    >
                                      #{tag}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* 하단 최초 생성일 / 마지막 수정일 */}
                          <footer className="mt-3 pt-2 border-t border-black/10 flex items-center justify-between text-[10px] font-semibold text-slate-600/85">
                            <span>작성 {formatShortDate(memo.created_at)}</span>
                            <span>수정 {formatShortDate(memo.updated_at)}</span>
                          </footer>

                          {/* 우측 하단 살짝 접힌 포스트잇 모서리 효과 */}
                          <div
                            className={`pointer-events-none absolute bottom-0 right-0 w-5 h-5 ${style.foldBg}`}
                            style={{
                              clipPath: 'polygon(100% 0, 0 100%, 100% 100%)',
                              filter: 'brightness(0.95)',
                            }}
                          />
                        </article>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}