'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Save,
  Trash2,
  Search,
  Stethoscope,
  Loader2,
  AlertCircle,
  Sparkles,
  Image as ImageIcon,
  HeartPulse,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type SymptomLogItem,
  type BodyPart,
  type SymptomStatus,
  type SymptomSuggestion,
  BODY_PARTS,
  SYMPTOM_STATUSES,
  SEVERITY_META,
  SYMPTOM_STATUS_META,
  QUICK_TRIGGERS,
  QUICK_SYMPTOM_TAGS,
  getLocalDateString,
  getLocalTimeString,
  formatTimeShort,
  format24HourTimeInput,
  normalize24HourTime,
  isValidFourDigitDate,
  makeSafeDeletedAt,
} from '@/lib/healthTypes';

type MedicalRecordOption = {
  id: string;
  visit_date: string;
  hospital_name: string | null;
  diagnosis: string | null;
};

type Props = {
  initialSymptom: SymptomLogItem | null;
  defaultDate: string;
  suggestions: SymptomSuggestion[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

export default function SymptomFormModal({
  initialSymptom,
  defaultDate,
  suggestions,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialSymptom);

  const [symptomDate, setSymptomDate] = useState(
    initialSymptom?.symptom_date || defaultDate || getLocalDateString(0)
  );
  const [symptomTime, setSymptomTime] = useState(
    formatTimeShort(initialSymptom?.symptom_time || null)
  );
  const [bodyPart, setBodyPart] = useState<BodyPart>(
    initialSymptom?.body_part || '복부·소화기'
  );
  const [symptomName, setSymptomName] = useState(
    initialSymptom?.symptom_name || ''
  );
  const [severity, setSeverity] = useState<number | null>(
    initialSymptom?.severity ?? 2
  );
  const [status, setStatus] = useState<SymptomStatus>(
    initialSymptom?.status || '진행중'
  );
  const [endedDate, setEndedDate] = useState(initialSymptom?.ended_date || '');
  const [durationMin, setDurationMin] = useState(
    initialSymptom?.duration_min ? String(initialSymptom.duration_min) : ''
  );

  const [triggersText, setTriggersText] = useState(
    (initialSymptom?.triggers || []).join(', ')
  );
  const [description, setDescription] = useState(
    initialSymptom?.description || ''
  );
  const [actionTaken, setActionTaken] = useState(
    initialSymptom?.action_taken || ''
  );

  // 의료 기록(medical_records) 연동
  const [medicalRecordId, setMedicalRecordId] = useState<string | null>(
    initialSymptom?.medical_record_id ?? null
  );
  const [linkedRecordLabel, setLinkedRecordLabel] = useState<string>(() => {
    if (!initialSymptom?.medical_record_id) return '';
    return [
      initialSymptom.linked_visit_date,
      initialSymptom.linked_hospital_name,
      initialSymptom.linked_diagnosis,
    ]
      .filter(Boolean)
      .join(' · ');
  });
  const [medSearch, setMedSearch] = useState('');
  const [medOptions, setMedOptions] = useState<MedicalRecordOption[]>([]);
  const [isLoadingMed, setIsLoadingMed] = useState(false);
  const [showMedDropdown, setShowMedDropdown] = useState(false);

  const [tagsText, setTagsText] = useState(
    (initialSymptom?.tags || []).join(', ')
  );
  const [imageUrlsText, setImageUrlsText] = useState(
    (initialSymptom?.image_urls || []).join('\n')
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const sanitizeDateInput = (raw: string): string => {
    if (!raw) return '';
    const parts = raw.split('-');
    if (parts[0] && parts[0].length > 4) parts[0] = parts[0].slice(0, 4);
    return parts.join('-');
  };

  const handleTimeBlur = () => {
    const normalized = normalize24HourTime(symptomTime);
    if (normalized) {
      setSymptomTime(normalized);
    }
  };

  // 증상명 실시간 자동완성 후보
  const autoCompleteList = useMemo(() => {
    const q = symptomName.trim().toLowerCase();
    if (!q) return [];
    return suggestions
      .filter(
        (s) =>
          s.symptom_name.toLowerCase().includes(q) &&
          s.symptom_name.toLowerCase() !== q
      )
      .slice(0, 6);
  }, [symptomName, suggestions]);

  // 현재 선택한 부위의 자주 입력된 증상 우선 + 전체 TOP
  const quickSymptomChips = useMemo(() => {
    const samePart = suggestions.filter((s) => s.body_part === bodyPart);
    const others = suggestions.filter((s) => s.body_part !== bodyPart);
    return [...samePart, ...others].slice(0, 10);
  }, [suggestions, bodyPart]);

  // medical_records 목록 로드 (최근 40건 클라이언트 필터링)
  useEffect(() => {
    let cancelled = false;
    setIsLoadingMed(true);

    supabase
      .from('medical_records')
      .select('id, visit_date, hospital_name, diagnosis')
      .is('deleted_at', null)
      .order('visit_date', { ascending: false })
      .limit(40)
      .then(({ data, error }) => {
        if (cancelled) return;
        setMedOptions(error ? [] : ((data || []) as MedicalRecordOption[]));
        setIsLoadingMed(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredMedOptions = useMemo(() => {
    const q = medSearch.trim().toLowerCase();
    if (!q) return medOptions.slice(0, 8);
    return medOptions
      .filter((m) =>
        [m.visit_date, m.hospital_name || '', m.diagnosis || ''].some((t) =>
          t.toLowerCase().includes(q)
        )
      )
      .slice(0, 8);
  }, [medOptions, medSearch]);

  const toggleCommaItem = (
    currentText: string,
    setter: (v: string) => void,
    token: string,
    stripHash = false
  ) => {
    const list = currentText
      .split(',')
      .map((s) => (stripHash ? s.trim().replace(/^#+/, '') : s.trim()))
      .filter(Boolean);
    const next = list.includes(token)
      ? list.filter((s) => s !== token)
      : [...list, token];
    setter(next.join(', '));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isValidFourDigitDate(symptomDate)) {
      return setErrorMsg('발생일을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }

    let normalizedSymptomTime: string | null = null;
    if (symptomTime.trim()) {
      normalizedSymptomTime = normalize24HourTime(symptomTime);
      if (!normalizedSymptomTime) {
        return setErrorMsg(
          '발생 시각은 24시간 형식(00:00~23:59)으로 입력하세요. (예: 14:20)'
        );
      }
    }

    const trimmedName = symptomName.trim().replace(/\s+/g, ' ');
    if (!trimmedName) {
      return setErrorMsg('증상명을 입력해 주세요.');
    }

    if (endedDate) {
      if (!isValidFourDigitDate(endedDate)) {
        return setErrorMsg(
          '종료일을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.'
        );
      }
      if (endedDate < symptomDate) {
        return setErrorMsg('종료일은 발생일보다 빠를 수 없습니다.');
      }
    }

    let parsedDuration: number | null = null;
    if (durationMin.trim()) {
      const n = Number.parseInt(durationMin.trim(), 10);
      if (Number.isNaN(n) || n <= 0) {
        return setErrorMsg('지속 시간(분)은 1 이상의 정수로 입력하세요.');
      }
      parsedDuration = n;
    }

    const triggers = Array.from(
      new Set(
        triggersText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    const tags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((s) => s.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );
    const imageUrls = imageUrlsText
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);

    for (const url of imageUrls) {
      if (!/^https?:\/\//i.test(url)) {
        return setErrorMsg(
          `사진 URL은 http:// 또는 https://로 시작해야 합니다. (${url})`
        );
      }
    }

    const finalStatus: SymptomStatus =
      endedDate && status === '진행중' ? '종료' : status;

    const payload = {
      symptom_date: symptomDate,
      symptom_time: normalizedSymptomTime,
      body_part: bodyPart,
      symptom_name: trimmedName,
      severity,
      status: finalStatus,
      ended_date: endedDate || null,
      duration_min: parsedDuration,
      triggers,
      description: description.trim() || null,
      action_taken: actionTaken.trim() || null,
      medical_record_id: medicalRecordId,
      image_urls: imageUrls,
      tags,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('symptom_logs')
          .update(payload)
          .eq('id', initialSymptom!.id)
      : await supabase.from('symptom_logs').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`증상 저장 실패: ${error.message}`);
      return;
    }

    onSaved(
      isEdit
        ? `"${trimmedName}" 증상 기록이 수정되었습니다.`
        : `"${trimmedName}" 증상이 기록되었습니다.`
    );
  };

  const handleSoftDelete = async () => {
    if (!initialSymptom) return;
    if (
      !window.confirm(
        `${initialSymptom.symptom_date} "${initialSymptom.symptom_name}" 증상 기록을 삭제할까요?`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('symptom_logs')
      .update({ deleted_at: makeSafeDeletedAt(initialSymptom.created_at) })
      .eq('id', initialSymptom.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`증상 삭제 실패: ${error.message}`);
      return;
    }

    onSaved(`"${initialSymptom.symptom_name}" 증상 기록이 삭제되었습니다.`);
  };

  const activeTriggers = new Set(
    triggersText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const activeTags = new Set(
    tagsText
      .split(',')
      .map((s) => s.trim().replace(/^#+/, ''))
      .filter(Boolean)
  );
  const previewUrls = imageUrlsText
    .split('\n')
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u));

  const inputCls =
    'w-full bg-white border border-[#cdded9] focus:border-teal-700 rounded-xl px-3 py-2 text-xs text-slate-900 outline-none placeholder:text-slate-400';
  const labelCls = 'block text-[11px] font-extrabold text-teal-900 mb-1';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-[#f8fbfa] text-slate-800 rounded-3xl shadow-2xl border-2 border-[#cfe0dc] w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="bg-[#eaf4f2] border-b border-[#cfe0dc] px-5 sm:px-6 py-4 flex items-center justify-between shrink-0">
          <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
            <HeartPulse className="w-5 h-5 text-rose-600" />
            {isEdit ? '증상 기록 편집' : '새 증상 기록'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="overflow-y-auto p-5 sm:p-6 space-y-4 flex-1"
        >
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-300 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. 발생일시 · 부위 · 증상명 · 강도 */}
          <div className="bg-white border border-[#d9e7e4] rounded-2xl p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-extrabold text-teal-900">
                    발생일 *
                  </label>
                  <div className="flex items-center gap-2 text-[10px] font-extrabold text-teal-700">
                    <button
                      type="button"
                      onClick={() => setSymptomDate(getLocalDateString(-1))}
                      className="hover:underline cursor-pointer"
                    >
                      어제
                    </button>
                    <button
                      type="button"
                      onClick={() => setSymptomDate(getLocalDateString(0))}
                      className="hover:underline cursor-pointer"
                    >
                      오늘
                    </button>
                  </div>
                </div>
                <input
                  type="date"
                  required
                  min="1900-01-01"
                  max="9999-12-31"
                  value={symptomDate}
                  onChange={(e) =>
                    setSymptomDate(sanitizeDateInput(e.target.value))
                  }
                  className={`${inputCls} font-mono font-bold`}
                />
              </div>

              {/* 발생 시각 (24시간제 HH:MM 직접 입력) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-extrabold text-teal-900">
                    발생 시각 (24시간 · 선택)
                  </label>
                  <div className="flex items-center gap-2 text-[10px] font-extrabold text-teal-700">
                    <button
                      type="button"
                      onClick={() => setSymptomTime(getLocalTimeString())}
                      className="hover:underline cursor-pointer"
                    >
                      지금 시각
                    </button>
                    {symptomTime && (
                      <button
                        type="button"
                        onClick={() => setSymptomTime('')}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        비우기
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={5}
                  value={symptomTime}
                  onChange={(e) =>
                    setSymptomTime(format24HourTimeInput(e.target.value))
                  }
                  onBlur={handleTimeBlur}
                  placeholder="예: 14:20"
                  className={`${inputCls} font-mono font-bold`}
                />
              </div>
            </div>

            {/* 신체 부위 */}
            <div>
              <label className={labelCls}>신체 부위 · 계통 *</label>
              <div className="flex flex-wrap gap-1.5">
                {BODY_PARTS.map((bp) => (
                  <button
                    key={bp}
                    type="button"
                    onClick={() => setBodyPart(bp)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
                      bodyPart === bp
                        ? 'bg-teal-700 text-white border-teal-800 shadow-2xs'
                        : 'bg-[#f4f9f8] text-slate-600 border-[#d6e4e1] hover:border-teal-400'
                    }`}
                  >
                    {bp}
                  </button>
                ))}
              </div>
            </div>

            {/* 증상명 + 자동완성 + 단골 증상 칩 */}
            <div className="space-y-2">
              <label className={labelCls}>증상명 *</label>
              <div className="relative">
                <input
                  type="text"
                  required
                  autoFocus={!isEdit}
                  value={symptomName}
                  onChange={(e) => setSymptomName(e.target.value)}
                  placeholder="예: 왼쪽 옆구리 일시 통증, 속쓰림, 편두통, 목 따가움"
                  className={`${inputCls} text-sm font-bold`}
                />

                {autoCompleteList.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-teal-300 rounded-xl shadow-lg overflow-hidden">
                    {autoCompleteList.map((sug) => (
                      <button
                        key={`${sug.body_part}-${sug.symptom_name}`}
                        type="button"
                        onClick={() => {
                          setSymptomName(sug.symptom_name);
                          setBodyPart(sug.body_part);
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs hover:bg-[#edf6f4] flex items-center justify-between border-b last:border-b-0 border-slate-100 cursor-pointer"
                      >
                        <span className="font-bold text-slate-800">
                          <span className="text-teal-700 mr-1.5">
                            [{sug.body_part}]
                          </span>
                          {sug.symptom_name}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">
                          {sug.occurrence_count}회
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {quickSymptomChips.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
                    <Sparkles className="w-3 h-3 text-amber-500" /> 기존 기록:
                  </span>
                  {quickSymptomChips.map((sug) => (
                    <button
                      key={`${sug.body_part}-${sug.symptom_name}`}
                      type="button"
                      onClick={() => {
                        setBodyPart(sug.body_part);
                        setSymptomName(sug.symptom_name);
                      }}
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#f1f7f6] hover:bg-teal-100 text-teal-900 border border-[#d4e4e0] cursor-pointer"
                    >
                      {sug.symptom_name}
                      <span className="ml-1 opacity-60 text-[10px]">
                        ({sug.occurrence_count})
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 증상 강도 1~5 */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-extrabold text-teal-900">
                  증상 강도 (1~5, 선택 · 재클릭 시 미지정)
                </label>
                <span className="text-[11px] font-bold text-slate-500">
                  {severity
                    ? `${severity}단계 (${SEVERITY_META[severity].label})`
                    : '미지정'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((lv) => {
                  const selected = severity === lv;
                  const meta = SEVERITY_META[lv];
                  return (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => setSeverity(selected ? null : lv)}
                      className={`py-2 px-1 rounded-xl text-center border cursor-pointer transition-all ${
                        selected
                          ? `${meta.badgeClass} ring-2 ring-slate-700/30 font-black`
                          : 'bg-[#f8fbfa] text-slate-500 border-[#d6e4e1] hover:border-slate-400 font-bold'
                      }`}
                    >
                      <div className="font-mono text-sm leading-none">{lv}</div>
                      <div className="text-[10px] mt-1 truncate">
                        {meta.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. 경과 상태 · 종료일 · 지속 시간 */}
          <div className="bg-white border border-[#d9e7e4] rounded-2xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
              <div className="sm:col-span-4">
                <label className={labelCls}>경과 상태 *</label>
                <div className="flex gap-1.5">
                  {SYMPTOM_STATUSES.map((st) => {
                    const selected = status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatus(st)}
                        className={`flex-1 py-2 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
                          selected
                            ? SYMPTOM_STATUS_META[st].badgeClass
                            : 'bg-[#f8fbfa] text-slate-500 border-[#d6e4e1]'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-4">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-extrabold text-teal-900">
                    종료일 (당일 단발성은 비움)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const today = getLocalDateString(0);
                      setEndedDate(today >= symptomDate ? today : symptomDate);
                      if (status === '진행중') setStatus('종료');
                    }}
                    className="text-[10px] font-extrabold text-teal-700 hover:underline cursor-pointer"
                  >
                    오늘 종료
                  </button>
                </div>
                <input
                  type="date"
                  min={symptomDate || '1900-01-01'}
                  max="9999-12-31"
                  value={endedDate}
                  onChange={(e) =>
                    setEndedDate(sanitizeDateInput(e.target.value))
                  }
                  className={`${inputCls} font-mono font-bold`}
                />
              </div>

              <div className="sm:col-span-4">
                <label className={labelCls}>대략적 지속 시간 (분, 선택)</label>
                <input
                  type="number"
                  min={1}
                  value={durationMin}
                  onChange={(e) => setDurationMin(e.target.value)}
                  placeholder="예: 30"
                  className={`${inputCls} font-mono font-bold`}
                />
                <div className="mt-1 flex flex-wrap gap-1">
                  {[10, 30, 60, 120].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDurationMin(String(m))}
                      className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-teal-100 text-[10px] font-bold text-slate-600 cursor-pointer"
                    >
                      {m < 60 ? `${m}분` : `${m / 60}시간`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 3. 유발 요인 · 세부 양상 · 대처 · 의료 기록 연결 */}
          <div className="bg-white border border-[#d9e7e4] rounded-2xl p-4 space-y-3.5">
            <div>
              <label className={labelCls}>추정 유발 요인 (쉼표 구분, 선택)</label>
              <input
                type="text"
                value={triggersText}
                onChange={(e) => setTriggersText(e.target.value)}
                placeholder="예: 식후, 커피, 수면부족"
                className={inputCls}
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {QUICK_TRIGGERS.map((tr) => {
                  const active = activeTriggers.has(tr);
                  return (
                    <button
                      key={tr}
                      type="button"
                      onClick={() =>
                        toggleCommaItem(triggersText, setTriggersText, tr)
                      }
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer transition-colors ${
                        active
                          ? 'bg-amber-600 text-white border-amber-700'
                          : 'bg-amber-50/70 text-amber-900 border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      + {tr}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>
                  세부 양상 · 체온/혈압 등 자유 메모
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="예: 점심 식사 직후 왼쪽 옆구리가 콕콕 찌르는 느낌, 15분 뒤 완화됨"
                  className={`${inputCls} leading-relaxed resize-y`}
                />
              </div>

              <div>
                <label className={labelCls}>대처 · 복용 내용</label>
                <textarea
                  rows={3}
                  value={actionTaken}
                  onChange={(e) => setActionTaken(e.target.value)}
                  placeholder="예: 따뜻한 물 마시고 휴식, 타이레놀 1정 복용"
                  className={`${inputCls} leading-relaxed resize-y`}
                />
              </div>
            </div>

            {/* 기존 의료 기록(medical_records) 연동 */}
            <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-sky-900">
                  <Stethoscope className="w-3.5 h-3.5" /> 병원 진료 기록 연결
                  (선택)
                </span>
                {medicalRecordId && (
                  <button
                    type="button"
                    onClick={() => {
                      setMedicalRecordId(null);
                      setLinkedRecordLabel('');
                    }}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    연결 해제
                  </button>
                )}
              </div>

              {medicalRecordId ? (
                <div className="px-3 py-2 rounded-xl bg-white border border-sky-300 text-xs font-extrabold text-slate-800">
                  {linkedRecordLabel || '연결된 진료 기록'}
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={medSearch}
                    onFocus={() => setShowMedDropdown(true)}
                    onBlur={() =>
                      setTimeout(() => setShowMedDropdown(false), 180)
                    }
                    onChange={(e) => {
                      setMedSearch(e.target.value);
                      setShowMedDropdown(true);
                    }}
                    placeholder="병원명, 진단명, 방문일 검색 (클릭 시 최근 진료 표시)..."
                    className={`${inputCls} pl-8`}
                  />

                  {showMedDropdown && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-sky-300 rounded-xl shadow-lg max-h-44 overflow-y-auto">
                      {isLoadingMed ? (
                        <div className="p-2.5 text-xs text-slate-400 flex items-center gap-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> 진료
                          목록 불러오는 중...
                        </div>
                      ) : filteredMedOptions.length === 0 ? (
                        <div className="p-2.5 text-xs text-slate-400">
                          일치하는 진료 기록이 없습니다.
                        </div>
                      ) : (
                        filteredMedOptions.map((m) => {
                          const label = [
                            m.visit_date,
                            m.hospital_name,
                            m.diagnosis,
                          ]
                            .filter(Boolean)
                            .join(' · ');
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onMouseDown={() => {
                                setMedicalRecordId(m.id);
                                setLinkedRecordLabel(label);
                                setMedSearch('');
                                setShowMedDropdown(false);
                              }}
                              className="w-full text-left px-3 py-2 text-xs hover:bg-sky-50 border-b last:border-b-0 border-slate-100 cursor-pointer"
                            >
                              <span className="font-mono font-bold text-sky-700 mr-2">
                                {m.visit_date}
                              </span>
                              <span className="font-bold text-slate-800">
                                {m.hospital_name || '병원명 미상'}
                              </span>
                              {m.diagnosis && (
                                <span className="text-slate-500 ml-1.5">
                                  ({m.diagnosis})
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 4. 태그 · 사진 URL */}
          <div className="bg-white border border-[#d9e7e4] rounded-2xl p-4 space-y-3">
            <div>
              <label className={labelCls}>태그 (쉼표 구분, 기간·증상 묶음용)</label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="예: 2026-12-감기증상, 식후불편"
                className={inputCls}
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {QUICK_SYMPTOM_TAGS.map((tag) => {
                  const active = activeTags.has(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        toggleCommaItem(tagsText, setTagsText, tag, true)
                      }
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer transition-colors ${
                        active
                          ? 'bg-teal-700 text-white border-teal-800'
                          : 'bg-[#f4f9f8] text-slate-600 border-[#d6e4e1] hover:bg-teal-50'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1 text-[11px] font-extrabold text-teal-900 mb-1">
                <ImageIcon className="w-3.5 h-3.5" /> 상태 기록 사진 URL
                (줄바꿈 구분, 선택)
              </label>
              <textarea
                rows={2}
                value={imageUrlsText}
                onChange={(e) => setImageUrlsText(e.target.value)}
                placeholder="https://..."
                className={`${inputCls} font-mono leading-relaxed resize-y`}
              />
              {previewUrls.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {previewUrls.map((url, idx) => (
                    <img
                      key={`${url}-${idx}`}
                      src={url}
                      alt={`미리보기 ${idx + 1}`}
                      className="w-16 h-12 rounded-lg object-cover border border-[#cdded9] bg-slate-100"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 하단 버튼 */}
          <div className="flex items-center justify-between pt-2 border-t border-[#d6e4e1]">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting || isSaving}
                  onClick={handleSoftDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  증상 삭제
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-200 hover:bg-slate-300 rounded-xl cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSaving || isDeleting}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isEdit ? '수정 저장' : '증상 기록'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}