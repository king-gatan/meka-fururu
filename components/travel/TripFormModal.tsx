'use client';

import { useState } from 'react';
import {
  X,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  PlaneTakeoff,
  Star,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type TripSummaryItem,
  type TripStatus,
  type TravelGroup,
  TRIP_STATUSES,
  TRAVEL_GROUPS,
  TRANSPORT_PRESETS,
  makeSafeDeletedAt,
} from '@/lib/travelTypes';

type Props = {
  initialTrip: TripSummaryItem | null;
  todayStr: string;
  onClose: () => void;
  onSaved: (tripId: string, message: string) => void;
  onDeleted: (tripId: string, message: string) => void;
};

export default function TripFormModal({
  initialTrip,
  todayStr,
  onClose,
  onSaved,
  onDeleted,
}: Props) {
  const isEdit = Boolean(initialTrip);

  const [title, setTitle] = useState(initialTrip?.title || '');
  const [status, setStatus] = useState<TripStatus>(
    initialTrip?.status || '완료'
  );
  const [startDate, setStartDate] = useState(
    initialTrip?.start_date || todayStr
  );
  const [endDate, setEndDate] = useState(initialTrip?.end_date || todayStr);
  const [countriesText, setCountriesText] = useState(
    (initialTrip?.countries || ['국내']).join(', ')
  );
  const [regionsText, setRegionsText] = useState(
    (initialTrip?.regions || []).join(', ')
  );
  const [travelGroup, setTravelGroup] = useState<TravelGroup>(
    initialTrip?.travel_group || '혼자'
  );
  const [headcount, setHeadcount] = useState<string>(
    String(initialTrip?.headcount ?? 1)
  );
  const [companionsText, setCompanionsText] = useState(
    (initialTrip?.companions || []).join(', ')
  );
  const [purpose, setPurpose] = useState(initialTrip?.purpose || '');
  const [selectedTransports, setSelectedTransports] = useState<string[]>(
    initialTrip?.transportation || []
  );
  const [customTransport, setCustomTransport] = useState('');
  const [rating, setRating] = useState<number | null>(
    initialTrip?.rating ?? null
  );
  const [comment, setComment] = useState(initialTrip?.comment || '');
  const [albumUrl, setAlbumUrl] = useState(initialTrip?.album_url || '');
  const [tagsText, setTagsText] = useState(
    (initialTrip?.tags || []).join(', ')
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleGroupChange = (nextGroup: TravelGroup) => {
    setTravelGroup(nextGroup);
    if (nextGroup === '혼자') {
      setHeadcount('1');
      setCompanionsText('');
    } else if (parseInt(headcount || '1', 10) < 2) {
      setHeadcount('2');
    }
  };

  const toggleTransport = (item: string) => {
    setSelectedTransports((prev) =>
      prev.includes(item) ? prev.filter((t) => t !== item) : [...prev, item]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedTitle = title.trim();
    if (!trimmedTitle) return setErrorMsg('여행 제목을 입력하세요.');
    if (!startDate || !endDate) {
      return setErrorMsg('여행 시작일과 종료일을 모두 선택하세요.');
    }
    if (endDate < startDate) {
      return setErrorMsg('여행 종료일은 시작일보다 빠를 수 없습니다.');
    }

    const countries = Array.from(
      new Set(
        countriesText
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean)
      )
    );
    if (countries.length === 0) {
      return setErrorMsg('여행 국가를 1개 이상 입력하세요. (예: 국내, 일본)');
    }

    const regions = Array.from(
      new Set(
        regionsText
          .split(',')
          .map((r) => r.trim())
          .filter(Boolean)
      )
    );

    const parsedHeadcount =
      travelGroup === '혼자' ? 1 : parseInt(headcount, 10);
    if (Number.isNaN(parsedHeadcount) || parsedHeadcount < 1) {
      return setErrorMsg('여행 인원은 1명 이상의 정수로 입력하세요.');
    }

    const companions =
      travelGroup === '혼자'
        ? []
        : Array.from(
            new Set(
              companionsText
                .split(',')
                .map((c) => c.trim())
                .filter(Boolean)
            )
          );

    const extraTransports = customTransport
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const transportation = Array.from(
      new Set([...selectedTransports, ...extraTransports])
    );

    const trimmedAlbumUrl = albumUrl.trim();
    if (trimmedAlbumUrl && !/^https?:\/\//i.test(trimmedAlbumUrl)) {
      return setErrorMsg('사진 앨범 링크는 http:// 또는 https://로 시작해야 합니다.');
    }

    const tags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const payload = {
      title: trimmedTitle,
      status,
      start_date: startDate,
      end_date: endDate,
      countries,
      regions,
      headcount: parsedHeadcount,
      travel_group: travelGroup,
      companions,
      purpose: purpose.trim() || null,
      transportation,
      rating,
      comment: comment.trim() || null,
      album_url: trimmedAlbumUrl || null,
      tags,
    };

    setIsSaving(true);
    const { data, error } = isEdit
      ? await supabase
          .from('trips')
          .update(payload)
          .eq('id', initialTrip!.id)
          .select('id')
          .single()
      : await supabase.from('trips').insert(payload).select('id').single();
    setIsSaving(false);

    if (error || !data) {
      setErrorMsg(`여행 기록 저장 실패: ${error?.message || '알 수 없는 오류'}`);
      return;
    }

    onSaved(
      data.id as string,
      isEdit ? `"${trimmedTitle}" 여행이 수정되었습니다.` : `"${trimmedTitle}" 여정이 등록되었습니다.`
    );
  };

  const handleSoftDelete = async () => {
    if (!initialTrip) return;
    if (
      !window.confirm(
        `"${initialTrip.title}" 여행 기록을 삭제할까요?\n(연결된 방문 스팟·지출 기록도 목록에서 함께 숨겨집니다.)`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('trips')
      .update({ deleted_at: makeSafeDeletedAt(initialTrip.created_at) })
      .eq('id', initialTrip.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`여행 삭제 실패: ${error.message}`);
      return;
    }

    onDeleted(initialTrip.id, `"${initialTrip.title}" 여행이 삭제되었습니다.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 항공 네이비 헤더 */}
        <div className="bg-gradient-to-r from-[#0f2942] to-[#164e78] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <PlaneTakeoff className="w-5 h-5 text-sky-300" />
            <div>
              <div className="text-[10px] font-mono tracking-[0.22em] text-sky-200 uppercase">
                FLIGHT REGISTRATION
              </div>
              <h2 className="text-base sm:text-lg font-black">
                {isEdit ? '여행 여정 편집' : '새 여행 여정 등록'}
              </h2>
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

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 제목 · 상태 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                여행 제목 (title) *
              </label>
              <input
                type="text"
                autoFocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 2026 오사카·나라 가을 여행"
                required
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-bold focus:border-[#0284c7] outline-none"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                여정 상태 *
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TripStatus)}
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
              >
                {TRIP_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {/* 출발일 · 귀국일 · 국가 · 지역 */}
            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                출발일 (start_date) *
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (!endDate || endDate < e.target.value) {
                    setEndDate(e.target.value);
                  }
                }}
                required
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                종료일 (end_date) *
              </label>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                국가 (쉼표 구분) *
              </label>
              <input
                type="text"
                value={countriesText}
                onChange={(e) => setCountriesText(e.target.value)}
                placeholder="국내 또는 일본, 스위스"
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold focus:border-[#0284c7] outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                세부 지역 (쉼표 구분)
              </label>
              <input
                type="text"
                value={regionsText}
                onChange={(e) => setRegionsText(e.target.value)}
                placeholder="예: 오사카, 나라"
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold focus:border-[#0284c7] outline-none"
              />
            </div>
          </div>

          {/* 동행 · 인원 · 목적 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-sky-50/50 border border-sky-100 rounded-xl p-3.5">
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                여행 그룹 *
              </label>
              <select
                value={travelGroup}
                onChange={(e) =>
                  handleGroupChange(e.target.value as TravelGroup)
                }
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold"
              >
                {TRAVEL_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                인원 (명) *
              </label>
              <input
                type="number"
                min={1}
                disabled={travelGroup === '혼자'}
                value={travelGroup === '혼자' ? '1' : headcount}
                onChange={(e) => setHeadcount(e.target.value)}
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-black text-center disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                동행자 이름 (쉼표 구분)
              </label>
              <input
                type="text"
                disabled={travelGroup === '혼자'}
                value={travelGroup === '혼자' ? '' : companionsText}
                onChange={(e) => setCompanionsText(e.target.value)}
                placeholder={
                  travelGroup === '혼자' ? '혼자 여행 시 미입력' : '예: 부모님, 동생'
                }
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs disabled:bg-slate-100"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                여행 목적
              </label>
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="예: 휴양, 식도락, 효도"
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          {/* 이동 수단 선택 */}
          <div className="space-y-2">
            <label className="block text-xs font-extrabold text-slate-600">
              주요 이동 수단 (transportation)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {TRANSPORT_PRESETS.map((tr) => {
                const active = selectedTransports.includes(tr);
                return (
                  <button
                    key={tr}
                    type="button"
                    onClick={() => toggleTransport(tr)}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0f2942] text-white border-[#0f2942]'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-sky-50'
                    }`}
                  >
                    {tr}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={customTransport}
              onChange={(e) => setCustomTransport(e.target.value)}
              placeholder="목록에 없는 이동 수단 추가 입력 (쉼표 구분, 선택)"
              className="w-full border border-slate-300 rounded-xl px-3 py-1.5 text-xs"
            />
          </div>

          {/* 만족도 평가 + 앨범 URL */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-600">
                만족도 (선택)
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating((prev) => (prev === n ? null : n))}
                    className="p-0.5 cursor-pointer hover:scale-110 transition-transform"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        rating !== null && n <= rating
                          ? 'text-amber-500 fill-amber-400'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-7">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                사진 앨범 링크 (album_url, 선택)
              </label>
              <input
                type="url"
                value={albumUrl}
                onChange={(e) => setAlbumUrl(e.target.value)}
                placeholder="https://photos.google.com/..."
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          {/* 여행 총평 · 회고 */}
          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              여행 총평 · 회고 코멘트 (comment)
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="가장 기억에 남았던 순간, 다음 여행에 참고할 팁 등을 적어보세요."
              className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#0284c7] outline-none resize-y"
            />
          </div>

          {/* 태그 */}
          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              태그 (쉼표 구분)
            </label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="예: 가을여행, 미식, 힐링"
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
            />
          </div>

          {initialTrip && (
            <div className="text-[11px] font-mono text-slate-500 bg-sky-50/70 border border-sky-200 rounded-xl px-3 py-2">
              대표 이미지 Storage 경로:{' '}
              <strong>meka-fururu/trips/{initialTrip.id}.jpg</strong>
            </div>
          )}

          {/* 하단 버튼 */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleSoftDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  여정 삭제
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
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
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#0f2942] hover:bg-[#164e78] rounded-xl cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isEdit ? '수정 저장' : '여정 등록'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}