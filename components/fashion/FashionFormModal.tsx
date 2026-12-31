'use client';

import { useState } from 'react';
import {
  X,
  Save,
  Trash2,
  Plus,
  Heart,
  Star,
  Ruler,
  Scissors,
  Loader2,
  AlertCircle,
  Code2,
  LayoutList,
  Image as ImageIcon,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type FashionItem,
  type FashionStatus,
  type FashionCategory,
  type FashionSeason,
  FASHION_STATUSES,
  FASHION_CATEGORIES,
  FASHION_SEASONS,
  QUICK_FITS,
  QUICK_COLORS,
  QUICK_MATERIALS,
  QUICK_FASHION_TAGS,
  STATUS_META,
  SEASON_META,
  MEASUREMENT_PRESETS,
  SETUP_MEASUREMENT_TEMPLATE,
  sortSeasons,
  getLocalDateString,
  isValidFourDigitDate,
  makeSafeDeletedAt,
  hasNestedMeasurements,
} from '@/lib/fashionTypes';

type MeasureRow = {
  uid: number;
  key: string;
  value: string;
};

type Props = {
  initialItem: FashionItem | null;
  defaultStatus: FashionStatus;
  onClose: () => void;
  onSaved: (message: string) => void;
};

let mSeq = 1;
const nextMUid = () => mSeq++;

function flatObjectToRows(obj: Record<string, unknown>): MeasureRow[] {
  return Object.entries(obj).map(([k, v]) => ({
    uid: nextMUid(),
    key: k,
    value:
      v === null || v === undefined
        ? ''
        : typeof v === 'object'
        ? JSON.stringify(v)
        : String(v),
  }));
}

