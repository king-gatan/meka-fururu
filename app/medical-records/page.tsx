'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Search,
  Plus,
  Trash2,
  FileEdit,
  Loader2,
  AlertCircle,
  BellRing,
  X,
  Pill,
  Paperclip,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import MechaOwlIcon from '@/components/MechaOwlIcon';
import MedicalRecordDetailModal from '@/components/medical/MedicalRecordDetailModal';
import MedicalRecordFormModal from '@/components/medical/MedicalRecordFormModal';
import {
  type MedicalRecordItem,
  toKstDateStr,
  formatKstDateTime,
  diffCalendarDays,
  normalizeMedicalRecordRow,
} from '@/lib/medicalTypes';

const REMINDER_DAYS = new Set([7, 3, 1]);

export default function MedicalRecordsPage() {
  const [todayStr, setTodayStr] = useState('');
  const [records, setRecords] = useState<MedicalRecordItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 검색 (날짜 제외 모든 텍스트 컬럼 대상)
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');

  // 삭제 모드 (활성화 시 각 행 우측에 휴지통 아이콘 노출)
  const [isDeleteMode, setIsDeleteMode] = useState(false);

  // 모달 상태
  const [detailRecordId, setDetailRecordId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MedicalRecordItem | null>(
    null
  );

  // 클라이언트 마운트 시점에만 오늘 날짜(KST 로컬) 계산 (Next.js 16 cacheComponents 호환)
  useEffect(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setTodayStr(`${y}-${m}-${day}`);
  }, []);

  // 활성 의료 기록 조회 (v_active_medical_records 뷰 사용, 최신 진료일 최상단)
  const fetchRecords = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('v_active_medical_records')
      .select('*')
      .order('visit_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMsg(`의료 기록 불러오기 실패: ${error.message}`);
    } else {
      setRecords(
        (data || []).map((row) =>
          normalizeMedicalRecordRow(row as Record<string, unknown>)
        )
      );
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  // Soft Delete 처리
  const handleDeleteRecord = async (record: MedicalRecordItem) => {
    if (
      !window.confirm(
        `[${record.visit_date}] "${record.hospital_name}" (${record.department}) 의료 기록을 삭제할까요?`
      )
    ) {
      return;
    }

    const safeNowIso = new Date(
      Math.max(Date.now(), new Date(record.created_at).getTime() + 1000)
    ).toISOString();

    const { error } = await supabase
      .from('medical_records')
      .update({ deleted_at: safeNowIso })
      .eq('id', record.id);

    if (error) {
      setErrorMsg(`의료 기록 삭제 실패: ${error.message}`);
      return;
    }

    setRecords((prev) => prev.filter((r) => r.id !== record.id));
    if (detailRecordId === record.id) setDetailRecordId(null);
    setToastMsg(`"${record.hospital_name}" 의료 기록이 삭제되었습니다.`);
  };

  // next_visit_at 기준 7일 전 / 3일 전 / 1일 전 알림 배너 항목 계산
  const upcomingReminders = useMemo(() => {
    if (!todayStr) return [];
    const list: Array<{ record: MedicalRecordItem; daysLeft: number }> = [];

    for (const r of records) {
      if (!r.next_visit_at) continue;
      const visitYmd = toKstDateStr(r.next_visit_at);
      if (!visitYmd) continue;
      const diff = diffCalendarDays(visitYmd, todayStr);
      if (REMINDER_DAYS.has(diff)) {
        list.push({ record: r, daysLeft: diff });
      }
    }

    return list.sort(
      (a, b) =>
        a.daysLeft - b.daysLeft ||
        (a.record.next_visit_at || '').localeCompare(b.record.next_visit_at || '')
    );
  }, [records, todayStr]);

  // 통합 텍스트 검색 (날짜 컬럼 제외 모든 텍스트·배열·처방약 필드 검색)
  const filteredRecords = useMemo(() => {
    const q = appliedQuery.trim().toLowerCase();
    if (!q) return records;

    return records.filter((r) => {
      const textPool: string[] = [
        r.department,
        r.visit_type,
        r.hospital_name,
        r.doctor_name || '',
        r.visit_reason,
        r.diagnosis || '',
        r.treatment_notes || '',
        r.insurance_claim_status,
        ...r.tags,
        ...r.attachments,
        ...r.prescriptions.flatMap((p) => [
          p.name || '',
          p.dosage || '',
          p.note || '',
        ]),
      ];

      return textPool.some((txt) => txt.toLowerCase().includes(q));
    });
  }, [records, appliedQuery]);

  const recordById = useMemo(
    () => new Map(records.map((r) => [r.id, r])),
    [records]
  );

  const activeDetailRecord = detailRecordId
    ? recordById.get(detailRecordId) || null
    : null;

  const activeParentRecord =
    activeDetailRecord?.parent_record_id
      ? recordById.get(activeDetailRecord.parent_record_id) || null
      : null;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedQuery(searchInput);
  };

  return (
    <main className="min-h-screen bg-[#f4f7f8] px-4 sm:px-8 py-7">
      <div className="max-w-[1220px] mx-auto">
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
              의료 기록
            </h1>
          </div>

          <div className="justify-self-end text-xs font-extrabold text-slate-500">
            총 {filteredRecords.length}건
            {filteredRecords.length !== records.length &&
              ` / 전체 ${records.length}건`}
          </div>
        </header>

        {/* 다음 방문 예정일 알림 배너 (7일 전 · 3일 전 · 하루 전) */}
        {upcomingReminders.length > 0 && (
          <section className="mb-4 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 shadow-xs space-y-2">
            <div className="flex items-center gap-2 text-xs font-black text-amber-900">
              <BellRing className="w-4 h-4 text-amber-600 shrink-0" />
              <span>다가오는 병원 재방문 일정 안내 ({upcomingReminders.length}건)</span>
            </div>

            <div className="space-y-1.5">
              {upcomingReminders.map(({ record, daysLeft }) => {
                const badgeClass =
                  daysLeft === 1
                    ? 'bg-rose-600 text-white'
                    : daysLeft === 3
                    ? 'bg-amber-500 text-white'
                    : 'bg-[#1b4d5c] text-white';
                const dayLabel =
                  daysLeft === 1
                    ? '하루 전 (D-1)'
                    : `${daysLeft}일 전 (D-${daysLeft})`;

                return (
                  <button
                    key={record.id}
                    type="button"
                    onClick={() => setDetailRecordId(record.id)}
                    className="w-full text-left flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/90 hover:bg-white border border-amber-200/80 transition-colors cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-black ${badgeClass}`}
                      >
                        {dayLabel}
                      </span>
                      <span className="font-extrabold text-slate-900">
                        {record.hospital_name}
                      </span>
                      <span className="font-bold text-[#1b4d5c]">
                        ({record.department})
                      </span>
                      <span className="text-slate-600 truncate max-w-[320px]">
                        — {record.diagnosis || record.visit_reason}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-extrabold text-amber-900">
                      {formatKstDateTime(record.next_visit_at)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 상단 컨트롤 바: 좌측 [기록 추가] [기록 제거] / 우측 [검색창] [검색] */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsDeleteMode(false);
                setEditingRecord(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 기록 추가
            </button>

            <button
              type="button"
              disabled={records.length === 0}
              onClick={() => setIsDeleteMode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl shadow-sm disabled:opacity-40 cursor-pointer transition-colors ${
                isDeleteMode
                  ? 'bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-300'
                  : 'bg-[#1b4d5c] hover:bg-[#133844] text-white'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              {isDeleteMode ? '제거 모드 종료' : '기록 제거'}
            </button>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center gap-2 flex-1 md:justify-end"
          >
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setAppliedQuery(e.target.value);
                }}
                placeholder="진료과, 병원명, 증상, 진단명, 소견, 처방약, 태그 검색..."
                className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-8 py-2 text-sm font-semibold text-slate-800 focus:border-[#1b4d5c] outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setAppliedQuery('');
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm cursor-pointer transition-colors shrink-0"
            >
              검색
            </button>
          </form>
        </div>

        {/* 안내 / 에러 / 토스트 배너 */}
        {isDeleteMode && (
          <div className="mb-3 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-extrabold flex items-center justify-between">
            <span>
              제거 모드: 각 행 우측의 휴지통 아이콘을 클릭하면 확인 후 의료 기록이 삭제됩니다.
            </span>
            <button
              type="button"
              onClick={() => setIsDeleteMode(false)}
              className="underline cursor-pointer"
            >
              종료
            </button>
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

        {/* 의료 기록 리스트 테이블 */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[820px] text-sm">
              <thead>
                <tr className="bg-[#1b4d5c] text-white text-xs tracking-wider">
                  <th className="py-3.5 px-4 font-extrabold w-32 text-left">진료일</th>
                  <th className="py-3.5 px-4 font-extrabold w-32 text-left">진료과</th>
                  <th className="py-3.5 px-4 font-extrabold w-44 text-left">진료처</th>
                  <th className="py-3.5 px-4 font-extrabold w-28 text-left">방문 유형</th>
                  <th className="py-3.5 px-4 font-extrabold w-52 text-left">방문 목적</th>
                  <th className="py-3.5 px-4 font-extrabold text-left">진료 상세</th>
                  {isDeleteMode && (
                    <th className="py-3.5 px-3 font-extrabold w-16 text-center">삭제</th>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td
                      colSpan={isDeleteMode ? 7 : 6}
                      className="py-16 text-center text-sm font-bold text-[#1b4d5c]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="w-5 h-5 animate-spin" /> 의료 기록을 불러오는 중...
                      </span>
                    </td>
                  </tr>
                ) : filteredRecords.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isDeleteMode ? 7 : 6}
                      className="py-16 text-center text-sm font-bold text-slate-400"
                    >
                      {records.length === 0
                        ? '등록된 의료 기록이 없습니다. [기록 추가] 버튼으로 첫 기록을 남겨보세요.'
                        : '검색어와 일치하는 의료 기록이 없습니다.'}
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((record, idx) => (
                    <tr
                      key={record.id}
                      onClick={() => setDetailRecordId(record.id)}
                      className={`cursor-pointer transition-colors align-top ${
                        idx % 2 === 1 ? 'bg-[#f8f9fa]' : 'bg-white'
                      } hover:bg-[#eaf3f6]`}
                    >
                      {/* 진료일 */}
                      <td className="py-3.5 px-4 font-mono text-xs font-bold text-slate-700 whitespace-nowrap">
                        <div>{record.visit_date}</div>
                        {record.stay_days && (
                          <span className="inline-block mt-1 font-sans text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">
                            {record.stay_days}일 체류
                          </span>
                        )}
                      </td>

                      {/* 진료과 */}
                      <td className="py-3.5 px-4 font-bold text-slate-800 whitespace-nowrap">
                        {record.department}
                      </td>

                      {/* 진료처 */}
                      <td className="py-3.5 px-4 font-extrabold text-slate-900 break-keep">
                        {record.hospital_name}
                      </td>

                      {/* 방문 유형 */}
                      <td className="py-3.5 px-4 font-semibold text-slate-600 whitespace-nowrap">
                        {record.visit_type}
                      </td>

                      {/* 방문 목적 */}
                      <td className="py-3.5 px-4 font-semibold text-slate-800 break-words">
                        {record.visit_reason}
                      </td>

                      {/* 진료 상세 (진단명 + 진료·처치 상세) + 행 우측 편집 버튼 */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            {record.diagnosis?.trim() && (
                              <div className="inline-flex items-center gap-1 text-xs font-extrabold text-[#143d4a] bg-[#e4f1f5] px-2 py-0.5 rounded">
                                <span>진단: {record.diagnosis}</span>
                              </div>
                            )}

                            {record.treatment_notes?.trim() ? (
                              <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                                {record.treatment_notes}
                              </p>
                            ) : (
                              !record.diagnosis?.trim() && (
                                <span className="text-xs text-slate-300">-</span>
                              )
                            )}

                            {/* 처방약/첨부/태그 미니 힌트 */}
                            {(record.prescriptions.length > 0 ||
                              record.attachments.length > 0 ||
                              record.tags.length > 0) && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {record.prescriptions.length > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                    <Pill className="w-2.5 h-2.5" /> 처방{' '}
                                    {record.prescriptions.length}
                                  </span>
                                )}
                                {record.attachments.length > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                                    <Paperclip className="w-2.5 h-2.5" /> 첨부{' '}
                                    {record.attachments.length}
                                  </span>
                                )}
                                {record.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingRecord(record);
                              setFormOpen(true);
                            }}
                            className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1b4d5c] hover:bg-[#1b4d5c] hover:text-white text-slate-500 shadow-2xs transition-colors cursor-pointer shrink-0"
                            title="의료 기록 편집"
                            aria-label={`${record.hospital_name} 기록 편집`}
                          >
                            <FileEdit className="w-4 h-4" />
                          </button>
                        </div>
                      </td>

                      {/* 삭제 모드 시 휴지통 아이콘 */}
                      {isDeleteMode && (
                        <td
                          className="py-3.5 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleDeleteRecord(record)}
                            className="p-2 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white transition-colors cursor-pointer"
                            title="의료 기록 삭제"
                            aria-label={`${record.hospital_name} 기록 삭제`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <p className="mt-3 text-[11px] font-semibold text-slate-400 text-right">
          Tip: 각 행을 클릭하면 의무기록지 상세 모달이 열리고, 우측 편집 아이콘으로 바로 수정할 수 있습니다.
        </p>
      </div>

      {/* 1. 의무기록지 상세 모달 */}
      {activeDetailRecord && (
        <MedicalRecordDetailModal
          record={activeDetailRecord}
          parentRecord={activeParentRecord}
          onClose={() => setDetailRecordId(null)}
          onEdit={(target) => {
            setDetailRecordId(null);
            setEditingRecord(target);
            setFormOpen(true);
          }}
          onSelectRecord={(nextId) => setDetailRecordId(nextId)}
        />
      )}

      {/* 2. 의료 기록 추가 / 편집 모달 */}
      {formOpen && (
        <MedicalRecordFormModal
          initialRecord={editingRecord}
          allRecords={records}
          todayStr={todayStr}
          onClose={() => {
            setFormOpen(false);
            setEditingRecord(null);
          }}
          onSaved={(msg) => {
            setFormOpen(false);
            setEditingRecord(null);
            setToastMsg(msg);
            fetchRecords();
          }}
        />
      )}
    </main>
  );
}