'use client';

import { useEffect } from 'react';
import {
  X,
  Pencil,
  Stethoscope,
  CalendarClock,
  Pill,
  Paperclip,
  ExternalLink,
  Link2,
  ShieldCheck,
  Wallet,
  Tag,
} from 'lucide-react';
import {
  type MedicalRecordItem,
  type InsuranceClaimStatus,
  formatKstDateTime,
  formatKrw,
} from '@/lib/medicalTypes';

type Props = {
  record: MedicalRecordItem;
  parentRecord: MedicalRecordItem | null;
  onClose: () => void;
  onEdit: (record: MedicalRecordItem) => void;
  onSelectRecord: (recordId: string) => void;
};

const INSURANCE_BADGE: Record<InsuranceClaimStatus, string> = {
  해당없음: 'bg-slate-100 text-slate-600 border-slate-200',
  미청구: 'bg-rose-50 text-rose-700 border-rose-200',
  청구완료: 'bg-sky-50 text-sky-700 border-sky-200',
  지급완료: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export default function MedicalRecordDetailModal({
  record,
  parentRecord,
  onClose,
  onEdit,
  onSelectRecord,
}: Props) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const chartNo = record.id.slice(0, 8).toUpperCase();

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-[880px] max-h-[92vh] rounded-2xl shadow-2xl border border-slate-300 flex flex-col overflow-hidden"
      >
        {/* 의무기록지 상단 헤더 */}
        <div className="bg-[#143d4a] text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0 border-b-4 border-[#3894a3]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <Stethoscope className="w-5 h-5 text-cyan-200" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black tracking-[0.18em] uppercase text-cyan-200">
                  MEDICAL CHART · 의무기록지
                </span>
                <span className="text-[10px] font-mono bg-white/10 px-1.5 py-0.5 rounded text-white/80">
                  NO. {chartNo}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black truncate mt-0.5">
                {record.hospital_name}
                <span className="text-sm font-bold text-cyan-100 ml-2">
                  {record.department} · {record.visit_type}
                </span>
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(record)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold cursor-pointer transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" /> 편집
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 차트 본문 */}
        <div className="overflow-y-auto p-5 sm:p-7 space-y-5 bg-[#fbfcfd]">
          {/* 1. 기본 진료 메타 정보 차트 표 */}
          <div className="border border-slate-300 rounded-lg overflow-hidden bg-white text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200">
              <div className="grid grid-cols-[105px_1fr]">
                <div className="bg-slate-100/90 px-3 py-2.5 font-extrabold text-slate-600 border-r border-slate-200">
                  진료일
                </div>
                <div className="px-3 py-2.5 font-mono font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                  <span>{record.visit_date}</span>
                  {record.discharge_date && (
                    <>
                      <span className="text-slate-400">~</span>
                      <span>{record.discharge_date}</span>
                      {record.stay_days && (
                        <span className="font-sans text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">
                          {record.stay_days}일 체류
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-[105px_1fr]">
                <div className="bg-slate-100/90 px-3 py-2.5 font-extrabold text-slate-600 border-r border-slate-200">
                  진료과 / 유형
                </div>
                <div className="px-3 py-2.5 font-bold text-slate-900 flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-[#1b4d5c]/10 text-[#1b4d5c] font-extrabold">
                    {record.department}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                    {record.visit_type}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200">
              <div className="grid grid-cols-[105px_1fr]">
                <div className="bg-slate-100/90 px-3 py-2.5 font-extrabold text-slate-600 border-r border-slate-200">
                  진료처(병원)
                </div>
                <div className="px-3 py-2.5 font-extrabold text-slate-900">
                  {record.hospital_name}
                </div>
              </div>

              <div className="grid grid-cols-[105px_1fr]">
                <div className="bg-slate-100/90 px-3 py-2.5 font-extrabold text-slate-600 border-r border-slate-200">
                  담당 의사
                </div>
                <div className="px-3 py-2.5 font-semibold text-slate-800">
                  {record.doctor_name ? (
                    `${record.doctor_name} 의사`
                  ) : (
                    <span className="text-slate-400">미기재</span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <div className="grid grid-cols-[105px_1fr]">
                <div className="bg-slate-100/90 px-3 py-2.5 font-extrabold text-slate-600 border-r border-slate-200 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-500" /> 실손보험
                </div>
                <div className="px-3 py-2 flex items-center">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${
                      INSURANCE_BADGE[record.insurance_claim_status]
                    }`}
                  >
                    {record.insurance_claim_status}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-[105px_1fr]">
                <div className="bg-slate-100/90 px-3 py-2.5 font-extrabold text-slate-600 border-r border-slate-200 flex items-center gap-1">
                  <Wallet className="w-3.5 h-3.5 text-slate-500" /> 연동 의료비
                </div>
                <div className="px-3 py-2.5 font-mono font-extrabold text-slate-900">
                  {record.linked_total_cost > 0 ? (
                    formatKrw(record.linked_total_cost)
                  ) : (
                    <span className="font-sans font-medium text-slate-400">
                      연동 내역 없음
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 2. C.C (방문 사유) & Dx (진단명) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center gap-2 mb-2 pb-1.5 border-b border-slate-100">
                <span className="px-1.5 py-0.5 rounded bg-[#1b4d5c] text-white text-[10px] font-black tracking-wider">
                  C.C
                </span>
                <span className="text-xs font-extrabold text-slate-600">
                  방문 사유 · 주요 증상
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900 whitespace-pre-wrap leading-relaxed">
                {record.visit_reason}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center gap-2 mb-2 pb-1.5 border-b border-slate-100">
                <span className="px-1.5 py-0.5 rounded bg-teal-700 text-white text-[10px] font-black tracking-wider">
                  Dx
                </span>
                <span className="text-xs font-extrabold text-slate-600">
                  진단명 (Diagnosis)
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900 whitespace-pre-wrap leading-relaxed">
                {record.diagnosis?.trim() ? (
                  record.diagnosis
                ) : (
                  <span className="text-xs font-medium italic text-slate-400">
                    기재된 진단명이 없습니다.
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* 3. Assessment & Plan (진료·처치 상세 및 의사 소견) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
            <div className="flex items-center gap-2 mb-2.5 pb-1.5 border-b border-slate-100">
              <span className="px-1.5 py-0.5 rounded bg-slate-700 text-white text-[10px] font-black tracking-wider">
                A / P
              </span>
              <span className="text-xs font-extrabold text-slate-600">
                진료 · 처치 상세 및 의사 소견
              </span>
            </div>
            <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed min-h-[56px]">
              {record.treatment_notes?.trim() ? (
                record.treatment_notes
              ) : (
                <span className="text-xs italic text-slate-400">
                  기록된 진료 상세 및 소견이 없습니다.
                </span>
              )}
            </div>
          </div>

          {/* 4. Rx (처방 내역) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
            <div className="flex items-center justify-between mb-2.5 pb-1.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-black tracking-wider">
                  <Pill className="w-3 h-3" /> Rx
                </span>
                <span className="text-xs font-extrabold text-slate-600">
                  처방약 내역 ({record.prescriptions.length}종)
                </span>
              </div>
            </div>

            {record.prescriptions.length === 0 ? (
              <p className="text-xs italic text-slate-400 py-2">
                등록된 처방약이 없습니다.
              </p>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <th className="py-2 px-3 text-left font-extrabold">약품명</th>
                      <th className="py-2 px-3 text-center font-extrabold w-20">투약일수</th>
                      <th className="py-2 px-3 text-left font-extrabold">용법</th>
                      <th className="py-2 px-3 text-left font-extrabold">비고</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {record.prescriptions.map((p, idx) => (
                      <tr key={`${p.name}-${idx}`}>
                        <td className="py-2 px-3 font-extrabold text-slate-900">
                          {p.name}
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-slate-700">
                          {p.days ? `${p.days}일` : '-'}
                        </td>
                        <td className="py-2 px-3 text-slate-700">
                          {p.dosage || '-'}
                        </td>
                        <td className="py-2 px-3 text-slate-500">
                          {p.note || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 5. 다음 방문 예정일시 & 연결된 이전 진료 */}
          {(record.next_visit_at || parentRecord) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {record.next_visit_at && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900 mb-1">
                    <CalendarClock className="w-4 h-4 text-amber-600" />
                    다음 방문 예정일시 (Follow-up)
                  </div>
                  <p className="font-mono text-sm font-black text-amber-950">
                    {formatKstDateTime(record.next_visit_at)}
                  </p>
                </div>
              )}

              {parentRecord && (
                <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-sky-900 mb-1">
                    <Link2 className="w-4 h-4 text-sky-600" />
                    연결된 이전 진료 기록
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectRecord(parentRecord.id)}
                    className="text-left text-xs font-bold text-[#1b4d5c] hover:underline cursor-pointer"
                  >
                    [{parentRecord.visit_date}] {parentRecord.hospital_name} (
                    {parentRecord.department}) — {parentRecord.visit_reason}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 6. 첨부파일 경로/URL & 태그 */}
          {(record.attachments.length > 0 || record.tags.length > 0) && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              {record.attachments.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-600 mb-2">
                    <Paperclip className="w-3.5 h-3.5" /> 첨부 자료 (처방전 · 검사지)
                  </div>
                  <ul className="space-y-1.5">
                    {record.attachments.map((att, idx) => {
                      const isHttp = /^https?:\/\//i.test(att);
                      return (
                        <li
                          key={`${att}-${idx}`}
                          className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2"
                        >
                          <span className="font-mono text-slate-700 truncate">
                            {att}
                          </span>
                          {isHttp && (
                            <a
                              href={att}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1b4d5c] hover:underline shrink-0"
                            >
                              열기 <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {record.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-slate-500 mr-1">
                    <Tag className="w-3 h-3" /> 태그:
                  </span>
                  {record.tags.map((tag) => (
                    <span
                      key={tag}
                      className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 의무기록 하단 작성·수정 일시 */}
          <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between text-[11px] font-mono text-slate-400">
            <span>RECORDED: {formatKstDateTime(record.created_at)}</span>
            <span>UPDATED: {formatKstDateTime(record.updated_at)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}