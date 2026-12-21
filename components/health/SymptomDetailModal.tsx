'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  X,
  Pencil,
  Calendar,
  Clock,
  Stethoscope,
  Tag,
  StickyNote,
  ShieldCheck,
  Zap,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import {
  type SymptomLogItem,
  type SymptomStatus,
  SYMPTOM_STATUS_META,
  SEVERITY_META,
  formatKoreanDate,
  formatTimeShort,
  formatDurationMin,
  formatKstDateTime,
} from '@/lib/healthTypes';

type Props = {
  symptom: SymptomLogItem;
  onClose: () => void;
  onEdit: (item: SymptomLogItem) => void;
  onQuickStatusUpdate: (
    item: SymptomLogItem,
    nextStatus: SymptomStatus,
    endToday?: boolean
  ) => Promise<void>;
};

export default function SymptomDetailModal({
  symptom,
  onClose,
  onEdit,
  onQuickStatusUpdate,
}: Props) {
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    setActiveImgIdx(0);
  }, [symptom.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const statusMeta = SYMPTOM_STATUS_META[symptom.status];
  const sevMeta = symptom.severity ? SEVERITY_META[symptom.severity] : null;
  const hasImages = symptom.image_urls.length > 0;

  const handleStatusClick = async (
    nextStatus: SymptomStatus,
    endToday = false
  ) => {
    setIsUpdating(true);
    await onQuickStatusUpdate(symptom, nextStatus, endToday);
    setIsUpdating(false);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#f8fbfa] text-slate-800 w-full max-w-2xl max-h-[92vh] rounded-3xl shadow-2xl border-2 border-[#cfe0dc] flex flex-col overflow-hidden"
      >
        {/* 헤더 */}
        <div className="px-5 sm:px-6 py-4 bg-[#edf5f3] border-b border-[#cfe0dc] flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${statusMeta.badgeClass}`}
              >
                {symptom.status}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#cdded9] text-teal-800 text-xs font-extrabold">
                {symptom.body_part}
              </span>
              {sevMeta && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${sevMeta.badgeClass}`}
                >
                  강도 {symptom.severity}/5 · {sevMeta.label}
                </span>
              )}
            </div>

            <h2 className="text-lg sm:text-xl font-black text-slate-900 break-keep">
              {symptom.symptom_name}
            </h2>

            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-teal-700" />
                {formatKoreanDate(symptom.symptom_date)}
                {symptom.ended_date && ` ~ ${symptom.ended_date}`}
              </span>
              {symptom.symptom_time && (
                <span className="inline-flex items-center gap-1 font-mono">
                  <Clock className="w-3.5 h-3.5 text-teal-700" />
                  {formatTimeShort(symptom.symptom_time)}
                </span>
              )}
              {symptom.duration_days && (
                <span className="px-2 py-0.5 rounded-md bg-white border border-[#d6e4e1] text-slate-700">
                  총 {symptom.duration_days}일간
                </span>
              )}
              {symptom.duration_min && (
                <span className="px-2 py-0.5 rounded-md bg-white border border-[#d6e4e1] text-slate-700">
                  지속 약 {formatDurationMin(symptom.duration_min)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(symptom)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" /> 편집
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 본문 */}
        <div className="overflow-y-auto flex-1 p-5 sm:p-6 space-y-4">
          {/* 진행 중/호전 빠른 상태 전환 바 */}
          {symptom.status !== '종료' && (
            <div className="rounded-2xl bg-rose-50/70 border border-rose-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-rose-900">
                현재 관찰 중인 증상입니다. 경과를 바로 업데이트할까요?
              </span>
              <div className="flex items-center gap-1.5">
                {symptom.status === '진행중' && (
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => handleStatusClick('호전', false)}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    호전됨
                  </button>
                )}
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => handleStatusClick('종료', true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {isUpdating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  오늘 종료 처리
                </button>
              </div>
            </div>
          )}

          {/* 강도 바 */}
          {symptom.severity !== null && sevMeta && (
            <div className="bg-white rounded-2xl border border-[#d9e7e4] p-3.5 flex items-center justify-between gap-4">
              <span className="text-xs font-extrabold text-slate-600 shrink-0">
                증상 강도
              </span>
              <div className="flex items-center gap-1.5 flex-1 max-w-xs">
                {[1, 2, 3, 4, 5].map((lv) => (
                  <span
                    key={lv}
                    className={`h-2.5 flex-1 rounded-full ${
                      lv <= symptom.severity! ? sevMeta.barClass : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>
              <span className="text-xs font-mono font-black text-slate-800 shrink-0">
                {symptom.severity} / 5 ({sevMeta.label})
              </span>
            </div>
          )}

          {/* 추정 유발 요인 */}
          {symptom.triggers.length > 0 && (
            <div className="bg-white rounded-2xl border border-[#d9e7e4] p-4 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-800">
                <Zap className="w-3.5 h-3.5" /> 추정 유발 요인
              </div>
              <div className="flex flex-wrap gap-1.5">
                {symptom.triggers.map((tr) => (
                  <span
                    key={tr}
                    className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-xs font-extrabold text-amber-900"
                  >
                    {tr}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* 세부 양상 · 바이탈 메모 */}
          {symptom.description?.trim() && (
            <div className="bg-white rounded-2xl border border-[#d9e7e4] p-4 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-800">
                <StickyNote className="w-3.5 h-3.5" /> 세부 양상 · 메모
              </div>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                {symptom.description}
              </p>
            </div>
          )}

          {/* 대처 · 복용 내용 */}
          {symptom.action_taken?.trim() && (
            <div className="bg-[#f0f8f6] rounded-2xl border border-[#cce2dc] p-4 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-900">
                <ShieldCheck className="w-3.5 h-3.5" /> 대처 · 복용 내용
              </div>
              <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                {symptom.action_taken}
              </p>
            </div>
          )}

          {/* 연결된 병원 진료 기록 */}
          {symptom.medical_record_id && (
            <div className="bg-sky-50/80 rounded-2xl border border-sky-200 p-4 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Stethoscope className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[11px] font-extrabold text-sky-700">
                    연결된 병원 진료 기록
                  </div>
                  <div className="text-sm font-black text-slate-900 truncate mt-0.5">
                    {symptom.linked_hospital_name || '병원명 미상'}
                    {symptom.linked_diagnosis
                      ? ` · ${symptom.linked_diagnosis}`
                      : ''}
                  </div>
                  {symptom.linked_visit_date && (
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      진료일: {symptom.linked_visit_date}
                    </div>
                  )}
                </div>
              </div>
              <Link
                href="/medical-records"
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-sky-100 border border-sky-300 text-sky-800 text-xs font-extrabold shrink-0"
              >
                의료 기록 보기 →
              </Link>
            </div>
          )}

          {/* 사진 갤러리 */}
          {hasImages && (
            <div className="space-y-2">
              <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-slate-200 border border-[#d6e4e1]">
                <img
                  src={symptom.image_urls[activeImgIdx] || symptom.image_urls[0]}
                  alt={`${symptom.symptom_name} 상태 사진`}
                  className="w-full h-full object-cover"
                />
                {symptom.image_urls.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImgIdx(
                          (prev) =>
                            (prev - 1 + symptom.image_urls.length) %
                            symptom.image_urls.length
                        )
                      }
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/55 text-white cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImgIdx(
                          (prev) => (prev + 1) % symptom.image_urls.length
                        )
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/55 text-white cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <span className="absolute bottom-2.5 right-3 px-2 py-0.5 rounded-full bg-black/60 text-white font-mono text-[11px] font-bold">
                      {activeImgIdx + 1} / {symptom.image_urls.length}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* 태그 */}
          {symptom.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-slate-400" />
              {symptom.tags.map((t) => (
                <span
                  key={t}
                  className="px-2.5 py-0.5 rounded-full bg-slate-200/70 text-slate-700 text-xs font-bold"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}

          {/* 타임스탬프 */}
          <div className="pt-2 border-t border-[#d6e4e1] flex flex-wrap justify-between text-[11px] font-mono text-slate-400">
            <span>CREATED: {formatKstDateTime(symptom.created_at)}</span>
            <span>UPDATED: {formatKstDateTime(symptom.updated_at)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}