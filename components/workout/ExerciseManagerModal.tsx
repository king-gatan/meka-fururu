'use client';

import { useState, useMemo, useEffect } from 'react';
import {
  X,
  Search,
  Plus,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  Dumbbell,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type ExerciseItem,
  type ExerciseType,
  type BodyPartMajor,
  type ExerciseEquipment,
  type TrackingType,
  EXERCISE_TYPES,
  BODY_PART_MAJORS,
  EXERCISE_EQUIPMENTS,
  TRACKING_TYPES,
  BODY_PART_BADGE_CLASS,
  makeSafeDeletedAt,
} from '@/lib/workoutTypes';

type Props = {
  exercises: ExerciseItem[];
  onClose: () => void;
  onChanged: (message: string) => void;
};

export default function ExerciseManagerModal({
  exercises,
  onClose,
  onChanged,
}: Props) {
  const [searchText, setSearchText] = useState('');
  const [partFilter, setPartFilter] = useState<BodyPartMajor | 'ALL'>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // 입력 폼 상태
  const [name, setName] = useState('');
  const [exerciseType, setExerciseType] = useState<ExerciseType>('웨이트');
  const [bodyPartMajor, setBodyPartMajor] = useState<BodyPartMajor>('등');
  const [bodyPartMinorText, setBodyPartMinorText] = useState('');
  const [equipment, setEquipment] = useState<ExerciseEquipment>('머신');
  const [trackingType, setTrackingType] = useState<TrackingType>('중량·횟수');
  const [memo, setMemo] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [isActive, setIsActive] = useState(true);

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

  const selectedExercise = useMemo(
    () => exercises.find((e) => e.id === selectedId) || null,
    [exercises, selectedId]
  );

  const loadIntoForm = (ex: ExerciseItem | null) => {
    setErrorMsg('');
    if (!ex) {
      setSelectedId(null);
      setName('');
      setExerciseType('웨이트');
      setBodyPartMajor('등');
      setBodyPartMinorText('');
      setEquipment('머신');
      setTrackingType('중량·횟수');
      setMemo('');
      setReferenceUrl('');
      setTagsText('');
      setIsActive(true);
      return;
    }

    setSelectedId(ex.id);
    setName(ex.name);
    setExerciseType(ex.exercise_type);
    setBodyPartMajor(ex.body_part_major);
    setBodyPartMinorText(ex.body_part_minor.join(', '));
    setEquipment(ex.equipment);
    setTrackingType(ex.tracking_type);
    setMemo(ex.memo || '');
    setReferenceUrl(ex.reference_url || '');
    setTagsText(ex.tags.join(', '));
    setIsActive(ex.is_active);
  };

  const filteredExercises = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (partFilter !== 'ALL' && ex.body_part_major !== partFilter) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.body_part_major.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q) ||
        ex.body_part_minor.some((m) => m.toLowerCase().includes(q)) ||
        ex.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [exercises, searchText, partFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = name.trim();
    if (!trimmedName) return setErrorMsg('운동 종목명을 입력하세요.');

    const trimmedUrl = referenceUrl.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      return setErrorMsg('참고 영상 URL은 http:// 또는 https://로 시작해야 합니다.');
    }

    const minorArr = Array.from(
      new Set(
        bodyPartMinorText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    const tagsArr = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((s) => s.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const payload = {
      name: trimmedName,
      exercise_type: exerciseType,
      body_part_major: bodyPartMajor,
      body_part_minor: minorArr,
      equipment,
      tracking_type: trackingType,
      memo: memo.trim() || null,
      reference_url: trimmedUrl || null,
      tags: tagsArr,
      is_active: isActive,
    };

    setIsSaving(true);
    const { error } = selectedExercise
      ? await supabase
          .from('exercises')
          .update(payload)
          .eq('id', selectedExercise.id)
      : await supabase.from('exercises').insert(payload);
    setIsSaving(false);

    if (error) {
      if (error.code === '23505') {
        setErrorMsg('이미 동일한 이름의 운동 종목이 등록되어 있습니다.');
      } else {
        setErrorMsg(`종목 저장 실패: ${error.message}`);
      }
      return;
    }

    const msg = selectedExercise
      ? `"${trimmedName}" 종목이 수정되었습니다.`
      : `"${trimmedName}" 종목이 추가되었습니다.`;

    if (!selectedExercise) {
      loadIntoForm(null);
    }
    onChanged(msg);
  };

  const handleDelete = async () => {
    if (!selectedExercise) return;
    if (
      !window.confirm(
        `"${selectedExercise.name}" 종목을 삭제할까요?\n(과거 기록을 유지하면서 신규 입력에서만 숨기려면 '신규 입력 노출' 체크를 해제하세요.)`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('exercises')
      .update({ deleted_at: makeSafeDeletedAt(selectedExercise.created_at) })
      .eq('id', selectedExercise.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`종목 삭제 실패: ${error.message}`);
      return;
    }

    const deletedName = selectedExercise.name;
    loadIntoForm(null);
    onChanged(`"${deletedName}" 종목이 삭제되었습니다.`);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* 상단 헤더 */}
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Dumbbell className="w-5 h-5 text-cyan-200" />
            <div>
              <h2 className="text-base sm:text-lg font-extrabold">운동 종목 관리</h2>
              <p className="text-[11px] text-white/75 font-semibold">
                등록 종목 총 {exercises.length}개 · 목록을 클릭해 편집하거나 새 종목을 추가하세요.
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

        {/* 2단 레이아웃: 좌측 검색 + 종목 리스트 / 우측 추가·편집 폼 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 overflow-hidden">
          {/* 좌측 리스트 */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col min-h-[260px] max-h-[38vh] lg:max-h-none bg-[#f8fafb]">
            <div className="p-3.5 border-b border-slate-200 space-y-2 shrink-0 bg-white">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="종목명, 부위, 기구, 태그 검색..."
                    className="w-full border border-slate-300 rounded-lg pl-8 pr-7 py-1.5 text-xs font-semibold outline-none focus:border-[#1b4d5c]"
                  />
                  {searchText && (
                    <button
                      type="button"
                      onClick={() => setSearchText('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => loadIntoForm(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1b4d5c] hover:bg-[#133844] text-white text-xs font-extrabold cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> 새 종목
                </button>
              </div>

              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setPartFilter('ALL')}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold cursor-pointer ${
                    partFilter === 'ALL'
                      ? 'bg-[#1b4d5c] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  전체
                </button>
                {BODY_PART_MAJORS.map((part) => (
                  <button
                    key={part}
                    type="button"
                    onClick={() => setPartFilter(part)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold cursor-pointer ${
                      partFilter === part
                        ? 'bg-[#1b4d5c] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {part}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-y-auto flex-1 p-2.5 space-y-1.5">
              {filteredExercises.length === 0 ? (
                <div className="py-12 text-center text-xs font-bold text-slate-400">
                  일치하는 운동 종목이 없습니다.
                </div>
              ) : (
                filteredExercises.map((ex) => {
                  const isSelected = ex.id === selectedId;
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => loadIntoForm(ex)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#eaf3f6] border-[#1b4d5c] ring-1 ring-[#1b4d5c]'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-black truncate ${
                            ex.is_active ? 'text-slate-900' : 'text-slate-400 line-through'
                          }`}
                        >
                          {ex.name}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border shrink-0 ${
                            BODY_PART_BADGE_CLASS[ex.body_part_major]
                          }`}
                        >
                          {ex.body_part_major}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-slate-500">
                        <span>{ex.exercise_type}</span>
                        <span>·</span>
                        <span>{ex.equipment}</span>
                        <span>·</span>
                        <span className="text-[#1b4d5c]">{ex.tracking_type}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* 우측 추가 / 편집 폼 */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 overflow-y-auto p-5 space-y-4"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900">
                {selectedExercise
                  ? `"${selectedExercise.name}" 종목 편집`
                  : '새 운동 종목 등록'}
              </h3>
              {selectedExercise && (
                <span className="text-[10px] font-mono text-slate-400">
                  ID: {selectedExercise.id.slice(0, 8)}...
                </span>
              )}
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-12">
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  운동 종목명 (name) *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="예: 랫 풀 다운, 사이드 레터럴 레이즈, 조깅"
                  required
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold focus:border-[#1b4d5c] outline-none"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  운동 타입 *
                </label>
                <select
                  value={exerciseType}
                  onChange={(e) => setExerciseType(e.target.value as ExerciseType)}
                  className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
                >
                  {EXERCISE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-6">
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  운동 부위 대분류 *
                </label>
                <select
                  value={bodyPartMajor}
                  onChange={(e) =>
                    setBodyPartMajor(e.target.value as BodyPartMajor)
                  }
                  className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
                >
                  {BODY_PART_MAJORS.map((bp) => (
                    <option key={bp} value={bp}>
                      {bp}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-6">
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  사용 기구 · 장비 *
                </label>
                <select
                  value={equipment}
                  onChange={(e) =>
                    setEquipment(e.target.value as ExerciseEquipment)
                  }
                  className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
                >
                  {EXERCISE_EQUIPMENTS.map((eq) => (
                    <option key={eq} value={eq}>
                      {eq}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-6">
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  주 측정 방식 (입력 폼 분기) *
                </label>
                <select
                  value={trackingType}
                  onChange={(e) =>
                    setTrackingType(e.target.value as TrackingType)
                  }
                  className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
                >
                  {TRACKING_TYPES.map((tt) => (
                    <option key={tt} value={tt}>
                      {tt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-6">
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  세부 타겟 부위 (쉼표 구분)
                </label>
                <input
                  type="text"
                  value={bodyPartMinorText}
                  onChange={(e) => setBodyPartMinorText(e.target.value)}
                  placeholder="예: 광배근, 승모근 하부"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  태그 (쉼표 구분)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="예: 등루틴, 초보추천"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <div className="sm:col-span-12">
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  참고 영상 URL (http:// 또는 https://)
                </label>
                <input
                  type="url"
                  value={referenceUrl}
                  onChange={(e) => setReferenceUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono"
                />
              </div>

              <div className="sm:col-span-12">
                <label className="block text-xs font-extrabold text-slate-600 mb-1">
                  자세 팁 · 자극 포인트 · 주의사항 (memo)
                </label>
                <textarea
                  rows={3}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="예: 어깨 으쓱하지 않도록 견갑 하강 먼저 고정 후 당기기"
                  className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed outline-none focus:border-[#1b4d5c]"
                />
              </div>

              <div className="sm:col-span-12">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 accent-[#1b4d5c]"
                  />
                  신규 운동 기록 입력 목록에 노출 (is_active)
                </label>
              </div>
            </div>

            {selectedExercise && (
              <div className="text-[11px] font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                이미지 경로 안내: <strong>meka-fururu/exercise/{selectedExercise.id}.jpg</strong>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <div>
                {selectedExercise && (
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
                    종목 삭제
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
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#1b4d5c] hover:bg-[#133844] rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {selectedExercise ? '종목 수정 저장' : '새 종목 등록'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}