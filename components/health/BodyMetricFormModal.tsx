'use client';

import { useState } from 'react';
import {
  X,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  Scale,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type BodyMetricItem,
  type MeasureType,
  type MeasureCondition,
  MEASURE_TYPES,
  MEASURE_CONDITIONS,
  getLocalDateString,
  getLocalTimeString,
  formatTimeShort,
  format24HourTimeInput,
  normalize24HourTime,
  isValidFourDigitDate,
  makeSafeDeletedAt,
} from '@/lib/healthTypes';

type Props = {
  initialMetric: BodyMetricItem | null;
  defaultDate: string;
  latestWeightKg: number | null;
  onClose: () => void;
  onSaved: (message: string) => void;
};

export default function BodyMetricFormModal({
  initialMetric,
  defaultDate,
  latestWeightKg,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialMetric);

  const [measuredDate, setMeasuredDate] = useState(
    initialMetric?.measured_date || defaultDate || getLocalDateString(0)
  );
  const [measuredTime, setMeasuredTime] = useState(
    formatTimeShort(initialMetric?.measured_time || null)
  );
  const [measureType, setMeasureType] = useState<MeasureType>(
    initialMetric?.measure_type || '체중계'
  );
  const [measureCondition, setMeasureCondition] =
    useState<MeasureCondition | null>(
      initialMetric?.measure_condition ?? (isEdit ? null : '기상직후')
    );

  const [weightKg, setWeightKg] = useState(
    initialMetric?.weight_kg !== null && initialMetric?.weight_kg !== undefined
      ? String(initialMetric.weight_kg)
      : ''
  );
  const [skeletalMuscleKg, setSkeletalMuscleKg] = useState(
    initialMetric?.skeletal_muscle_kg !== null &&
      initialMetric?.skeletal_muscle_kg !== undefined
      ? String(initialMetric.skeletal_muscle_kg)
      : ''
  );
  const [bodyFatKg, setBodyFatKg] = useState(
    initialMetric?.body_fat_kg !== null &&
      initialMetric?.body_fat_kg !== undefined
      ? String(initialMetric.body_fat_kg)
      : ''
  );
  const [bodyFatPct, setBodyFatPct] = useState(
    initialMetric?.body_fat_pct !== null &&
      initialMetric?.body_fat_pct !== undefined
      ? String(initialMetric.body_fat_pct)
      : ''
  );
  const [inbodyScore, setInbodyScore] = useState(
    initialMetric?.inbody_score !== null &&
      initialMetric?.inbody_score !== undefined
      ? String(initialMetric.inbody_score)
      : ''
  );
  const [memo, setMemo] = useState(initialMetric?.memo || '');

  const [showInbodyFields, setShowInbodyFields] = useState<boolean>(
    Boolean(
      initialMetric?.measure_type === '인바디' ||
        initialMetric?.measure_type === '건강검진' ||
        initialMetric?.skeletal_muscle_kg !== null ||
        initialMetric?.body_fat_kg !== null ||
        initialMetric?.body_fat_pct !== null ||
        initialMetric?.inbody_score !== null
    )
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleDateChange = (raw: string) => {
    if (!raw) {
      setMeasuredDate('');
      return;
    }
    const parts = raw.split('-');
    if (parts[0] && parts[0].length > 4) parts[0] = parts[0].slice(0, 4);
    setMeasuredDate(parts.join('-'));
  };

  const handleTimeBlur = () => {
    const normalized = normalize24HourTime(measuredTime);
    if (normalized) {
      setMeasuredTime(normalized);
    }
  };

  const handleSelectMeasureType = (mt: MeasureType) => {
    setMeasureType(mt);
    if (mt === '인바디' || mt === '건강검진') {
      setShowInbodyFields(true);
    }
  };

  const parseOptionalNumber = (
    raw: string,
    label: string,
    min: number,
    max: number,
    strictPositive = false,
    integerOnly = false
  ): { val: number | null; err?: string } => {
    const trimmed = raw.trim();
    if (!trimmed) return { val: null };
    const n = integerOnly ? Number.parseInt(trimmed, 10) : Number(trimmed);
    if (Number.isNaN(n) || (integerOnly && !/^\d+$/.test(trimmed))) {
      return { val: null, err: `${label} 값이 올바른 숫자가 아닙니다.` };
    }
    if (strictPositive && n <= 0) {
      return { val: null, err: `${label}은(는) 0보다 큰 값이어야 합니다.` };
    }
    if (n < min || n > max) {
      return {
        val: null,
        err: `${label}은(는) ${min}~${max} 범위여야 합니다.`,
      };
    }
    return { val: n };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isValidFourDigitDate(measuredDate)) {
      return setErrorMsg('측정일을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }

    let normalizedMeasuredTime: string | null = null;
    if (measuredTime.trim()) {
      normalizedMeasuredTime = normalize24HourTime(measuredTime);
      if (!normalizedMeasuredTime) {
        return setErrorMsg(
          '측정 시각은 24시간 형식(00:00~23:59)으로 입력하세요. (예: 07:30)'
        );
      }
    }

    const wRes = parseOptionalNumber(weightKg, '체중(kg)', 0.1, 500, true);
    if (wRes.err) return setErrorMsg(wRes.err);

    const smRes = parseOptionalNumber(
      skeletalMuscleKg,
      '골격근량(kg)',
      0.1,
      200,
      true
    );
    if (smRes.err) return setErrorMsg(smRes.err);

    const bfKgRes = parseOptionalNumber(bodyFatKg, '체지방량(kg)', 0, 300);
    if (bfKgRes.err) return setErrorMsg(bfKgRes.err);

    const bfPctRes = parseOptionalNumber(bodyFatPct, '체지방률(%)', 0, 100);
    if (bfPctRes.err) return setErrorMsg(bfPctRes.err);

    const scoreRes = parseOptionalNumber(
      inbodyScore,
      '인바디 점수',
      0,
      150,
      false,
      true
    );
    if (scoreRes.err) return setErrorMsg(scoreRes.err);

    if (
      wRes.val === null &&
      smRes.val === null &&
      bfKgRes.val === null &&
      bfPctRes.val === null
    ) {
      return setErrorMsg(
        '체중, 골격근량, 체지방량, 체지방률 중 최소 1개 이상의 측정값을 입력해 주세요.'
      );
    }

    const payload = {
      measured_date: measuredDate,
      measured_time: normalizedMeasuredTime,
      measure_type: measureType,
      measure_condition: measureCondition,
      weight_kg: wRes.val,
      skeletal_muscle_kg: smRes.val,
      body_fat_kg: bfKgRes.val,
      body_fat_pct: bfPctRes.val,
      inbody_score: scoreRes.val,
      memo: memo.trim() || null,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('body_metrics')
          .update(payload)
          .eq('id', initialMetric!.id)
      : await supabase.from('body_metrics').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`저장 실패: ${error.message}`);
      return;
    }

    onSaved(
      isEdit
        ? `${measuredDate} 신체 계측 기록이 수정되었습니다.`
        : `${measuredDate} 신체 계측 기록이 저장되었습니다.`
    );
  };

  const handleSoftDelete = async () => {
    if (!initialMetric) return;
    if (
      !window.confirm(
        `${initialMetric.measured_date} (${initialMetric.measure_type}${
          initialMetric.weight_kg ? ` · ${initialMetric.weight_kg}kg` : ''
        }) 계측 기록을 삭제할까요?`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('body_metrics')
      .update({ deleted_at: makeSafeDeletedAt(initialMetric.created_at) })
      .eq('id', initialMetric.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`삭제 실패: ${error.message}`);
      return;
    }

    onSaved(`${initialMetric.measured_date} 계측 기록이 삭제되었습니다.`);
  };

  const inputCls =
    'w-full bg-white border border-[#cdded9] focus:border-teal-700 rounded-xl px-3 py-2 text-xs text-slate-900 outline-none placeholder:text-slate-400';
  const labelCls = 'block text-[11px] font-extrabold text-teal-900 mb-1';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-[#f8fbfa] text-slate-800 rounded-3xl shadow-2xl border-2 border-[#cfe0dc] w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="bg-[#eaf4f2] border-b border-[#cfe0dc] px-5 sm:px-6 py-4 flex items-center justify-between shrink-0">
          <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
            <Scale className="w-5 h-5 text-teal-700" />
            {isEdit ? '체중 · 인바디 기록 편집' : '체중 · 인바디 기록'}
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

          {/* 1. 측정일 · 시각 · 수단 · 조건 */}
          <div className="bg-white border border-[#d9e7e4] rounded-2xl p-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-extrabold text-teal-900">
                    측정일 *
                  </label>
                  <div className="flex items-center gap-2 text-[10px] font-extrabold text-teal-700">
                    <button
                      type="button"
                      onClick={() => setMeasuredDate(getLocalDateString(-1))}
                      className="hover:underline cursor-pointer"
                    >
                      어제
                    </button>
                    <button
                      type="button"
                      onClick={() => setMeasuredDate(getLocalDateString(0))}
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
                  value={measuredDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className={`${inputCls} font-mono font-bold`}
                />
              </div>

              {/* 측정 시각 (24시간제 HH:MM 직접 입력) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-extrabold text-teal-900">
                    측정 시각 (24시간 · 선택)
                  </label>
                  <div className="flex items-center gap-2 text-[10px] font-extrabold text-teal-700">
                    <button
                      type="button"
                      onClick={() => setMeasuredTime(getLocalTimeString())}
                      className="hover:underline cursor-pointer"
                    >
                      지금 시각
                    </button>
                    {measuredTime && (
                      <button
                        type="button"
                        onClick={() => setMeasuredTime('')}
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
                  value={measuredTime}
                  onChange={(e) =>
                    setMeasuredTime(format24HourTimeInput(e.target.value))
                  }
                  onBlur={handleTimeBlur}
                  placeholder="예: 07:30"
                  className={`${inputCls} font-mono font-bold`}
                />
              </div>
            </div>

            {/* 측정 수단 */}
            <div>
              <label className={labelCls}>측정 수단 *</label>
              <div className="flex flex-wrap gap-1.5">
                {MEASURE_TYPES.map((mt) => (
                  <button
                    key={mt}
                    type="button"
                    onClick={() => handleSelectMeasureType(mt)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
                      measureType === mt
                        ? 'bg-teal-700 text-white border-teal-800'
                        : 'bg-[#f4f9f8] text-slate-600 border-[#d4e3e0] hover:border-teal-400'
                    }`}
                  >
                    {mt}
                  </button>
                ))}
              </div>
            </div>

            {/* 측정 조건 */}
            <div>
              <label className={labelCls}>측정 조건 (선택 · 재클릭 시 해제)</label>
              <div className="flex flex-wrap gap-1.5">
                {MEASURE_CONDITIONS.map((cond) => {
                  const selected = measureCondition === cond;
                  return (
                    <button
                      key={cond}
                      type="button"
                      onClick={() =>
                        setMeasureCondition(selected ? null : cond)
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                        selected
                          ? 'bg-slate-800 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-[#d4e3e0] hover:border-slate-400'
                      }`}
                    >
                      {cond}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. 체중 주요 입력 + 인바디 세부 체성분 */}
          <div className="bg-white border border-[#d9e7e4] rounded-2xl p-4 space-y-3.5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-extrabold text-teal-900">
                  체중 (kg)
                </label>
                {latestWeightKg !== null && !isEdit && (
                  <span className="text-[11px] font-mono font-bold text-slate-400">
                    직전 기록: {latestWeightKg.toFixed(2)}kg
                  </span>
                )}
              </div>
              <input
                type="number"
                step="0.01"
                min="0.1"
                max="500"
                autoFocus={!isEdit}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="예: 72.4"
                className="w-full bg-[#f4f9f8] border border-[#b9d4ce] focus:bg-white focus:border-teal-700 rounded-xl px-4 py-2.5 text-lg font-mono font-black text-slate-900 outline-none placeholder:text-slate-400 placeholder:font-normal placeholder:text-sm"
              />
            </div>

            {/* 인바디 · 체성분 펼치기 */}
            <div className="pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowInbodyFields((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-extrabold text-indigo-700 py-1 cursor-pointer"
              >
                <span>인바디 · 세부 체성분 (골격근량 / 체지방 / 점수)</span>
                {showInbodyFields ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {showInbodyFields && (
                <div className="grid grid-cols-2 gap-3 pt-2.5">
                  <div>
                    <label className={labelCls}>골격근량 (kg)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.1"
                      max="200"
                      value={skeletalMuscleKg}
                      onChange={(e) => setSkeletalMuscleKg(e.target.value)}
                      placeholder="예: 33.5"
                      className={`${inputCls} font-mono font-bold`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>체지방량 (kg)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="300"
                      value={bodyFatKg}
                      onChange={(e) => setBodyFatKg(e.target.value)}
                      placeholder="예: 14.2"
                      className={`${inputCls} font-mono font-bold`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>체지방률 (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={bodyFatPct}
                      onChange={(e) => setBodyFatPct(e.target.value)}
                      placeholder="예: 19.6"
                      className={`${inputCls} font-mono font-bold`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>인바디 점수 (0~150)</label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="150"
                      value={inbodyScore}
                      onChange={(e) => setInbodyScore(e.target.value)}
                      placeholder="예: 78"
                      className={`${inputCls} font-mono font-bold`}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 3. 메모 */}
          <div className="bg-white border border-[#d9e7e4] rounded-2xl p-4">
            <label className={labelCls}>메모 (특이사항 · 부종 · 기초 바이탈 등)</label>
            <textarea
              rows={2}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="예: 어제 야식 후 부종 있음 / 헬스장 인바디 측정"
              className={`${inputCls} leading-relaxed resize-y`}
            />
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
                  기록 삭제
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
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-teal-700 hover:bg-teal-800 rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isEdit ? '수정 저장' : '체중 저장'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}