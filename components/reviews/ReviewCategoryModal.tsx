'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  FolderCog,
  ArrowUp,
  ArrowDown,
  RotateCcw,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type ReviewCategoryItem,
  makeSafeDeletedAt,
} from '@/lib/reviewTypes';

type Props = {
  categories: ReviewCategoryItem[];
  reviewCountByCategory: Map<string, number>;
  onClose: () => void;
  onChanged: (message: string) => void;
};

function getNextSortOrder(list: ReviewCategoryItem[]): number {
  return list.length > 0
    ? Math.max(...list.map((c) => c.sort_order)) + 1
    : 1;
}

export default function ReviewCategoryModal({
  categories,
  reviewCountByCategory,
  onClose,
  onChanged,
}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [sortOrder, setSortOrder] = useState(() =>
    String(getNextSortOrder(categories))
  );
  const [isActive, setIsActive] = useState(true);
  const [tocItems, setTocItems] = useState<string[]>(['']);

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedId) || null,
    [categories, selectedId]
  );

  const loadIntoForm = (
    cat: ReviewCategoryItem | null,
    overrideNextOrder?: number
  ) => {
    setErrorMsg('');
    if (!cat) {
      setSelectedId(null);
      setName('');
      const nextOrder = overrideNextOrder ?? getNextSortOrder(categories);
      setSortOrder(String(nextOrder));
      setIsActive(true);
      setTocItems(['']);
      return;
    }

    setSelectedId(cat.id);
    setName(cat.name);
    setSortOrder(String(cat.sort_order));
    setIsActive(cat.is_active);
    setTocItems(cat.default_toc.length > 0 ? [...cat.default_toc] : ['']);
  };

  const moveToc = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= tocItems.length) return;
    setTocItems((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = name.trim();
    if (!trimmedName) return setErrorMsg('분류명을 입력하세요.');

    const parsedOrder = parseInt(sortOrder || '0', 10);
    if (Number.isNaN(parsedOrder)) {
      return setErrorMsg('표시 순서는 숫자로 입력하세요.');
    }

    const cleanToc = tocItems.map((t) => t.trim()).filter(Boolean);

    const payload = {
      name: trimmedName,
      default_toc: cleanToc,
      sort_order: parsedOrder,
      is_active: isActive,
    };

    setIsSaving(true);
    const { error } = selectedCategory
      ? await supabase
          .from('review_categories')
          .update(payload)
          .eq('id', selectedCategory.id)
      : await supabase.from('review_categories').insert(payload);
    setIsSaving(false);

    if (error) {
      if (error.code === '23505') {
        setErrorMsg('이미 동일한 이름의 리뷰 분류가 존재합니다.');
      } else {
        setErrorMsg(`분류 저장 실패: ${error.message}`);
      }
      return;
    }

    const msg = selectedCategory
      ? `"${trimmedName}" 분류가 수정되었습니다.`
      : `"${trimmedName}" 분류가 등록되었습니다.`;

    if (!selectedCategory) {
      const nextOrder =
        Math.max(parsedOrder, ...categories.map((c) => c.sort_order)) + 1;
      loadIntoForm(null, nextOrder);
    }
    onChanged(msg);
  };

  const handleDelete = async () => {
    if (!selectedCategory) return;
    const linkedCount = reviewCountByCategory.get(selectedCategory.id) || 0;
    const warnMsg =
      linkedCount > 0
        ? `"${selectedCategory.name}" 분류에는 현재 ${linkedCount}개의 리뷰가 연결되어 있습니다.\n분류를 삭제하면 해당 리뷰들이 목록에서 함께 숨겨집니다. (리뷰를 유지하려면 '신규 작성 노출'만 해제하세요.)\n정말 삭제할까요?`
        : `"${selectedCategory.name}" 분류를 삭제할까요?`;

    if (!window.confirm(warnMsg)) return;

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('review_categories')
      .update({ deleted_at: makeSafeDeletedAt(selectedCategory.created_at) })
      .eq('id', selectedCategory.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`분류 삭제 실패: ${error.message}`);
      return;
    }

    const deletedName = selectedCategory.name;
    const remaining = categories.filter((c) => c.id !== selectedCategory.id);
    loadIntoForm(null, getNextSortOrder(remaining));
    onChanged(`"${deletedName}" 분류가 삭제되었습니다.`);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#fdfcf7] rounded-2xl shadow-2xl border border-slate-300 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* 헤더 */}
        <div className="bg-[#1e3a5f] text-white px-5 py-4 flex items-center justify-between shrink-0 border-b-2 border-rose-300">
          <div className="flex items-center gap-2">
            <FolderCog className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="text-base sm:text-lg font-black">
                리뷰 분류 · 기본 목차 관리
              </h2>
              <p className="text-[11px] text-sky-100/80 font-semibold">
                분류별 기본 목차 템플릿을 설정하면 새 리뷰 작성 시 섹션이 자동으로 채워집니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2단 레이아웃 */}
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 min-h-0 overflow-hidden">
          {/* 좌측: 분류 목록 */}
          <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col bg-[#f8f7f1] max-h-[34vh] md:max-h-none">
            <div className="px-3.5 py-3 border-b border-slate-200 flex items-center justify-between bg-white/80 shrink-0">
              <span className="text-xs font-extrabold text-slate-600">
                등록된 분류 ({categories.length}개)
              </span>
              <span className="text-[11px] font-semibold text-slate-400">
                항목 클릭 시 편집
              </span>
            </div>

            <div className="overflow-y-auto flex-1 p-2.5 space-y-1.5">
              {categories.length === 0 ? (
                <div className="py-12 text-center text-xs font-bold text-slate-400">
                  등록된 분류가 없습니다.
                  <br />
                  우측 폼에서 첫 분류를 추가하세요.
                </div>
              ) : (
                categories.map((cat) => {
                  const isSelected = cat.id === selectedId;
                  const revCount = reviewCountByCategory.get(cat.id) || 0;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => loadIntoForm(isSelected ? null : cat)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-sky-50 border-[#1e3a5f] ring-1 ring-[#1e3a5f]'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                      title={
                        isSelected
                          ? '다시 클릭하면 선택이 해제됩니다'
                          : '클릭하여 분류 편집'
                      }
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-black truncate ${
                            cat.is_active
                              ? 'text-slate-900'
                              : 'text-slate-400 line-through'
                          }`}
                        >
                          {cat.name}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-slate-400 shrink-0">
                          순서 {cat.sort_order} · 글 {revCount}
                        </span>
                      </div>

                      {cat.default_toc.length > 0 ? (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {cat.default_toc.slice(0, 4).map((t, i) => (
                            <span
                              key={i}
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200/80 text-amber-900"
                            >
                              {i + 1}. {t}
                            </span>
                          ))}
                          {cat.default_toc.length > 4 && (
                            <span className="text-[10px] font-bold text-slate-400">
                              +{cat.default_toc.length - 4}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="mt-1 text-[10px] italic text-slate-400">
                          기본 목차 없음
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* 우측: 분류 등록 / 편집 폼 */}
          <form
            onSubmit={handleSubmit}
            className="md:col-span-7 overflow-y-auto p-5 space-y-4 bg-white"
          >
            <div className="pb-2 border-b border-slate-100 flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-[#1e3a5f]">
                {selectedCategory
                  ? `"${selectedCategory.name}" 분류 편집`
                  : '새 리뷰 분류 등록'}
              </h3>

              {selectedCategory && (
                <button
                  type="button"
                  onClick={() => loadIntoForm(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-extrabold cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3 h-3" /> 신규 등록으로
                </button>
              )}
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-8">
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  분류명 (name) *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="예: 보드게임, PC/콘솔게임, 독서, 맛집"
                  required
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold focus:border-[#1e3a5f] outline-none"
                />
              </div>

              <div className="col-span-4">
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  표시 순서 (sort_order)
                </label>
                <input
                  type="number"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono font-bold text-center"
                />
              </div>
            </div>

            {/* 기본 목차 템플릿 리스트 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-slate-600">
                  기본 목차 템플릿 (default_toc)
                </label>
                <button
                  type="button"
                  onClick={() => setTocItems((prev) => [...prev, ''])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#1e3a5f] text-[11px] font-extrabold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> 목차 추가
                </button>
              </div>

              <div className="space-y-1.5">
                {tocItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <span className="w-6 text-center font-mono text-xs font-black text-slate-400 shrink-0">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={item}
                      onChange={(e) =>
                        setTocItems((prev) =>
                          prev.map((v, i) => (i === idx ? e.target.value : v))
                        )
                      }
                      placeholder="예: 게임 소개 및 규칙, 장점과 매력, 아쉬운 점, 총평"
                      className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold focus:border-[#1e3a5f] outline-none"
                    />
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveToc(idx, -1)}
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 cursor-pointer"
                      title="위로 이동"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === tocItems.length - 1}
                      onClick={() => moveToc(idx, 1)}
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 cursor-pointer"
                      title="아래로 이동"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setTocItems((prev) =>
                          prev.length > 1 ? prev.filter((_, i) => i !== idx) : ['']
                        )
                      }
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="항목 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 accent-[#1e3a5f]"
              />
              새 리뷰 작성 시 분류 선택 목록에 노출 (is_active)
            </label>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <div>
                {selectedCategory && (
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={handleDelete}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer disabled:opacity-50"
                  >
                    {isDeleting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    분류 삭제
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  닫기
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#1e3a5f] hover:bg-[#152b47] rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {selectedCategory ? '분류 수정 저장' : '분류 등록'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}