function rowsToMeasurementObject(rows: MeasureRow[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const r of rows) {
    const k = r.key.trim();
    const v = r.value.trim();
    if (!k || !v) continue;
    if (/^-?[0-9]+(\.[0-9]+)?$/.test(v)) {
      out[k] = Number(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/** '면(70)', '폴리에스터(30%)', '울 80%' 등에서 기본 소재명만 추출 */
function extractBaseMaterial(token: string): string {
  return token
    .trim()
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/\s*\d+(?:\.\d+)?\s*%?\s*$/, '')
    .trim();
}

export default function FashionFormModal({
  initialItem,
  defaultStatus,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialItem);

  const [status, setStatus] = useState<FashionStatus>(
    initialItem?.status || defaultStatus
  );
  const [category, setCategory] = useState<FashionCategory>(
    initialItem?.category || '상의'
  );
  const [subCategory, setSubCategory] = useState(
    initialItem?.sub_category || ''
  );
  const [seasons, setSeasons] = useState<FashionSeason[]>(() =>
    sortSeasons(initialItem?.seasons || [])
  );

  const [name, setName] = useState(initialItem?.name || '');
  const [brand, setBrand] = useState(initialItem?.brand || '');
  const [colorsText, setColorsText] = useState(
    (initialItem?.colors || []).join(', ')
  );
  const [sizeLabel, setSizeLabel] = useState(initialItem?.size_label || '');
  const [fit, setFit] = useState(initialItem?.fit || '');
  const [materialsText, setMaterialsText] = useState(
    (initialItem?.materials || []).join(', ')
  );

  // 실측 사이즈 (단일 키-값 편집기 vs 셋업용 중첩 JSON 편집기)
  const startsNested = hasNestedMeasurements(initialItem?.measurements);
  const [measureMode, setMeasureMode] = useState<'kv' | 'json'>(
    startsNested ? 'json' : 'kv'
  );
  const [measureRows, setMeasureRows] = useState<MeasureRow[]>(() =>
    startsNested ? [] : flatObjectToRows(initialItem?.measurements || {})
  );
  const [measureRawJson, setMeasureRawJson] = useState<string>(() =>
    JSON.stringify(initialItem?.measurements || {}, null, 2)
  );

  // 가격 · 구매 · 처분
  const [priceKrw, setPriceKrw] = useState(
    initialItem?.price_krw !== null && initialItem?.price_krw !== undefined
      ? String(initialItem.price_krw)
      : ''
  );
  const [purchaseDate, setPurchaseDate] = useState(
    initialItem?.purchase_date || ''
  );
  const [purchasePlace, setPurchasePlace] = useState(
    initialItem?.purchase_place || ''
  );
  const [productUrl, setProductUrl] = useState(initialItem?.product_url || '');
  const [disposedDate, setDisposedDate] = useState(
    initialItem?.disposed_date || ''
  );

  // 평가 · 즐겨찾기 · 메모 · 사진 · 태그
  const [priority, setPriority] = useState<number | null>(
    initialItem?.priority ?? null
  );
  const [rating, setRating] = useState<number | null>(
    initialItem?.rating ?? null
  );
  const [isFavorite, setIsFavorite] = useState<boolean>(
    Boolean(initialItem?.is_favorite)
  );
  const [memo, setMemo] = useState(initialItem?.memo || '');
  const [imageUrlsText, setImageUrlsText] = useState(
    (initialItem?.image_urls || []).join('\n')
  );
  const [tagsText, setTagsText] = useState(
    (initialItem?.tags || []).join(', ')
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isWishlistStatus = status === '관심' || status === '구입예정';

  const sanitizeDateInput = (raw: string): string => {
    if (!raw) return '';
    const parts = raw.split('-');
    if (parts[0] && parts[0].length > 4) parts[0] = parts[0].slice(0, 4);
    return parts.join('-');
  };

  const toggleSeason = (s: FashionSeason) => {
    setSeasons((prev) =>
      sortSeasons(
        prev.includes(s) ? prev.filter((item) => item !== s) : [...prev, s]
      )
    );
  };

  const toggleCommaChip = (
    current: string,
    setter: (v: string) => void,
    token: string,
    stripHash = false
  ) => {
    const list = current
      .split(',')
      .map((s) => (stripHash ? s.trim().replace(/^#+/, '') : s.trim()))
      .filter(Boolean);
    const next = list.includes(token)
      ? list.filter((s) => s !== token)
      : [...list, token];
    setter(next.join(', '));
  };

  /** 혼용률 표기(예: 면(70), 폴리에스터(30))를 고려한 소재 칩 토글 */
  const toggleMaterialChip = (material: string) => {
    const list = materialsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = list.some((item) => extractBaseMaterial(item) === material);
    const next = exists
      ? list.filter((item) => extractBaseMaterial(item) !== material)
      : [...list, material];
    setMaterialsText(next.join(', '));
  };

  const handleToggleMeasureMode = (nextMode: 'kv' | 'json') => {
    if (nextMode === measureMode) return;
    setErrorMsg('');

    if (nextMode === 'json') {
      const obj = rowsToMeasurementObject(measureRows);
      setMeasureRawJson(JSON.stringify(obj, null, 2));
      setMeasureMode('json');
    } else {
      try {
        const parsed = JSON.parse(measureRawJson.trim() || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          setErrorMsg('measurements JSON은 객체({...}) 형태여야 합니다.');
          return;
        }
        if (hasNestedMeasurements(parsed)) {
          setErrorMsg(
            '셋업 상/하의처럼 중첩된 실측 데이터는 JSON 편집 모드에서 수정해 주세요.'
          );
          return;
        }
        setMeasureRows(flatObjectToRows(parsed));
        setMeasureMode('kv');
      } catch {
        setErrorMsg('JSON 문법 오류가 있어 간편 편집으로 전환할 수 없습니다.');
      }
    }
  };

  const handleApplyMeasurementPreset = () => {
    setErrorMsg('');
    if (category === '셋업') {
      setMeasureRawJson(JSON.stringify(SETUP_MEASUREMENT_TEMPLATE, null, 2));
      setMeasureMode('json');
      return;
    }

    const keys = MEASUREMENT_PRESETS[category] || ['총장', '가로', '세로'];
    setMeasureMode('kv');
    setMeasureRows((prev) => {
      const existing = new Set(prev.map((r) => r.key.trim()));
      const additions = keys
        .filter((k) => !existing.has(k))
        .map((k) => ({ uid: nextMUid(), key: k, value: '' }));
      return [...prev, ...additions];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = name.trim().replace(/\s+/g, ' ');
    if (!trimmedName) {
      return setErrorMsg('아이템명을 입력해 주세요.');
    }

    // 가격 검증 (1원 단위 정수 허용)
    let parsedPrice: number | null = null;
    if (priceKrw.trim()) {
      const cleaned = priceKrw.replace(/,/g, '').trim();
      if (!/^\d+$/.test(cleaned)) {
        return setErrorMsg('가격은 0 이상의 원 단위 정수로 입력하세요.');
      }
      parsedPrice = Number.parseInt(cleaned, 10);
    }

    // 날짜 검증
    if (purchaseDate && !isValidFourDigitDate(purchaseDate)) {
      return setErrorMsg('구매일을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }
    if (disposedDate && !isValidFourDigitDate(disposedDate)) {
      return setErrorMsg('처분일을 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }
    if (purchaseDate && disposedDate && disposedDate < purchaseDate) {
      return setErrorMsg('처분일은 구매일보다 빠를 수 없습니다.');
    }

    // URL 검증
    const trimmedUrl = productUrl.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      return setErrorMsg('상품 URL은 http:// 또는 https://로 시작해야 합니다.');
    }

    // 실측 JSONB 검증
    let finalMeasurements: Record<string, unknown> = {};
    if (measureMode === 'json') {
      try {
        const parsed = JSON.parse(measureRawJson.trim() || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return setErrorMsg(
            '실측 사이즈(measurements)는 JSON 객체({...}) 형태여야 합니다.'
          );
        }
        finalMeasurements = parsed;
      } catch {
        return setErrorMsg('실측 사이즈 JSON 형식이 올바르지 않습니다.');
      }
    } else {
      finalMeasurements = rowsToMeasurementObject(measureRows);
    }

    // 이미지 URL 배열 검증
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

    const colors = Array.from(
      new Set(
        colorsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
    const materials = Array.from(
      new Set(
        materialsText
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

    const finalStatus: FashionStatus =
      disposedDate && (status === '보유중' || status === '처분고려')
        ? '처분'
        : status;

    const payload = {
      status: finalStatus,
      category,
      sub_category: subCategory.trim() || null,
      seasons: sortSeasons(seasons),
      name: trimmedName,
      brand: brand.trim() || null,
      colors,
      size_label: sizeLabel.trim() || null,
      fit: fit.trim() || null,
      measurements: finalMeasurements,
      materials,
      price_krw: parsedPrice,
      purchase_date: purchaseDate || null,
      purchase_place: purchasePlace.trim() || null,
      product_url: trimmedUrl || null,
      disposed_date: disposedDate || null,
      priority,
      rating,
      is_favorite: isFavorite,
      memo: memo.trim() || null,
      image_urls: imageUrls,
      tags,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('fashion_items')
          .update(payload)
          .eq('id', initialItem!.id)
      : await supabase.from('fashion_items').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`저장 실패: ${error.message}`);
      return;
    }

    onSaved(
      isEdit
        ? `"${trimmedName}" 정보가 수정되었습니다.`
        : `"${trimmedName}" 아이템이 장부에 등록되었습니다.`
    );
  };

  const handleSoftDelete = async () => {
    if (!initialItem) return;
    if (
      !window.confirm(
        `"${initialItem.name}" 아이템을 장부에서 삭제(Soft Delete)할까요?`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('fashion_items')
      .update({ deleted_at: makeSafeDeletedAt(initialItem.created_at) })
      .eq('id', initialItem.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`삭제 실패: ${error.message}`);
      return;
    }

    onSaved(`"${initialItem.name}" 아이템이 삭제되었습니다.`);
  };

  const activeColorSet = new Set(
    colorsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const activeMaterialBaseSet = new Set(
    materialsText
      .split(',')
      .map((s) => extractBaseMaterial(s))
      .filter(Boolean)
  );
  const activeTagSet = new Set(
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
    'w-full bg-white border border-[#d6c5ab] focus:border-[#162030] rounded-lg px-3 py-2 text-xs text-[#1c2330] outline-none placeholder:text-stone-400';
  const labelCls = 'block text-[11px] font-extrabold text-[#5c4627] mb-1';

  return (
    <div className="fixed inset-0 z-50 bg-[#0d131d]/75 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-[#fbf8f2] text-[#1c2330] rounded-2xl shadow-2xl border-2 border-[#c8b28e] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="bg-[#162030] text-[#f6efe2] border-b-2 border-[#b08d57] px-5 sm:px-6 py-4 flex items-center justify-between shrink-0">
          <h2 className="font-serif text-lg sm:text-xl font-bold flex items-center gap-2">
            <Scissors className="w-5 h-5 text-[#c9a86a]" />
            {isEdit ? '의복 사양서 편집' : '새 아이템 장부 등록'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="overflow-y-auto p-5 sm:p-6 space-y-5 flex-1"
        >
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold p-3 rounded-lg">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. 상태 · 카테고리 · 계절 · 즐겨찾기 */}
          <div className="bg-[#f4eee3] border border-[#dfd0b8] rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1.5">
                <label className={labelCls}>보유 · 위시 상태 *</label>
                <div className="flex flex-wrap gap-1.5">
                  {FASHION_STATUSES.map((st) => {
                    const selected = status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatus(st)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer transition-all ${
                          selected
                            ? `${STATUS_META[st].badgeClass} ring-2 ring-[#162030]/35`
                            : 'bg-white text-stone-600 border-[#d6c5ab] hover:border-[#9e8053]'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsFavorite((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                  isFavorite
                    ? 'bg-[#7c2d36] text-white border-[#5e1f27]'
                    : 'bg-white text-stone-600 border-[#d6c5ab] hover:border-[#7c2d36]'
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`}
                />
                {isFavorite ? '최애템 / 핵심 위시 ON' : '최애템 즐겨찾기'}
              </button>
            </div>

            {/* 15종 카테고리 */}
            <div>
              <label className={labelCls}>카테고리 (대분류 15종) *</label>
              <div className="flex flex-wrap gap-1.5">
                {FASHION_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold border cursor-pointer transition-colors ${
                      category === cat
                        ? 'bg-[#162030] text-[#f3dfb6] border-[#162030]'
                        : 'bg-white text-stone-600 border-[#d6c5ab] hover:border-[#162030]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* 계절 & 소분류 */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
              <div className="sm:col-span-6">
                <label className={labelCls}>착용 계절 (복수 선택 · 봄→겨울 자동 정렬)</label>
                <div className="flex flex-wrap gap-1.5">
                  {FASHION_SEASONS.map((s) => {
                    const active = seasons.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleSeason(s)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer transition-all ${
                          active
                            ? `${SEASON_META[s]} ring-1 ring-[#162030]/30`
                            : 'bg-white text-stone-500 border-[#d6c5ab]'
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() =>
                      setSeasons(
                        seasons.length === 4 ? [] : [...FASHION_SEASONS]
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-[#7c5d32] hover:underline cursor-pointer"
                  >
                    {seasons.length === 4 ? '전체 해제' : '사계절'}
                  </button>
                </div>
              </div>

              <div className="sm:col-span-6">
                <label className={labelCls}>소분류 (sub_category, 선택)</label>
                <input
                  type="text"
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  placeholder="예: 트렌치코트, 옥스퍼드 셔츠, 데님팬츠, 로퍼, 볼캡"
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* 2. 기본 제품 정보 (이름 · 브랜드 · 사이즈 · 핏 · 색상 · 소재) */}
          <div className="bg-white border border-[#dfd0b8] rounded-xl p-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label className={labelCls}>아이템명 (name) *</label>
                <input
                  type="text"
                  required
                  autoFocus={!isEdit}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="예: 993 그레이 / 울 블레이저"
                  className={`${inputCls} text-sm font-bold`}
                />
              </div>

              <div className="sm:col-span-3">
                <label className={labelCls}>브랜드 (brand)</label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="예: 뉴발란스, 폴로"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelCls}>표기 사이즈</label>
                <input
                  type="text"
                  value={sizeLabel}
                  onChange={(e) => setSizeLabel(e.target.value)}
                  placeholder="L / 105 / 270"
                  className={`${inputCls} font-mono font-bold`}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelCls}>핏감 (fit)</label>
                <input
                  type="text"
                  value={fit}
                  onChange={(e) => setFit(e.target.value)}
                  placeholder="레귤러 / 와이드"
                  className={inputCls}
                />
              </div>
            </div>

            {/* 핏 빠른 선택 */}
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] font-bold text-stone-400 mr-1">
                핏 빠른 선택:
              </span>
              {QUICK_FITS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFit(fit === f ? '' : f)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                    fit === f
                      ? 'bg-[#162030] text-[#f3dfb6] border-[#162030]'
                      : 'bg-[#faf6ef] text-stone-600 border-[#e0d2bc]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            {/* 색상 & 소재 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              <div>
                <label className={labelCls}>색상 (쉼표 구분)</label>
                <input
                  type="text"
                  value={colorsText}
                  onChange={(e) => setColorsText(e.target.value)}
                  placeholder="예: 네이비, 화이트"
                  className={inputCls}
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {QUICK_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        toggleCommaChip(colorsText, setColorsText, c)
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                        activeColorSet.has(c)
                          ? 'bg-[#162030] text-white border-[#162030]'
                          : 'bg-[#faf6ef] text-stone-600 border-[#e0d2bc]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={labelCls}>주요 소재 (쉼표 구분, 혼용률 표기 가능)</label>
                <input
                  type="text"
                  value={materialsText}
                  onChange={(e) => setMaterialsText(e.target.value)}
                  placeholder="예: 면(70), 폴리에스터(30) 또는 울, 나일론"
                  className={inputCls}
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {QUICK_MATERIALS.map((mat) => (
                    <button
                      key={mat}
                      type="button"
                      onClick={() => toggleMaterialChip(mat)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                        activeMaterialBaseSet.has(mat)
                          ? 'bg-[#234737] text-white border-[#234737]'
                          : 'bg-[#faf6ef] text-stone-600 border-[#e0d2bc]'
                      }`}
                    >
                      {mat}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 3. 테일러 실측 사이즈 (measurements JSONB) */}
          <div className="bg-white border border-[#d6c4a7] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#5c4627]">
                  <Ruler className="w-4 h-4 text-[#9a7641]" /> 실측 사이즈
                  (measurements, cm/mm)
                </label>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  셋업(상/하의 중첩)은 프리셋 또는 JSON 편집 모드를 사용하세요.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleApplyMeasurementPreset}
                  className="px-2.5 py-1 rounded-md text-[11px] font-extrabold bg-[#f3e7d1] hover:bg-[#e8d5b3] text-[#6d4f22] border border-[#d1b484] cursor-pointer"
                >
                  [{category}] 실측 프리셋 채우기
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleMeasureMode('kv')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                    measureMode === 'kv'
                      ? 'bg-[#162030] text-[#f3dfb6] border-[#162030]'
                      : 'bg-white text-stone-600 border-[#d6c5ab]'
                  }`}
                >
                  <LayoutList className="w-3 h-3" /> 간편 입력
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleMeasureMode('json')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                    measureMode === 'json'
                      ? 'bg-[#162030] text-[#f3dfb6] border-[#162030]'
                      : 'bg-white text-stone-600 border-[#d6c5ab]'
                  }`}
                >
                  <Code2 className="w-3 h-3" /> JSON
                </button>
              </div>
            </div>

            {measureMode === 'json' ? (
              <textarea
                rows={5}
                value={measureRawJson}
                onChange={(e) => setMeasureRawJson(e.target.value)}
                placeholder='{"총장": 72, "어깨너비": 48, "가슴단면": 56}'
                className={`${inputCls} font-mono leading-relaxed resize-y`}
              />
            ) : (
              <div className="space-y-2">
                {measureRows.map((row) => (
                  <div
                    key={row.uid}
                    className="grid grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      value={row.key}
                      onChange={(e) =>
                        setMeasureRows((prev) =>
                          prev.map((r) =>
                            r.uid === row.uid ? { ...r, key: e.target.value } : r
                          )
                        )
                      }
                      placeholder="부위 (예: 총장, 어깨너비)"
                      className={`col-span-6 ${inputCls} font-bold`}
                    />
                    <input
                      type="text"
                      value={row.value}
                      onChange={(e) =>
                        setMeasureRows((prev) =>
                          prev.map((r) =>
                            r.uid === row.uid
                              ? { ...r, value: e.target.value }
                              : r
                          )
                        )
                      }
                      placeholder="치수 (예: 72, 48.5)"
                      className={`col-span-5 ${inputCls} font-mono font-bold`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setMeasureRows((prev) =>
                          prev.filter((r) => r.uid !== row.uid)
                        )
                      }
                      className="col-span-1 flex justify-center text-stone-400 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setMeasureRows((prev) => [
                      ...prev,
                      { uid: nextMUid(), key: '', value: '' },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#faf6ef] hover:bg-[#efe6d6] text-[#5c4627] border border-dashed border-[#c7b08a] text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> 실측 항목 추가
                </button>
              </div>
            )}
          </div>

          {/* 4. 가격 · 구매처 · 구매일 · 처분일 · 상품 URL */}
          <div className="bg-white border border-[#dfd0b8] rounded-xl p-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3">
                <label className={labelCls}>
                  {isWishlistStatus ? '예상 · 목표가 (원)' : '실구매가 (원)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={priceKrw}
                  onChange={(e) => setPriceKrw(e.target.value)}
                  placeholder="예: 129900"
                  className={`${inputCls} font-mono font-bold`}
                />
              </div>

              <div className="sm:col-span-3">
                <label className={labelCls}>구매처 · 판매처</label>
                <input
                  type="text"
                  value={purchasePlace}
                  onChange={(e) => setPurchasePlace(e.target.value)}
                  placeholder="무신사, 29CM, 크림, 공홈"
                  className={inputCls}
                />
              </div>

              <div className="sm:col-span-3">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-extrabold text-[#5c4627]">
                    구매일 (선택)
                  </label>
                  <button
                    type="button"
                    onClick={() => setPurchaseDate(getLocalDateString(0))}
                    className="text-[10px] font-extrabold text-[#8f6c38] hover:underline cursor-pointer"
                  >
                    오늘
                  </button>
                </div>
                <input
                  type="date"
                  min="1900-01-01"
                  max="9999-12-31"
                  value={purchaseDate}
                  onChange={(e) =>
                    setPurchaseDate(sanitizeDateInput(e.target.value))
                  }
                  className={`${inputCls} font-mono font-bold`}
                />
              </div>

              <div className="sm:col-span-3">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-extrabold text-[#5c4627]">
                    처분일 (선택)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const today = getLocalDateString(0);
                      setDisposedDate(
                        purchaseDate && today < purchaseDate
                          ? purchaseDate
                          : today
                      );
                      if (status === '보유중' || status === '처분고려') {
                        setStatus('처분');
                      }
                    }}
                    className="text-[10px] font-extrabold text-stone-500 hover:underline cursor-pointer"
                  >
                    오늘 처분
                  </button>
                </div>
                <input
                  type="date"
                  min={purchaseDate || '1900-01-01'}
                  max="9999-12-31"
                  value={disposedDate}
                  onChange={(e) =>
                    setDisposedDate(sanitizeDateInput(e.target.value))
                  }
                  className={`${inputCls} font-mono font-bold`}
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>
                상품 페이지 URL (위시 · 실측 재확인 · 세탁법 참고용)
              </label>
              <input
                type="url"
                value={productUrl}
                onChange={(e) => setProductUrl(e.target.value)}
                placeholder="https://..."
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>

          {/* 5. 우선순위 / 만족도 · 메모 · 태그 · 사진 URL */}
          <div className="bg-white border border-[#dfd0b8] rounded-xl p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* 위시 우선순위 (1~5) */}
              <div>
                <label className={labelCls}>
                  구매 우선순위 (관심·구입예정용 1~5, 높을수록 시급)
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((lv) => {
                    const active = priority === lv;
                    return (
                      <button
                        key={lv}
                        type="button"
                        onClick={() => setPriority(active ? null : lv)}
                        className={`py-2 rounded-lg font-mono text-xs font-extrabold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#7c2d36] text-white border-[#5c1e26]'
                            : 'bg-[#faf6ef] text-stone-500 border-[#dfd2bc] hover:border-[#7c2d36]'
                        }`}
                      >
                        P{lv}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 착용 만족도 (1~5) */}
              <div>
                <label className={labelCls}>
                  착용 만족도 (보유·처분용 1~5, 재클릭 시 해제)
                </label>
                <div className="bg-[#faf6ef] border border-[#dfd2bc] rounded-lg px-3 py-1.5 flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((lv) => (
                      <button
                        key={lv}
                        type="button"
                        onClick={() => setRating(rating === lv ? null : lv)}
                        className="p-0.5 cursor-pointer hover:scale-110 transition-transform"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            rating !== null && lv <= rating
                              ? 'text-[#b08d57] fill-[#b08d57]'
                              : 'text-stone-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-xs font-bold text-stone-500">
                    {rating ? `${rating}.0` : '미평가'}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <label className={labelCls}>
                테일러 메모 (사이즈 팁, 착화감, 세탁 주의사항 등)
              </label>
              <textarea
                rows={3}
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="예: 반업 추천 / 드라이클리닝 필수 / 가을 트렌치 이너로 활용"
                className={`${inputCls} leading-relaxed resize-y`}
              />
            </div>

            <div>
              <label className={labelCls}>
                태그 · 코디 묶음 (쉼표 구분, 예: 출근룩, 코디:가을데일리)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="출근룩, 코디:가을데일리"
                className={inputCls}
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {QUICK_FASHION_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      toggleCommaChip(tagsText, setTagsText, tag, true)
                    }
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                      activeTagSet.has(tag)
                        ? 'bg-[#162030] text-[#f3dfb6] border-[#162030]'
                        : 'bg-[#faf6ef] text-stone-600 border-[#dfd2bc]'
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1 text-[11px] font-extrabold text-[#5c4627] mb-1">
                <ImageIcon className="w-3.5 h-3.5" /> 제품 사진 · 착용샷 URL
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
                      className="w-16 h-12 rounded-md object-cover border border-[#d6c5ab] bg-stone-100"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 하단 버튼 */}
          <div className="flex items-center justify-between pt-3 border-t border-dashed border-[#cfb995]">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting || isSaving}
                  onClick={handleSoftDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  아이템 삭제
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-stone-600 bg-stone-200 hover:bg-stone-300 rounded-lg cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSaving || isDeleting}
                className="inline-flex items-center gap-1.5 px-6 py-2 text-xs font-extrabold text-[#f7eedc] bg-[#162030] hover:bg-[#233249] border border-[#b08d57] rounded-lg cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5 text-[#c9a86a]" />
                )}
                {isEdit ? '수정 저장' : '장부에 등록'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}