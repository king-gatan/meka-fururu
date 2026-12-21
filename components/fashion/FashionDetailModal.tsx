'use client';

import { useState, useEffect } from 'react';
import {
  X,
  Pencil,
  Heart,
  Star,
  Ruler,
  ExternalLink,
  Calendar,
  Store,
  Tag,
  StickyNote,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  Archive,
  CheckCircle2,
  Loader2,
  Layers,
} from 'lucide-react';
import {
  type FashionItem,
  type FashionStatus,
  STATUS_META,
  SEASON_META,
  COLOR_SWATCH_MAP,
  formatKrw,
  formatKstDateTime,
} from '@/lib/fashionTypes';

type Props = {
  item: FashionItem;
  onClose: () => void;
  onEdit: (item: FashionItem) => void;
  onToggleFavorite: (item: FashionItem) => Promise<void>;
  onQuickStatusChange: (
    item: FashionItem,
    nextStatus: FashionStatus
  ) => Promise<void>;
};

export default function FashionDetailModal({
  item,
  onClose,
  onEdit,
  onToggleFavorite,
  onQuickStatusChange,
}: Props) {
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    setActiveImgIdx(0);
  }, [item.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const statusMeta = STATUS_META[item.status];
  const isWishlist = item.status === '관심' || item.status === '구입예정';
  const hasImages = item.image_urls.length > 0;
  const measurementEntries = Object.entries(item.measurements || {});

  const runAction = async (fn: () => Promise<void>) => {
    setIsUpdating(true);
    await fn();
    setIsUpdating(false);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#0d131d]/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#fbf8f2] text-[#1c2330] w-full max-w-2xl max-h-[92vh] rounded-2xl shadow-2xl border-2 border-[#c8b28e] flex flex-col overflow-hidden"
      >
        {/* 상단 사양서 헤더 */}
        <div className="px-5 sm:px-6 py-4 bg-[#162030] text-[#f6efe2] border-b-2 border-[#b08d57] flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`px-2.5 py-0.5 rounded-sm text-[11px] font-extrabold border ${statusMeta.badgeClass}`}
              >
                {item.status}
              </span>
              <span className="px-2 py-0.5 rounded-sm bg-white/10 border border-[#b08d57]/50 text-[#e6cfa3] text-[11px] font-bold">
                {item.category}
                {item.sub_category ? ` · ${item.sub_category}` : ''}
              </span>
              {item.size_label && (
                <span className="px-2 py-0.5 rounded-sm bg-[#b08d57]/20 border border-[#b08d57]/60 text-[#f3dfb6] font-mono text-[11px] font-extrabold">
                  SIZE {item.size_label}
                </span>
              )}
              {item.fit && (
                <span className="px-2 py-0.5 rounded-sm bg-white/10 text-slate-200 text-[11px] font-semibold">
                  {item.fit}
                </span>
              )}
            </div>

            {item.brand && (
              <div className="text-xs font-bold tracking-wider uppercase text-[#c9a86a]">
                {item.brand}
              </div>
            )}
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#fbf6ec] break-keep">
              {item.name}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => runAction(() => onToggleFavorite(item))}
              className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                item.is_favorite
                  ? 'bg-[#7c2d36] border-[#a8424d] text-[#f9d6da]'
                  : 'bg-white/10 border-white/20 text-slate-300 hover:text-white'
              }`}
              title={item.is_favorite ? '즐겨찾기 해제' : '최애템 / 핵심 위시 등록'}
            >
              <Heart
                className={`w-4 h-4 ${item.is_favorite ? 'fill-current' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={() => onEdit(item)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#b08d57] hover:bg-[#997845] text-[#141b26] text-xs font-extrabold cursor-pointer transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" /> 편집
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 본문 */}
        <div className="overflow-y-auto flex-1 p-5 sm:p-6 space-y-5">
          {/* 빠른 상태 전환 바 */}
          <div className="rounded-xl bg-[#f2ebe0] border border-dashed border-[#c5ae89] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#5e4b31]">
              {isWishlist
                ? '구매를 마쳤다면 옷장으로 바로 옮길 수 있습니다.'
                : item.status === '처분'
                ? '처분 아카이브에 보관 중인 아이템입니다.'
                : '아이템의 보유 상태를 빠르게 변경할 수 있습니다.'}
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {isWishlist ? (
                <>
                  {item.status === '관심' && (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() =>
                        runAction(() => onQuickStatusChange(item, '구입예정'))
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#7c2d36] hover:bg-[#64222a] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      구입예정 격상
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() =>
                      runAction(() => onQuickStatusChange(item, '보유중'))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#234737] hover:bg-[#193528] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {isUpdating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShoppingBag className="w-3.5 h-3.5" />
                    )}
                    구매 완료 → 옷장 이동
                  </button>
                </>
              ) : item.status === '보유중' ? (
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() =>
                    runAction(() => onQuickStatusChange(item, '처분고려'))
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#b08d57] hover:bg-[#967543] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  처분고려로 표시
                </button>
              ) : item.status === '처분고려' ? (
                <>
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() =>
                      runAction(() => onQuickStatusChange(item, '보유중'))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#234737] hover:bg-[#193528] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> 계속 보유
                  </button>
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() =>
                      runAction(() => onQuickStatusChange(item, '처분'))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-700 hover:bg-stone-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    <Archive className="w-3.5 h-3.5" /> 오늘 처분 완료
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() =>
                    runAction(() => onQuickStatusChange(item, '보유중'))
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#234737] hover:bg-[#193528] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  옷장으로 복원
                </button>
              )}
            </div>
          </div>

          {/* 사진 갤러리 */}
          {hasImages && (
            <div className="space-y-2">
              <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#ece5d8] border border-[#d6c5ab]">
                <img
                  src={item.image_urls[activeImgIdx] || item.image_urls[0]}
                  alt={`${item.name} 사진`}
                  className="w-full h-full object-contain bg-[#1a2230]/5"
                />
                {item.image_urls.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImgIdx(
                          (prev) =>
                            (prev - 1 + item.image_urls.length) %
                            item.image_urls.length
                        )
                      }
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-[#162030]/75 text-white cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImgIdx(
                          (prev) => (prev + 1) % item.image_urls.length
                        )
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-[#162030]/75 text-white cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <span className="absolute bottom-2.5 right-3 px-2 py-0.5 rounded bg-[#162030]/75 text-[#f3dfb6] font-mono text-[11px] font-bold">
                      {activeImgIdx + 1} / {item.image_urls.length}
                    </span>
                  </>
                )}
              </div>

              {item.image_urls.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {item.image_urls.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setActiveImgIdx(idx)}
                      className={`w-16 h-12 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                        idx === activeImgIdx
                          ? 'border-[#b08d57]'
                          : 'border-transparent opacity-60 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={url}
                        alt={`썸네일 ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 가격 · 평점/우선순위 · 구매/처분 메타 카드 */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="bg-white rounded-xl border border-[#dfd2bc] p-3">
              <div className="text-[10px] font-bold text-[#7d684c] uppercase tracking-wider">
                {isWishlist ? '예상 · 목표가' : '실구매가'}
              </div>
              <div className="font-mono text-sm font-black text-[#162030] mt-1">
                {formatKrw(item.price_krw)}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#dfd2bc] p-3">
              <div className="text-[10px] font-bold text-[#7d684c] uppercase tracking-wider">
                {isWishlist ? '구매 우선순위' : '착용 만족도'}
              </div>
              <div className="mt-1 font-mono text-sm font-black text-[#162030]">
                {isWishlist ? (
                  item.priority ? (
                    <span className="text-[#7c2d36]">P{item.priority} / 5</span>
                  ) : (
                    '-'
                  )
                ) : item.rating ? (
                  <span className="inline-flex items-center gap-1 text-[#b08d57]">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    {item.rating}.0 / 5
                  </span>
                ) : (
                  '-'
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#dfd2bc] p-3">
              <div className="text-[10px] font-bold text-[#7d684c] uppercase tracking-wider flex items-center gap-1">
                <Store className="w-3 h-3" /> 구매 · 판매처
              </div>
              <div className="text-xs font-extrabold text-[#162030] mt-1.5 truncate">
                {item.purchase_place || '-'}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#dfd2bc] p-3">
              <div className="text-[10px] font-bold text-[#7d684c] uppercase tracking-wider flex items-center gap-1">
                <Calendar className="w-3 h-3" />{' '}
                {item.disposed_date ? '처분일' : '구매일'}
              </div>
              <div className="font-mono text-xs font-extrabold text-[#162030] mt-1.5">
                {item.disposed_date || item.purchase_date || '-'}
              </div>
            </div>
          </div>

          {/* 계절 · 색상 · 소재 */}
          <div className="bg-white rounded-xl border border-[#dfd2bc] p-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="text-[10px] font-extrabold text-[#7d684c] uppercase tracking-wider mb-1.5">
                  착용 계절
                </div>
                <div className="flex flex-wrap gap-1">
                  {item.seasons.length > 0 ? (
                    item.seasons.map((s) => (
                      <span
                        key={s}
                        className={`px-2 py-0.5 rounded-sm font-bold border ${SEASON_META[s]}`}
                      >
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-stone-400">미지정</span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-extrabold text-[#7d684c] uppercase tracking-wider mb-1.5">
                  색상
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {item.colors.length > 0 ? (
                    item.colors.map((c) => {
                      const hex = COLOR_SWATCH_MAP[c];
                      return (
                        <span
                          key={c}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-[#f6f1e7] border border-[#ddd0bb] font-bold text-stone-800"
                        >
                          {hex && (
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-stone-400/70 shrink-0"
                              style={{ backgroundColor: hex }}
                            />
                          )}
                          {c}
                        </span>
                      );
                    })
                  ) : (
                    <span className="text-stone-400">미지정</span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-extrabold text-[#7d684c] uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  <Layers className="w-3 h-3" /> 주요 소재
                </div>
                <div className="flex flex-wrap gap-1">
                  {item.materials.length > 0 ? (
                    item.materials.map((mat) => (
                      <span
                        key={mat}
                        className="px-2 py-0.5 rounded-sm bg-[#eef2f6] text-[#283952] font-bold"
                      >
                        {mat}
                      </span>
                    ))
                  ) : (
                    <span className="text-stone-400">미기록</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 테일러 실측 사이즈표 (단일 키-값 + 셋업 중첩 지원) */}
          {measurementEntries.length > 0 && (
            <div className="bg-white rounded-xl border border-[#d6c4a7] overflow-hidden">
              <div className="px-4 py-2.5 bg-[#f3ece0] border-b border-dashed border-[#cbb592] flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#5c4627]">
                  <Ruler className="w-4 h-4 text-[#9a7641]" /> 테일러 실측
                  사이즈 (Measurements)
                </span>
                <span className="font-mono text-[10px] text-[#8a704a]">
                  UNIT: cm / mm
                </span>
              </div>

              <div className="p-4 space-y-3">
                {measurementEntries.some(
                  ([, v]) => v !== null && typeof v === 'object' && !Array.isArray(v)
                ) ? (
                  measurementEntries.map(([groupKey, groupVal]) => {
                    if (
                      groupVal !== null &&
                      typeof groupVal === 'object' &&
                      !Array.isArray(groupVal)
                    ) {
                      return (
                        <div key={groupKey} className="space-y-1.5">
                          <div className="text-xs font-extrabold text-[#162030]">
                            [{groupKey}]
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {Object.entries(
                              groupVal as Record<string, unknown>
                            ).map(([k, v]) => (
                              <div
                                key={k}
                                className="px-3 py-2 rounded-lg bg-[#faf6ef] border border-[#e5dac7]"
                              >
                                <div className="text-[10px] font-bold text-[#7d684c]">
                                  {k}
                                </div>
                                <div className="font-mono text-sm font-black text-[#162030] mt-0.5">
                                  {String(v)}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={groupKey}
                        className="inline-flex items-center gap-2 px-3 py-1.5 mr-2 rounded-lg bg-[#faf6ef] border border-[#e5dac7] text-xs"
                      >
                        <span className="font-bold text-[#7d684c]">
                          {groupKey}
                        </span>
                        <span className="font-mono font-black text-[#162030]">
                          {String(groupVal)}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {measurementEntries.map(([k, v]) => (
                      <div
                        key={k}
                        className="px-3 py-2 rounded-lg bg-[#faf6ef] border border-[#e5dac7]"
                      >
                        <div className="text-[10px] font-bold text-[#7d684c]">
                          {k}
                        </div>
                        <div className="font-mono text-sm font-black text-[#162030] mt-0.5">
                          {String(v)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 상품 페이지 링크 */}
          {item.product_url && (
            <a
              href={item.product_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#162030] hover:bg-[#1f2d42] text-[#f5ecdc] transition-colors"
            >
              <div className="min-w-0">
                <div className="text-[10px] font-bold tracking-wider uppercase text-[#c9a86a]">
                  PRODUCT LINK · 세탁법 · 상세 실측 확인
                </div>
                <div className="text-xs font-mono truncate mt-0.5 text-slate-200">
                  {item.product_url}
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-[#c9a86a] shrink-0" />
            </a>
          )}

          {/* 사이즈 팁 · 착화감 · 세탁 메모 */}
          {item.memo?.trim() && (
            <div className="bg-white rounded-xl border border-[#dfd2bc] p-4 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#6e5534]">
                <StickyNote className="w-3.5 h-3.5" /> 테일러 메모 (사이즈 팁 ·
                착화감 · 세탁 주의)
              </div>
              <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-wrap break-words">
                {item.memo}
              </p>
            </div>
          )}

          {/* 태그 */}
          {item.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[#8a704a]" />
              {item.tags.map((t) => (
                <span
                  key={t}
                  className="px-2.5 py-0.5 rounded-full bg-[#efe7d8] text-[#57452c] text-xs font-bold"
                >
                  #{t}
                </span>
              ))}
            </div>
          )}

          {/* 타임스탬프 */}
          <div className="pt-2 border-t border-dashed border-[#d8c8ae] flex flex-wrap justify-between text-[11px] font-mono text-stone-400">
            <span>CREATED: {formatKstDateTime(item.created_at)}</span>
            <span>UPDATED: {formatKstDateTime(item.updated_at)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}