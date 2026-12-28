'use client';

import { useState } from 'react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  Save,
  Loader2,
  AlertCircle,
  Stethoscope,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type MedicalRecordItem,
  type MedicalDepartment,
  type MedicalVisitType,
  type InsuranceClaimStatus,
  type MedicalPrescription,
  MEDICAL_DEPARTMENTS,
  MEDICAL_VISIT_TYPES,
  DISCHARGE_ALLOWED_TYPES,
  INSURANCE_CLAIM_STATUSES,
  sanitizeFourDigitDate,
  sanitizeFourDigitDateTime,
  isValidFourDigitDate,
  toKstDatetimeLocal,
} from '@/lib/medicalTypes';

type Props = {
  initialRecord: MedicalRecordItem | null;
  allRecords: MedicalRecordItem[];
  todayStr: string;
  onClose: () => void;
  onSaved: (message: string) => void;
};

type PrescriptionDraft = {
  name: string;
  days: string;
  dosage: string;
  note: string;
};

const EMPTY_PRESCRIPTION: PrescriptionDraft = {
  name: '',
  days: '',
  dosage: '',
  note: '',
};

export default function MedicalRecordFormModal({
  initialRecord,
  allRecords,
  todayStr,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialRecord);

  // 기본 필수/핵심 항목
  const [visitDate, setVisitDate] = useState(
    initialRecord?.visit_date || todayStr
  );
  const [department, setDepartment] = useState<MedicalDepartment>(
    initialRecord?.department || '내과'
  );
  const [visitType, setVisitType] = useState<MedicalVisitType>(
    initialRecord?.visit_type || '외래진료'
  );
  const [hospitalName, setHospitalName] = useState(
    initialRecord?.hospital_name || ''
  );
  const [visitReason, setVisitReason] = useState(
    initialRecord?.visit_reason || ''
  );
  const [diagnosis, setDiagnosis] = useState(initialRecord?.diagnosis || '');
  const [treatmentNotes, setTreatmentNotes] = useState(
    initialRecord?.treatment_notes || ''
  );

  // + 상세 항목 펼치기 영역 (discharge_date, doctor_name, parent_record_id, next_visit_at, insurance_claim_status, prescriptions, attachments, tags)
  const [dischargeDate, setDischargeDate] = useState(
    initialRecord?.discharge_date || ''
  );
  const [doctorName, setDoctorName] = useState(
    initialRecord?.doctor_name || ''
  );
  const [parentRecordId, setParentRecordId] = useState(
    initialRecord?.parent_record_id || ''
  );
  const [nextVisitAt, setNextVisitAt] = useState(
    toKstDatetimeLocal(initialRecord?.next_visit_at || null)
  );
  const [insuranceStatus, setInsuranceStatus] = useState<InsuranceClaimStatus>(
    initialRecord?.insurance_claim_status || '해당없음'
  );
  const [prescriptions, setPrescriptions] = useState<PrescriptionDraft[]>(() => {
    if (initialRecord && initialRecord.prescriptions.length > 0) {
      return initialRecord.prescriptions.map((p) => ({
        name: p.name || '',
        days: p.days !== undefined && p.days !== null ? String(p.days) : '',
        dosage: p.dosage || '',
        note: p.note || '',
      }));
    }
    return [];
  });
  const [attachments, setAttachments] = useState<string[]>(() =>
    initialRecord && initialRecord.attachments.length > 0
      ? [...initialRecord.attachments]
      : []
  );
  const [tagsText, setTagsText] = useState(
    (initialRecord?.tags || []).join(', ')
  );

  // 편집 시 상세 항목에 기존 데이터가 있으면 자동으로 펼쳐둠
  const [showDetails, setShowDetails] = useState<boolean>(() => {
    if (!initialRecord) return false;
    return Boolean(
      initialRecord.discharge_date ||
        initialRecord.doctor_name ||
        initialRecord.parent_record_id ||
        initialRecord.next_visit_at ||
        initialRecord.insurance_claim_status !== '해당없음' ||
        initialRecord.prescriptions.length > 0 ||
        initialRecord.attachments.length > 0 ||
        initialRecord.tags.length > 0
    );
  });

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const canUseDischargeDate = DISCHARGE_ALLOWED_TYPES.includes(visitType);

  const handleVisitTypeChange = (nextType: MedicalVisitType) => {
    setVisitType(nextType);
    if (!DISCHARGE_ALLOWED_TYPES.includes(nextType)) {
      setDischargeDate('');
    }
  };

  const updatePrescription = (
    idx: number,
    field: keyof PrescriptionDraft,
    value: string
  ) => {
    setPrescriptions((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const updateAttachment = (idx: number, value: string) => {
    setAttachments((prev) => prev.map((v, i) => (i === idx ? value : v)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedHospital = hospitalName.trim();
    const trimmedReason = visitReason.trim();

    if (!isValidFourDigitDate(visitDate)) {
      return setErrorMsg('진료일을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }
    if (!trimmedHospital) return setErrorMsg('진료처(병원명)를 입력하세요.');
    if (!trimmedReason) return setErrorMsg('방문 목적(주요 증상)을 입력하세요.');

    const finalDischargeDate =
      canUseDischargeDate && dischargeDate ? dischargeDate : null;

    if (finalDischargeDate && !isValidFourDigitDate(finalDischargeDate)) {
      return setErrorMsg('퇴원일을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }

    if (finalDischargeDate && finalDischargeDate < visitDate) {
      return setErrorMsg('퇴원일은 진료일(입원일)보다 빠를 수 없습니다.');
    }

    const baseDate = finalDischargeDate || visitDate;
    if (nextVisitAt) {
      const nextDatePart = nextVisitAt.slice(0, 10);
      if (!isValidFourDigitDate(nextDatePart)) {
        return setErrorMsg(
          '다음 방문 예정일시를 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.'
        );
      }
      if (nextDatePart < baseDate) {
        return setErrorMsg(
          `다음 방문 예정일(${nextDatePart})은 기준일(${baseDate})보다 빠를 수 없습니다.`
        );
      }
    }

    const cleanPrescriptions: MedicalPrescription[] = prescriptions
      .map((row) => {
        const name = row.name.trim();
        const daysNum = parseInt(row.days.trim(), 10);
        return {
          name,
          ...(row.days.trim()
            ? { days: Number.isNaN(daysNum) ? row.days.trim() : daysNum }
            : {}),
          ...(row.dosage.trim() ? { dosage: row.dosage.trim() } : {}),
          ...(row.note.trim() ? { note: row.note.trim() } : {}),
        };
      })
      .filter((row) => row.name !== '');

    const cleanAttachments = attachments
      .map((a) => a.trim())
      .filter(Boolean);

    const cleanTags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const payload = {
      visit_date: visitDate,
      department,
      visit_type: visitType,
      discharge_date: finalDischargeDate,
      hospital_name: trimmedHospital,
      doctor_name: doctorName.trim() || null,
      visit_reason: trimmedReason,
      diagnosis: diagnosis.trim() || null,
      treatment_notes: treatmentNotes.trim() || null,
      prescriptions: cleanPrescriptions,
      parent_record_id: parentRecordId || null,
      next_visit_at: nextVisitAt ? `${nextVisitAt}:00+09:00` : null,
      insurance_claim_status: insuranceStatus,
      attachments: cleanAttachments,
      tags: cleanTags,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('medical_records')
          .update(payload)
          .eq('id', initialRecord!.id)
      : await supabase.from('medical_records').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`의료 기록 저장 실패: ${error.message}`);
      return;
    }

    onSaved(
      isEdit
        ? '의료 기록이 수정되었습니다.'
        : '새 의료 기록이 등록되었습니다.'
    );
  };

  // 자기 자신은 이전 진료 연결 후보에서 제외
  const parentCandidates = allRecords.filter((r) => r.id !== initialRecord?.id);
  const validVisitMin = isValidFourDigitDate(visitDate)
    ? visitDate
    : '1900-01-01';
  const nextVisitBaseDate =
    canUseDischargeDate && isValidFourDigitDate(dischargeDate)
      ? dischargeDate
      : validVisitMin;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 모달 헤더 */}
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-cyan-200" />
            <h2 className="text-base sm:text-lg font-extrabold">
              {isEdit ? '의료 기록 편집' : '새 의료 기록 추가'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 기본 입력 항목 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                진료일 (입원일) *
              </label>
              <input
                type="date"
                min="1900-01-01"
                max="9999-12-31"
                value={visitDate}
                onChange={(e) =>
                  setVisitDate(sanitizeFourDigitDate(e.target.value))
                }
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                진료과 *
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value as MedicalDepartment)}
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
              >
                {MEDICAL_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                방문 유형 *
              </label>
              <select
                value={visitType}
                onChange={(e) =>
                  handleVisitTypeChange(e.target.value as MedicalVisitType)
                }
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
              >
                {MEDICAL_VISIT_TYPES.map((vt) => (
                  <option key={vt} value={vt}>
                    {vt}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                진료처 (병원명) *
              </label>
              <input
                type="text"
                value={hospitalName}
                onChange={(e) => setHospitalName(e.target.value)}
                placeholder="예: 서청주하나이비인후과의원"
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold focus:border-[#1b4d5c] outline-none"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                방문 목적 · 주요 증상 *
              </label>
              <input
                type="text"
                value={visitReason}
                onChange={(e) => setVisitReason(e.target.value)}
                placeholder="예: 초록색 콧물, 가래 발생"
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold focus:border-[#1b4d5c] outline-none"
              />
            </div>

            <div className="sm:col-span-12">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                진단명 (diagnosis, 선택)
              </label>
              <input
                type="text"
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="예: 경미한 급성 부비동염(축농증)"
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold focus:border-[#1b4d5c] outline-none"
              />
            </div>

            <div className="sm:col-span-12">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                진료 · 처치 상세 및 의사 소견 (treatment_notes)
              </label>
              <textarea
                rows={3}
                value={treatmentNotes}
                onChange={(e) => setTreatmentNotes(e.target.value)}
                placeholder="예: 이상 소견 없음. 안경 맞춤용 견적 발급."
                className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none resize-y"
              />
            </div>
          </div>

          {/* + 상세 항목 펼치기 / 접기 토글 버튼 */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              className="w-full py-2.5 px-4 rounded-xl border border-dashed border-[#1b4d5c]/45 bg-[#f3f8fa] hover:bg-[#e7f2f6] text-[#1b4d5c] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {showDetails ? (
                <>
                  <Minus className="w-4 h-4" /> 상세 항목 접기
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" /> 상세 항목 펼치기 (퇴원일 · 담당의 · 처방약 · 다음 방문 · 이전 진료 · 보험 · 첨부 · 태그)
                </>
              )}
            </button>
          </div>

          {/* 펼쳐지는 선택 상세 항목 영역 */}
          {showDetails && (
            <div className="bg-slate-50/90 border border-slate-200 rounded-xl p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                {/* 퇴원일 (입원·시술·수술·응급 시에만 활성) */}
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                    퇴원일 (입원·시술·응급 전용)
                  </label>
                  <input
                    type="date"
                    value={canUseDischargeDate ? dischargeDate : ''}
                    min={validVisitMin}
                    max="9999-12-31"
                    disabled={!canUseDischargeDate}
                    onChange={(e) =>
                      setDischargeDate(sanitizeFourDigitDate(e.target.value))
                    }
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs font-semibold disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>

                {/* 담당 의사명 */}
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                    담당 의사명 (doctor_name)
                  </label>
                  <input
                    type="text"
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    placeholder="예: 김철수"
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs"
                  />
                </div>

                {/* 실손보험 청구 상태 */}
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                    실손보험 청구 상태
                  </label>
                  <select
                    value={insuranceStatus}
                    onChange={(e) =>
                      setInsuranceStatus(e.target.value as InsuranceClaimStatus)
                    }
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs font-bold"
                  >
                    {INSURANCE_CLAIM_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 다음 방문 예정일시 */}
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                    다음 방문 예정일시 (next_visit_at, 7·3·1일 전 배너 알림)
                  </label>
                  <input
                    type="datetime-local"
                    min={`${nextVisitBaseDate}T00:00`}
                    max="9999-12-31T23:59"
                    value={nextVisitAt}
                    onChange={(e) =>
                      setNextVisitAt(sanitizeFourDigitDateTime(e.target.value))
                    }
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs font-semibold"
                  />
                </div>

                {/* 동일 질환 이전 진료 연결 */}
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                    동일 질환 이전 진료 연결 (parent_record_id)
                  </label>
                  <select
                    value={parentRecordId}
                    onChange={(e) => setParentRecordId(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs font-semibold"
                  >
                    <option value="">연결 안 함</option>
                    {parentCandidates.map((r) => (
                      <option key={r.id} value={r.id}>
                        [{r.visit_date}] {r.hospital_name} ({r.department}) -{' '}
                        {r.visit_reason.slice(0, 22)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 처방약 목록 (prescriptions JSONB) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-extrabold text-slate-700">
                    처방약 목록 (prescriptions)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setPrescriptions((prev) => [
                        ...prev,
                        { ...EMPTY_PRESCRIPTION },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-extrabold rounded-lg bg-[#1b4d5c]/10 hover:bg-[#1b4d5c]/20 text-[#1b4d5c] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 처방약 추가
                  </button>
                </div>

                {prescriptions.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic">
                    처방받은 약이 있다면 우측 [+ 처방약 추가]를 눌러 입력하세요.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {prescriptions.map((row, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 gap-1.5 items-center bg-white p-1.5 rounded-lg border border-slate-200"
                      >
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) =>
                            updatePrescription(idx, 'name', e.target.value)
                          }
                          placeholder="약품명 *"
                          className="col-span-4 border border-slate-300 rounded-md px-2 py-1.5 text-xs font-bold"
                        />
                        <input
                          type="number"
                          min={1}
                          value={row.days}
                          onChange={(e) =>
                            updatePrescription(idx, 'days', e.target.value)
                          }
                          placeholder="일수"
                          className="col-span-2 border border-slate-300 rounded-md px-2 py-1.5 text-xs text-center"
                        />
                        <input
                          type="text"
                          value={row.dosage}
                          onChange={(e) =>
                            updatePrescription(idx, 'dosage', e.target.value)
                          }
                          placeholder="용법 (1일 3회 식후)"
                          className="col-span-3 border border-slate-300 rounded-md px-2 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={row.note}
                          onChange={(e) =>
                            updatePrescription(idx, 'note', e.target.value)
                          }
                          placeholder="비고"
                          className="col-span-2 border border-slate-300 rounded-md px-2 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPrescriptions((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="col-span-1 flex justify-center p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="처방약 행 삭제"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 첨부파일 경로/URL 목록 (attachments TEXT[]) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-extrabold text-slate-700">
                    처방전 · 검사지 경로 / URL (attachments)
                  </label>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => [...prev, ''])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-extrabold rounded-lg bg-[#1b4d5c]/10 hover:bg-[#1b4d5c]/20 text-[#1b4d5c] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 경로/URL 추가
                  </button>
                </div>

                {attachments.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic">
                    처방전·검사지 파일 경로 또는 URL을 기록하려면 [+ 경로/URL 추가]를 누르세요.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {attachments.map((val, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => updateAttachment(idx, e.target.value)}
                          placeholder="예: https://... 또는 D:\Medical\2026-12-09_처방전.pdf"
                          className="flex-1 border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="항목 삭제"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 태그 (tags TEXT[]) */}
              <div>
                <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                  태그 (tags, 쉼표 구분)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="예: 정기검진, 감기, 초음파"
                  className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 text-xs"
                />
              </div>
            </div>
          )}

          {/* 하단 버튼 */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#1b4d5c] hover:bg-[#133844] rounded-xl cursor-pointer disabled:opacity-50 shadow-sm"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {isEdit ? '의료 기록 수정 저장' : '의료 기록 등록'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}