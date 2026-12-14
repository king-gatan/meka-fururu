'use client';

import { useState, useMemo } from 'react';
import {
  Plus,
  MapPin,
  Utensils,
  Coffee,
  BedDouble,
  ShoppingBag,
  Compass,
  Star,
  ExternalLink,
  Pencil,
  Trash2,
  Save,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type TripSummaryItem,
  type TripSpotItem,
  type SpotType,
  SPOT_TYPES,
  SPOT_TYPE_BADGE,
  getTripDayNumber,
  makeSafeDeletedAt,
} from '@/lib/travelTypes';

type Props = {
  trip: TripSummaryItem;
  spots: TripSpotItem[];
  onChanged: (msg: string) => void;
};

function SpotIcon({ type }: { type: SpotType }) {
  switch (type) {
    case '식당':
      return <Utensils className="w-3.5 h-3.5" />;
    case '카페':
      return <Coffee className="w-3.5 h-3.5" />;
    case '숙소':
      return <BedDouble className="w-3.5 h-3.5" />;
    case '쇼핑':
      return <ShoppingBag className="w-3.5 h-3.5" />;
    case '장소':
      return <MapPin className="w-3.5 h-3.5" />;
    default:
      return <Compass className="w-3.5 h-3.5" />;
  }
}

export default function TripSpotsSection({ trip, spots, onChanged }: Props) {
  const [typeFilter, setTypeFilter] = useState<SpotType | 'ALL'>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingSpot, setEditingSpot] = useState<TripSpotItem | null>(null);

  const filteredSpots = useMemo(
    () =>
      typeFilter === 'ALL'
        ? spots
        : spots.filter((s) => s.spot_type === typeFilter),
    [spots, typeFilter]
  );

  // 일자별 그룹핑 (visit_date 오름차순 -> visit_order 오름차순)
  const groupedByDate = useMemo(() => {
    const map = new Map<string, TripSpotItem[]>();
    filteredSpots.forEach((spot) => {
      const list = map.get(spot.visit_date) || [];
      list.push(spot);
      map.set(spot.visit_date, list);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredSpots]);

  return (
    <div className="space-y-4">
      {/* 상단 필터 + 스팟 추가 버튼 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTypeFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
              typeFilter === 'ALL'
                ? 'bg-[#0f2942] text-white border-[#0f2942]'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-sky-50'
            }`}
          >
            전체 ({spots.length})
          </button>
          {SPOT_TYPES.map((st) => {
            const cnt = spots.filter((s) => s.spot_type === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setTypeFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                  typeFilter === st
                    ? 'bg-[#0284c7] text-white border-[#0284c7]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-sky-50'
                }`}
              >
                {st} ({cnt})
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingSpot(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0f2942] hover:bg-[#164e78] text-white text-xs font-extrabold shadow-xs cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> 스팟 추가
        </button>
      </div>

      {/* 일자별 타임라인 */}
      {groupedByDate.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl py-12 text-center space-y-2">
          <p className="text-sm font-bold text-slate-400">
            {spots.length === 0
              ? '아직 등록된 방문 장소·식당·숙소가 없습니다.'
              : '선택한 분류에 해당하는 스팟이 없습니다.'}
          </p>
          {spots.length === 0 && (
            <button
              type="button"
              onClick={() => {
                setEditingSpot(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0284c7] text-xs font-extrabold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> 첫 방문 스팟 기록하기
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([dateStr, daySpots]) => {
            const dayNo = getTripDayNumber(trip.start_date, dateStr);
            return (
              <div
                key={dateStr}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs"
              >
                <div className="bg-[#f0f6fc] border-b border-sky-100 px-4 py-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-[#0f2942] text-white font-mono text-[11px] font-black">
                      DAY {dayNo}
                    </span>
                    <span className="font-mono text-xs font-extrabold text-slate-700">
                      {dateStr}
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-slate-400">
                    {daySpots.length}곳
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {daySpots.map((spot) => (
                    <div
                      key={spot.id}
                      className="p-3.5 hover:bg-sky-50/40 transition-colors flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                            #{spot.visit_order}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${
                              SPOT_TYPE_BADGE[spot.spot_type]
                            }`}
                          >
                            <SpotIcon type={spot.spot_type} />
                            {spot.spot_type}
                          </span>
                          <span className="text-sm font-black text-slate-900">
                            {spot.name}
                          </span>
                          {spot.region && (
                            <span className="text-xs font-semibold text-slate-400">
                              · {spot.region}
                            </span>
                          )}
                          {spot.spot_type === '숙소' && spot.end_date && (
                            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                              체크아웃 {spot.end_date}
                            </span>
                          )}
                        </div>

                        {spot.memo?.trim() && (
                          <p className="text-xs text-slate-600 whitespace-pre-wrap leading-relaxed pl-1">
                            {spot.memo}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {spot.rating !== null && (
                            <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-amber-600">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                              {spot.rating}/5
                            </span>
                          )}
                          {spot.map_url && (
                            <a
                              href={spot.map_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0284c7] hover:underline"
                            >
                              지도 열기 <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {spot.tags.map((t) => (
                            <span
                              key={t}
                              className="text-[10px] font-bold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingSpot(spot);
                          setFormOpen(true);
                        }}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#0f2942] hover:bg-[#0f2942] hover:text-white text-slate-500 cursor-pointer shrink-0 transition-colors"
                        title="스팟 편집"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 스팟 추가 / 편집 서브 모달 */}
      {formOpen && (
        <SpotFormModal
          trip={trip}
          existingSpots={spots}
          initialSpot={editingSpot}
          onClose={() => {
            setFormOpen(false);
            setEditingSpot(null);
          }}
          onSaved={(msg) => {
            setFormOpen(false);
            setEditingSpot(null);
            onChanged(msg);
          }}
        />
      )}
    </div>
  );
}

/* =========================================================
 * 방문 스팟 UPSERT / 삭제 모달
 * ========================================================= */
function SpotFormModal({
  trip,
  existingSpots,
  initialSpot,
  onClose,
  onSaved,
}: {
  trip: TripSummaryItem;
  existingSpots: TripSpotItem[];
  initialSpot: TripSpotItem | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const isEdit = Boolean(initialSpot);

  const [spotType, setSpotType] = useState<SpotType>(
    initialSpot?.spot_type || '장소'
  );
  const [visitDate, setVisitDate] = useState(
    initialSpot?.visit_date || trip.start_date
  );
  const [endDate, setEndDate] = useState(initialSpot?.end_date || '');
  const [visitOrder, setVisitOrder] = useState<string>(() => {
    if (initialSpot) return String(initialSpot.visit_order);
    const sameDay = existingSpots.filter((s) => s.visit_date === trip.start_date);
    return String(sameDay.length + 1);
  });
  const [name, setName] = useState(initialSpot?.name || '');
  const [region, setRegion] = useState(
    initialSpot?.region || trip.regions[0] || ''
  );
  const [rating, setRating] = useState<number | null>(
    initialSpot?.rating ?? null
  );
  const [memo, setMemo] = useState(initialSpot?.memo || '');
  const [mapUrl, setMapUrl] = useState(initialSpot?.map_url || '');
  const [tagsText, setTagsText] = useState((initialSpot?.tags || []).join(', '));

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSpotTypeChange = (nextType: SpotType) => {
    setSpotType(nextType);
    if (nextType !== '숙소') {
      setEndDate('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = name.trim();
    if (!trimmedName) return setErrorMsg('장소·식당·숙소 이름을 입력하세요.');
    if (!visitDate) return setErrorMsg('방문 날짜를 선택하세요.');

    if (visitDate < trip.start_date || visitDate > trip.end_date) {
      return setErrorMsg(
        `방문 날짜는 여행 기간(${trip.start_date} ~ ${trip.end_date}) 내에 있어야 합니다.`
      );
    }

    const finalEndDate = spotType === '숙소' && endDate ? endDate : null;
    if (finalEndDate && finalEndDate < visitDate) {
      return setErrorMsg('체크아웃 날짜는 체크인 날짜보다 빠를 수 없습니다.');
    }
    if (finalEndDate && finalEndDate > trip.end_date) {
      return setErrorMsg(
        `체크아웃 날짜는 여행 종료일(${trip.end_date})을 초과할 수 없습니다.`
      );
    }

    const parsedOrder = parseInt(visitOrder || '1', 10);
    if (Number.isNaN(parsedOrder) || parsedOrder < 1) {
      return setErrorMsg('방문 순서는 1 이상의 정수로 입력하세요.');
    }

    const trimmedMapUrl = mapUrl.trim();
    if (trimmedMapUrl && !/^https?:\/\//i.test(trimmedMapUrl)) {
      return setErrorMsg('지도 링크는 http:// 또는 https://로 시작해야 합니다.');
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
      trip_id: trip.id,
      spot_type: spotType,
      visit_date: visitDate,
      end_date: finalEndDate,
      visit_order: parsedOrder,
      name: trimmedName,
      region: region.trim() || null,
      rating,
      memo: memo.trim() || null,
      map_url: trimmedMapUrl || null,
      tags,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('trip_spots')
          .update(payload)
          .eq('id', initialSpot!.id)
      : await supabase.from('trip_spots').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`스팟 저장 실패: ${error.message}`);
      return;
    }

    onSaved(
      isEdit ? `"${trimmedName}" 스팟이 수정되었습니다.` : `"${trimmedName}" 스팟이 추가되었습니다.`
    );
  };

  const handleDelete = async () => {
    if (!initialSpot) return;
    if (!window.confirm(`"${initialSpot.name}" 방문 스팟을 삭제할까요?`)) return;

    setIsDeleting(true);
    const { error } = await supabase
      .from('trip_spots')
      .update({ deleted_at: makeSafeDeletedAt(initialSpot.created_at) })
      .eq('id', initialSpot.id);
    setIsDeleting(false);

    if (error) {
      setErrorMsg(`스팟 삭제 실패: ${error.message}`);
      return;
    }

    onSaved(`"${initialSpot.name}" 스팟이 삭제되었습니다.`);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-slate-950/60 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[88vh] flex flex-col overflow-hidden"
      >
        <div className="bg-[#0f2942] text-white px-5 py-3.5 flex items-center justify-between shrink-0">
          <h3 className="text-sm sm:text-base font-extrabold">
            {isEdit ? '방문 스팟 편집' : '방문 스팟 추가'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-3.5">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 스팟 유형 */}
          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1.5">
              스팟 분류 *
            </label>
            <div className="grid grid-cols-6 gap-1.5">
              {SPOT_TYPES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleSpotTypeChange(st)}
                  className={`py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                    spotType === st
                      ? `${SPOT_TYPE_BADGE[st]} ring-1 ring-[#0f2942] border-[#0f2942]`
                      : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2.5">
            <div className="col-span-7">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                이름 (name) *
              </label>
              <input
                type="text"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: 도톤보리, 이치란 라멘, 호텔 닛코"
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold focus:border-[#0284c7] outline-none"
              />
            </div>

            <div className="col-span-5">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                세부 지역 (선택)
              </label>
              <input
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="예: 오사카 난바"
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
              />
            </div>

            <div className="col-span-5">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                {spotType === '숙소' ? '체크인 날짜 *' : '방문 날짜 *'}
              </label>
              <input
                type="date"
                value={visitDate}
                min={trip.start_date}
                max={trip.end_date}
                onChange={(e) => setVisitDate(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold"
              />
            </div>

            <div className="col-span-4">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                체크아웃 (숙소 전용)
              </label>
              <input
                type="date"
                disabled={spotType !== '숙소'}
                value={spotType === '숙소' ? endDate : ''}
                min={visitDate || trip.start_date}
                max={trip.end_date}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>

            <div className="col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                방문 순서
              </label>
              <input
                type="number"
                min={1}
                value={visitOrder}
                onChange={(e) => setVisitOrder(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-2 py-2 text-xs font-black text-center"
              />
            </div>
          </div>

          {/* 스팟 만족도 */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-600">
              스팟 만족도 (선택)
            </span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating((prev) => (prev === n ? null : n))}
                  className="p-0.5 cursor-pointer"
                >
                  <Star
                    className={`w-4 h-4 ${
                      rating !== null && n <= rating
                        ? 'text-amber-500 fill-amber-400'
                        : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              메모 (대표 메뉴 · 웨이팅 팁 · 숙소 후기)
            </label>
            <textarea
              rows={2}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-2.5 text-xs leading-relaxed outline-none focus:border-[#0284c7]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                지도 링크 (map_url)
              </label>
              <input
                type="url"
                value={mapUrl}
                onChange={(e) => setMapUrl(e.target.value)}
                placeholder="https://maps.google.com/..."
                className="w-full border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                태그 (쉼표 구분)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="예: 맛집, 재방문"
                className="w-full border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-extrabold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  삭제
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-extrabold text-white bg-[#0f2942] hover:bg-[#164e78] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                저장
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}