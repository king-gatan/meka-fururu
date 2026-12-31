'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  X,
  Save,
  Trash2,
  Plus,
  Search,
  Star,
  Store,
  ChefHat,
  Loader2,
  AlertCircle,
  Sparkles,
  Image as ImageIcon,
  Camera,
  Wand2,
  Clock,
  RotateCcw,
  Pencil,
  Check,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type MealItem,
  type MealType,
  type MealSourceType,
  type MenuSuggestion,
  MEAL_TYPES,
  MEAL_SOURCE_TYPES,
  MEAL_TYPE_META,
  QUICK_MEAL_TAGS,
  guessDefaultMealType,
  getLocalDateString,
  getLocalTimeString,
  formatTimeShort,
  normalize24HourTime,
  isValidFourDigitDate,
  makeSafeDeletedAt,
} from '@/lib/mealTypes';
import {
  MAX_MEAL_PHOTOS,
  type PreparedMealPhoto,
  type PhotoTimestampInfo,
  type MealPhotoAnalysisResponse,
  prepareMealPhoto,
  pickEarliestPhotoTimestamp,
} from '@/lib/mealPhotoUtils';

export type DuplicateSeed = {
  meal_type: MealType;
  source_type: MealSourceType;
  menu_items: string[];
  restaurant_id: string | null;
  restaurant_name: string | null;
  recipe_id: string | null;
  recipe_name: string | null;
  tags: string[];
};

type Props = {
  initialMeal: MealItem | null;
  duplicateSeed: DuplicateSeed | null;
  initialPhotoFiles?: File[];
  defaultDate: string;
  suggestions: MenuSuggestion[];
  onClose: () => void;
  onSaved: (message: string) => void;
};

type RestaurantOption = {
  id: string;
  title: string;
  place_type: string | null;
  food_type: string | null;
};

type RecipeOption = {
  id: string;
  name: string;
};

export default function MealFormModal({
  initialMeal,
  duplicateSeed,
  initialPhotoFiles,
  defaultDate,
  suggestions,
  onClose,
  onSaved,
}: Props) {
  const isEdit = Boolean(initialMeal);

  // 날짜 · 시각 · 끼니 · 출처
  const [mealDate, setMealDate] = useState<string>(
    initialMeal?.meal_date || defaultDate || getLocalDateString(0)
  );
  const [mealTime, setMealTime] = useState<string>(
    formatTimeShort(initialMeal?.meal_time || null)
  );
  const [mealType, setMealType] = useState<MealType>(
    initialMeal?.meal_type ||
      duplicateSeed?.meal_type ||
      guessDefaultMealType()
  );
  const [sourceType, setSourceType] = useState<MealSourceType>(
    initialMeal?.source_type || duplicateSeed?.source_type || '집밥'
  );

  // 메뉴 배열 + 입력창 + 인라인 칩 편집 상태
  const [menuItems, setMenuItems] = useState<string[]>(
    initialMeal?.menu_items || duplicateSeed?.menu_items || []
  );
  const [menuInput, setMenuInput] = useState('');
  const [editingChipIdx, setEditingChipIdx] = useState<number | null>(null);
  const [editingChipText, setEditingChipText] = useState('');

  // AI 식탁 사진 분석 상태 (A안: 분석 전용, DB/스토리지 미저장)
  const [photos, setPhotos] = useState<PreparedMealPhoto[]>([]);
  const [photoHint, setPhotoHint] = useState('');
  const [isPreparingPhotos, setIsPreparingPhotos] = useState(false);
  const [isAnalyzingPhotos, setIsAnalyzingPhotos] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [photoNotice, setPhotoNotice] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [uncertainNotes, setUncertainNotes] = useState<string[]>([]);
  const [detectedTimestamp, setDetectedTimestamp] =
    useState<PhotoTimestampInfo | null>(null);
  const [prevDateTimeBackup, setPrevDateTimeBackup] = useState<{
    date: string;
    time: string;
    mealType: MealType;
  } | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoUrlsRef = useRef<string[]>([]);
  const didAutoRunInitialRef = useRef(false);

  // 식당 / 레시피 선택 연동
  const [restaurantId, setRestaurantId] = useState<string | null>(
    initialMeal?.restaurant_id ?? duplicateSeed?.restaurant_id ?? null
  );
  const [restaurantName, setRestaurantName] = useState<string>(
    initialMeal?.restaurant_name ?? duplicateSeed?.restaurant_name ?? ''
  );
  const [restSearch, setRestSearch] = useState('');
  const [restResults, setRestResults] = useState<RestaurantOption[]>([]);
  const [isSearchingRest, setIsSearchingRest] = useState(false);

  const [recipeId, setRecipeId] = useState<string | null>(
    initialMeal?.recipe_id ?? duplicateSeed?.recipe_id ?? null
  );
  const [recipeName, setRecipeName] = useState<string>(
    initialMeal?.recipe_name ?? duplicateSeed?.recipe_name ?? ''
  );
  const [recipeSearch, setRecipeSearch] = useState('');
  const [recipeResults, setRecipeResults] = useState<RecipeOption[]>([]);
  const [isSearchingRecipe, setIsSearchingRecipe] = useState(false);

  // 부가 정보 (평점, 메모, 태그, 사진 URL)
  const [rating, setRating] = useState<number | null>(
    initialMeal?.rating ?? null
  );
  const [memo, setMemo] = useState(initialMeal?.memo || '');
  const [tagsText, setTagsText] = useState(
    (initialMeal?.tags || duplicateSeed?.tags || []).join(', ')
  );
  const [imageUrlsText, setImageUrlsText] = useState(
    (initialMeal?.image_urls || []).join('\n')
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // 언마운트 시 생성된 썸네일 ObjectURL 정리
  useEffect(() => {
    return () => {
      for (const url of photoUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      photoUrlsRef.current = [];
    };
  }, []);

  // 사진 분석 실행 (현재 큐 또는 전달받은 사진 배열 기준)
  const runPhotoAnalysis = useCallback(
    async (targetPhotos: PreparedMealPhoto[]) => {
      if (targetPhotos.length === 0) {
        setPhotoError('먼저 분석할 식탁 사진을 1장 이상 추가해 주세요.');
        return;
      }

      setIsAnalyzingPhotos(true);
      setPhotoError('');
      setPhotoNotice('');
      setUncertainNotes([]);

      try {
        const res = await fetch('/api/meals/analyze-photo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            images: targetPhotos.map((p) => ({
              data: p.base64,
              mimeType: p.mimeType,
            })),
            hint: photoHint.trim() || undefined,
            knownMenus: suggestions.slice(0, 60).map((s) => s.menu_item),
          }),
        });

        const data = (await res.json()) as MealPhotoAnalysisResponse & {
          error?: string;
        };

        if (!res.ok) {
          setPhotoError(data.error || 'AI 식탁 사진 분석에 실패했습니다.');
          return;
        }

        const extracted = Array.isArray(data.menu_items) ? data.menu_items : [];
        const notes = Array.isArray(data.uncertain_notes)
          ? data.uncertain_notes
          : [];

        setUncertainNotes(notes);

        if (extracted.length === 0) {
          setPhotoNotice(
            '사진에서 뚜렷한 음식을 찾지 못했습니다. 힌트를 입력해 재시도하거나 직접 메뉴를 입력해 주세요.'
          );
          return;
        }

        setMenuItems((prev) => {
          const next = [...prev];
          for (const m of extracted) {
            if (!next.includes(m)) next.push(m);
          }
          return next;
        });

        setPhotoNotice(
          `사진 ${targetPhotos.length}장에서 메뉴 ${extracted.length}건을 추출했습니다. 칩을 클릭해 바로 수정하거나 X로 제거할 수 있습니다.`
        );
      } catch (err: unknown) {
        setPhotoError(
          `네트워크 오류: ${err instanceof Error ? err.message : String(err)}`
        );
      } finally {
        setIsAnalyzingPhotos(false);
      }
    },
    [photoHint, suggestions]
  );

  // 사진 파일 큐에 추가 (리사이징 + EXIF/파일 시각 추출 + 끼니 자동 연동)
  const addPhotoFiles = useCallback(
    async (
      files: File[],
      options: { isFromPaste?: boolean; autoAnalyze?: boolean } = {}
    ) => {
      const { isFromPaste = false, autoAnalyze = false } = options;
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) {
        setPhotoError('이미지 파일(JPG, PNG, WebP 등)만 업로드할 수 있습니다.');
        return;
      }

      const remainingSlots = MAX_MEAL_PHOTOS - photos.length;
      if (remainingSlots <= 0) {
        setPhotoError(
          `한 끼 사진은 최대 ${MAX_MEAL_PHOTOS}장까지 업로드할 수 있습니다.`
        );
        return;
      }

      const toProcess = imageFiles.slice(0, remainingSlots);
      const overflowCount = imageFiles.length - toProcess.length;

      setIsPreparingPhotos(true);
      setPhotoError('');

      const prepared: PreparedMealPhoto[] = [];
      const failedMsgs: string[] = [];

      for (const file of toProcess) {
        try {
          const item = await prepareMealPhoto(file, isFromPaste);
          photoUrlsRef.current.push(item.previewUrl);
          prepared.push(item);
        } catch (err: unknown) {
          failedMsgs.push(
            err instanceof Error ? err.message : `${file.name} 처리 실패`
          );
        }
      }

      setIsPreparingPhotos(false);

      if (failedMsgs.length > 0) {
        setPhotoError(failedMsgs.join(' / '));
      } else if (overflowCount > 0) {
        setPhotoNotice(
          `최대 ${MAX_MEAL_PHOTOS}장까지만 지원되어 초과된 ${overflowCount}장은 제외되었습니다.`
        );
      }

      if (prepared.length === 0) return;

      const mergedPhotos = [...photos, ...prepared];
      setPhotos(mergedPhotos);

      // 사진 촬영/수정 시각 기반 날짜·시각·끼니 자동 제안 (신규 모드 자동 반영 + 되돌리기 지원)
      const earliestTs = pickEarliestPhotoTimestamp(mergedPhotos);
      if (earliestTs) {
        setDetectedTimestamp(earliestTs);
        if (!isEdit) {
          setPrevDateTimeBackup(
            (prev) => prev ?? { date: mealDate, time: mealTime, mealType }
          );
          setMealDate(earliestTs.date);
          setMealTime(earliestTs.time);
          setMealType(guessDefaultMealType(earliestTs.time));
        }
      }

      if (autoAnalyze) {
        await runPhotoAnalysis(mergedPhotos);
      }
    },
    [photos, isEdit, mealDate, mealTime, mealType, runPhotoAnalysis]
  );

  // 메인 페이지 [사진으로 기록] 버튼으로 전달된 초기 사진 자동 준비 & 분석
  useEffect(() => {
    if (
      !initialPhotoFiles ||
      initialPhotoFiles.length === 0 ||
      didAutoRunInitialRef.current
    ) {
      return;
    }
    didAutoRunInitialRef.current = true;
    addPhotoFiles(initialPhotoFiles, { isFromPaste: false, autoAnalyze: true });
  }, [initialPhotoFiles, addPhotoFiles]);

  // 모달이 열린 동안 Ctrl+V 이미지 붙여넣기 지원 (일반 텍스트 붙여넣기는 간섭 X)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items || []);
      const pastedImageFiles = items
        .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
        .map((it) => it.getAsFile())
        .filter((f): f is File => f !== null);

      if (pastedImageFiles.length === 0) return;
      e.preventDefault();
      addPhotoFiles(pastedImageFiles, { isFromPaste: true, autoAnalyze: false });
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [addPhotoFiles]);

  const removePhoto = (photoId: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === photoId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        photoUrlsRef.current = photoUrlsRef.current.filter(
          (u) => u !== target.previewUrl
        );
      }
      const next = prev.filter((p) => p.id !== photoId);
      setDetectedTimestamp(pickEarliestPhotoTimestamp(next));
      return next;
    });
  };

  const clearAllPhotos = () => {
    for (const p of photos) {
      URL.revokeObjectURL(p.previewUrl);
    }
    photoUrlsRef.current = [];
    setPhotos([]);
    setDetectedTimestamp(null);
    setUncertainNotes([]);
    setPhotoNotice('');
    setPhotoError('');
  };

  const handleApplyDetectedTimestamp = () => {
    if (!detectedTimestamp) return;
    setPrevDateTimeBackup(
      (prev) => prev ?? { date: mealDate, time: mealTime, mealType }
    );
    setMealDate(detectedTimestamp.date);
    setMealTime(detectedTimestamp.time);
    setMealType(guessDefaultMealType(detectedTimestamp.time));
  };

  const handleRestoreDateTime = () => {
    if (!prevDateTimeBackup) return;
    setMealDate(prevDateTimeBackup.date);
    setMealTime(prevDateTimeBackup.time);
    setMealType(prevDateTimeBackup.mealType);
    setPrevDateTimeBackup(null);
  };

  // 날짜 4자리 연도 제한 핸들러
  const handleDateChange = (raw: string) => {
    if (!raw) {
      setMealDate('');
      return;
    }
    const parts = raw.split('-');
    if (parts[0] && parts[0].length > 4) {
      parts[0] = parts[0].slice(0, 4);
    }
    setMealDate(parts.join('-'));
  };

  // 24시간제 식사 시각 입력 핸들러 (숫자 + 콜론만 허용, '2320' -> '23:20')
  const handleTimeInputChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9:]/g, '');
    const colonIdx = cleaned.indexOf(':');

    if (colonIdx !== -1) {
      const hPart = cleaned.slice(0, colonIdx).replace(/:/g, '').slice(0, 2);
      const mPart = cleaned.slice(colonIdx + 1).replace(/:/g, '').slice(0, 2);
      setMealTime(`${hPart}:${mPart}`);
      return;
    }

    const digits = cleaned.slice(0, 4);
    if (digits.length > 2) {
      setMealTime(`${digits.slice(0, 2)}:${digits.slice(2)}`);
    } else {
      setMealTime(digits);
    }
  };

  const handleTimeBlur = () => {
    const normalized = normalize24HourTime(mealTime);
    if (normalized) {
      setMealTime(normalized);
    }
  };

  // 메뉴 추가 (쉼표로 여러 개 한 번에 입력 지원)
  const addMenusFromString = (raw: string) => {
    const pieces = raw
      .split(',')
      .map((s) => s.trim().replace(/\s+/g, ' '))
      .filter(Boolean);
    if (pieces.length === 0) return;

    setMenuItems((prev) => {
      const next = [...prev];
      for (const p of pieces) {
        if (!next.includes(p)) next.push(p);
      }
      return next;
    });
    setMenuInput('');
  };

  const removeMenuAt = (idx: number) => {
    setMenuItems((prev) => prev.filter((_, i) => i !== idx));
    if (editingChipIdx === idx) {
      setEditingChipIdx(null);
      setEditingChipText('');
    }
  };

  const startEditingChip = (idx: number) => {
    setEditingChipIdx(idx);
    setEditingChipText(menuItems[idx] || '');
  };

  const commitEditingChip = () => {
    if (editingChipIdx === null) return;
    const cleaned = editingChipText.trim().replace(/\s+/g, ' ');
    setMenuItems((prev) => {
      if (!cleaned) {
        return prev.filter((_, i) => i !== editingChipIdx);
      }
      const next = prev.map((v, i) => (i === editingChipIdx ? cleaned : v));
      return Array.from(new Set(next));
    });
    setEditingChipIdx(null);
    setEditingChipText('');
  };

  // 입력값 기반 실시간 메뉴 자동완성 후보
  const filteredSuggestions = useMemo(() => {
    const q = menuInput.trim().toLowerCase();
    if (!q) return [];
    return suggestions
      .filter(
        (s) =>
          s.menu_item.toLowerCase().includes(q) &&
          !menuItems.includes(s.menu_item)
      )
      .slice(0, 8);
  }, [menuInput, suggestions, menuItems]);

  // 자주 먹는 메뉴 TOP 12 (최소 2회 이상 먹은 메뉴만 노출)
  const topSuggestions = useMemo(
    () => suggestions.filter((s) => s.eat_count >= 2).slice(0, 12),
    [suggestions]
  );

  // 식당 실시간 검색
  useEffect(() => {
    const q = restSearch.trim();
    if (!q) {
      setRestResults([]);
      setIsSearchingRest(false);
      return;
    }
    let cancelled = false;
    setIsSearchingRest(true);

    const timer = setTimeout(async () => {
      const { data, error } = await supabase
        .from('restaurant')
        .select('id, title, place_type, food_type')
        .ilike('title', `%${q}%`)
        .order('title', { ascending: true })
        .limit(10);

      if (cancelled) return;
      setRestResults(error ? [] : ((data || []) as RestaurantOption[]));
      setIsSearchingRest(false);
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [restSearch]);

  // 레시피 실시간 검색
  useEffect(() => {
    const q = recipeSearch.trim();
    if (!q) {
      setRecipeResults([]);
      setIsSearchingRecipe(false);
      return;
    }
    let cancelled = false;
    setIsSearchingRecipe(true);

    const timer = setTimeout(async () => {
      const { data, error } = await supabase
        .from('recipe')
        .select('id, name')
        .is('deleted_at', null)
        .ilike('name', `%${q}%`)
        .order('name', { ascending: true })
        .limit(10);

      if (cancelled) return;
      setRecipeResults(error ? [] : ((data || []) as RecipeOption[]));
      setIsSearchingRecipe(false);
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [recipeSearch]);

  const toggleQuickTag = (tag: string) => {
    const current = tagsText
      .split(',')
      .map((t) => t.trim().replace(/^#+/, ''))
      .filter(Boolean);
    const next = current.includes(tag)
      ? current.filter((t) => t !== tag)
      : [...current, tag];
    setTagsText(next.join(', '));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isValidFourDigitDate(mealDate)) {
      return setErrorMsg('식사 날짜를 올바른 4자리 연도(YYYY-MM-DD)로 입력하세요.');
    }

    let normalizedMealTime: string | null = null;
    if (mealTime.trim()) {
      normalizedMealTime = normalize24HourTime(mealTime);
      if (!normalizedMealTime) {
        return setErrorMsg(
          '식사 시각은 24시간 형식(00:00~23:59)으로 입력하세요. (예: 23:20)'
        );
      }
    }

    // 인라인 수정 중이던 칩이 있다면 먼저 반영
    let baseMenus = [...menuItems];
    if (editingChipIdx !== null) {
      const cleaned = editingChipText.trim().replace(/\s+/g, ' ');
      baseMenus = cleaned
        ? baseMenus.map((v, i) => (i === editingChipIdx ? cleaned : v))
        : baseMenus.filter((_, i) => i !== editingChipIdx);
    }

    // 입력창에 타이핑만 해두고 Enter를 안 누른 메뉴까지 안전하게 합치기
    const pendingMenus = menuInput
      .split(',')
      .map((s) => s.trim().replace(/\s+/g, ' '))
      .filter(Boolean);
    const finalMenus = Array.from(new Set([...baseMenus, ...pendingMenus]));

    if (finalMenus.length === 0) {
      return setErrorMsg('먹은 메뉴를 1개 이상 입력해 주세요.');
    }

    const cleanTags = Array.from(
      new Set(
        tagsText
          .split(',')
          .map((t) => t.trim().replace(/^#+/, ''))
          .filter(Boolean)
      )
    );

    const cleanImageUrls = imageUrlsText
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);

    for (const url of cleanImageUrls) {
      if (!/^https?:\/\//i.test(url)) {
        return setErrorMsg(
          `사진 URL은 http:// 또는 https://로 시작해야 합니다. (${url})`
        );
      }
    }

    const payload = {
      meal_date: mealDate,
      meal_time: normalizedMealTime,
      meal_type: mealType,
      source_type: sourceType,
      menu_items: finalMenus,
      restaurant_id: restaurantId,
      recipe_id: recipeId,
      rating,
      memo: memo.trim() || null,
      image_urls: cleanImageUrls,
      tags: cleanTags,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('meals')
          .update(payload)
          .eq('id', initialMeal!.id)
      : await supabase.from('meals').insert(payload);
    setIsSaving(false);

    if (error) {
      setErrorMsg(`식단 저장 실패: ${error.message}`);
      return;
    }

    onSaved(
      isEdit
        ? `${mealDate} ${mealType} 식단이 수정되었습니다.`
        : `${mealDate} ${mealType} 식단이 기록되었습니다.`
    );
  };

  const handleSoftDelete = async () => {
    if (!initialMeal) return;
    if (
      !window.confirm(
        `${initialMeal.meal_date} ${initialMeal.meal_type} (${initialMeal.menu_summary}) 기록을 삭제할까요?`
      )
    ) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('meals')
      .update({ deleted_at: makeSafeDeletedAt(initialMeal.created_at) })
      .eq('id', initialMeal.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`식단 삭제 실패: ${error.message}`);
      return;
    }

    onSaved(`${initialMeal.meal_date} ${initialMeal.meal_type} 식단이 삭제되었습니다.`);
  };

  const detectedMealType = detectedTimestamp
    ? guessDefaultMealType(detectedTimestamp.time)
    : null;

  const previewUrls = imageUrlsText
    .split('\n')
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u));

  const activeTagsSet = new Set(
    tagsText
      .split(',')
      .map((t) => t.trim().replace(/^#+/, ''))
      .filter(Boolean)
  );

  const inputCls =
    'w-full bg-white border border-[#dccdb8] focus:border-[#7b5230] rounded-xl px-3 py-2 text-xs text-stone-800 outline-none placeholder:text-stone-400';
  const labelCls = 'block text-[11px] font-extrabold text-[#6b4d32] mb-1';

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-[#fdfaf5] text-stone-800 rounded-3xl shadow-2xl border-2 border-[#e4d8c7] w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="bg-[#f5ede0] border-b border-[#e4d8c7] px-5 sm:px-6 py-4 flex items-center justify-between shrink-0">
          <h2 className="text-base sm:text-lg font-black text-stone-900">
            {isEdit
              ? '식단 기록 편집'
              : duplicateSeed
              ? '같은 메뉴로 새로 기록'
              : '새 식단 기록'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-stone-200/70 text-stone-500 hover:text-stone-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="overflow-y-auto p-5 sm:p-6 space-y-5 flex-1"
        >
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-300 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 0. AI 식탁 사진 메뉴 자동 추출 (다중 사진 · 분석 전용) */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              const dropped = Array.from(e.dataTransfer.files || []);
              if (dropped.length > 0) {
                addPhotoFiles(dropped, {
                  isFromPaste: false,
                  autoAnalyze: false,
                });
              }
            }}
            className={`rounded-2xl border-2 border-dashed p-4 space-y-3 transition-colors ${
              isDragOver
                ? 'bg-emerald-50/90 border-emerald-500'
                : 'bg-[#f3f8f1] border-[#bcd6b6]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#2d5827]">
                  <Camera className="w-4 h-4 text-emerald-600" />
                  AI 식탁 사진 메뉴 자동 추출
                  <span className="px-1.5 py-0.5 rounded-full bg-white/90 border border-[#c3dcbe] font-mono text-[10px] text-[#3a6833]">
                    {photos.length} / {MAX_MEAL_PHOTOS}장
                  </span>
                </div>
                <p className="text-[11px] text-stone-500">
                  한 끼 사진을 여러 장 올리거나 드래그·<kbd className="px-1 py-0.5 rounded bg-white border border-stone-300 font-mono text-[10px]">Ctrl+V</kbd>로 붙여넣으세요. 사진은 메뉴 인식에만 쓰이고 저장되지 않습니다.
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => {
                    const selected = Array.from(e.target.files || []);
                    e.target.value = '';
                    if (selected.length > 0) {
                      addPhotoFiles(selected, {
                        isFromPaste: false,
                        autoAnalyze: false,
                      });
                    }
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={
                    isPreparingPhotos ||
                    isAnalyzingPhotos ||
                    photos.length >= MAX_MEAL_PHOTOS
                  }
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white hover:bg-[#e8f3e5] border border-[#b6d2b0] text-[#2f5828] text-xs font-extrabold cursor-pointer disabled:opacity-45"
                >
                  {isPreparingPhotos ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  사진 추가
                </button>

                {photos.length > 0 && (
                  <button
                    type="button"
                    disabled={isAnalyzingPhotos || isPreparingPhotos}
                    onClick={() => runPhotoAnalysis(photos)}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isAnalyzingPhotos ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> 분석 중...
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-3.5 h-3.5" /> AI 메뉴 분석
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* 업로드된 사진 썸네일 + 선택 힌트 */}
            {photos.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {photos.map((p, idx) => (
                    <div
                      key={p.id}
                      className="relative w-16 h-16 rounded-xl overflow-hidden border border-[#bdd6b4] bg-white shadow-2xs group"
                      title={
                        p.timestamp
                          ? `${p.fileName} (${p.timestamp.source === 'EXIF' ? '촬영' : '파일'}: ${p.timestamp.date} ${p.timestamp.time})`
                          : p.fileName
                      }
                    >
                      <img
                        src={p.previewUrl}
                        alt={`식탁 사진 ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        disabled={isAnalyzingPhotos}
                        onClick={() => removePhoto(p.id)}
                        className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/65 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                        aria-label="사진 제거"
                      >
                        <X className="w-3 h-3" />
                      </button>
                      <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-black/55 text-white font-mono text-[9px] font-bold">
                        #{idx + 1}
                      </span>
                    </div>
                  ))}

                  <button
                    type="button"
                    disabled={isAnalyzingPhotos}
                    onClick={clearAllPhotos}
                    className="text-[11px] font-bold text-stone-400 hover:text-rose-600 px-2 py-1 cursor-pointer"
                  >
                    전체 비우기
                  </button>
                </div>

                {/* 선택적 보조 힌트 입력 */}
                <input
                  type="text"
                  value={photoHint}
                  onChange={(e) => setPhotoHint(e.target.value)}
                  disabled={isAnalyzingPhotos}
                  placeholder="선택 힌트 (예: 국은 청국장, 밥은 현미밥 — 비워두고 바로 분석해도 됩니다)"
                  className="w-full bg-white/95 border border-[#c8dec2] focus:border-emerald-600 rounded-xl px-3 py-1.5 text-xs text-stone-800 outline-none placeholder:text-stone-400"
                />
              </div>
            )}

            {/* 감지된 사진 촬영/파일 시각 및 끼니 안내 */}
            {detectedTimestamp && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white/85 border border-[#cde0c6] text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#355d2f]">
                  <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {detectedTimestamp.source === 'EXIF'
                    ? '사진 촬영 시각(EXIF)'
                    : '파일 시각'}
                  :{' '}
                  <span className="font-mono font-extrabold">
                    {detectedTimestamp.date} {detectedTimestamp.time}
                  </span>
                  {detectedMealType && (
                    <span className="font-extrabold text-emerald-800">
                      · {detectedMealType}
                    </span>
                  )}
                  {!isEdit && ' (날짜·시각·끼니 자동 반영됨)'}
                </span>

                <div className="flex items-center gap-2">
                  {isEdit && (
                    <button
                      type="button"
                      onClick={handleApplyDetectedTimestamp}
                      className="font-extrabold text-emerald-700 hover:underline cursor-pointer"
                    >
                      날짜·시각·끼니 적용
                    </button>
                  )}
                  {prevDateTimeBackup && (
                    <button
                      type="button"
                      onClick={handleRestoreDateTime}
                      className="inline-flex items-center gap-0.5 font-bold text-stone-500 hover:text-stone-800 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> 원래대로
                    </button>
                  )}
                </div>
              </div>
            )}

            {photoError && (
              <div className="flex items-start gap-1.5 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{photoError}</span>
              </div>
            )}

            {photoNotice && !photoError && (
              <div className="text-xs font-bold text-[#2f5828] bg-white/90 border border-[#b9d7b0] rounded-xl px-3 py-2">
                {photoNotice}
              </div>
            )}

            {uncertainNotes.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 space-y-1">
                <div className="text-[11px] font-extrabold text-amber-800">
                  확인 필요 (AI 추정 메모)
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-900">
                  {uncertainNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* 1. 날짜 · 시각 · 끼니 · 출처 */}
          <div className="bg-[#f7f1e6] border border-[#e7dac7] rounded-2xl p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* 식사 날짜 */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-extrabold text-[#6b4d32]">
                    식사 날짜 *
                  </label>
                  <div className="flex items-center gap-2 text-[10px] font-extrabold text-[#8c5a2b]">
                    <button
                      type="button"
                      onClick={() => setMealDate(getLocalDateString(-1))}
                      className="hover:underline cursor-pointer"
                    >
                      어제
                    </button>
                    <button
                      type="button"
                      onClick={() => setMealDate(getLocalDateString(0))}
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
                  value={mealDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className={`${inputCls} font-mono font-bold`}
                />
              </div>

              {/* 식사 시각 (24시간제 HH:MM 직접 입력) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-extrabold text-[#6b4d32]">
                    식사 시각 (24시간 · 선택)
                  </label>
                  <div className="flex items-center gap-2 text-[10px] font-extrabold text-[#8c5a2b]">
                    <button
                      type="button"
                      onClick={() => setMealTime(getLocalTimeString())}
                      className="hover:underline cursor-pointer"
                    >
                      지금 시각
                    </button>
                    {mealTime && (
                      <button
                        type="button"
                        onClick={() => setMealTime('')}
                        className="text-stone-400 hover:text-stone-700 cursor-pointer"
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
                  value={mealTime}
                  onChange={(e) => handleTimeInputChange(e.target.value)}
                  onBlur={handleTimeBlur}
                  placeholder="예: 23:20"
                  className={`${inputCls} font-mono font-bold`}
                />
              </div>
            </div>

            {/* 끼니 구분 */}
            <div>
              <label className={labelCls}>끼니 구분 *</label>
              <div className="flex flex-wrap gap-1.5">
                {MEAL_TYPES.map((mt) => {
                  const selected = mealType === mt;
                  const meta = MEAL_TYPE_META[mt];
                  return (
                    <button
                      key={mt}
                      type="button"
                      onClick={() => setMealType(mt)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer transition-all ${
                        selected
                          ? `${meta.badgeClass} ring-2 ring-[#7b5230]/40 shadow-xs`
                          : 'bg-white text-stone-600 border-[#e0d3bf] hover:border-[#b59c7c]'
                      }`}
                    >
                      {mt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 식사 출처 */}
            <div>
              <label className={labelCls}>식사 방식 (출처) *</label>
              <div className="flex flex-wrap gap-1.5">
                {MEAL_SOURCE_TYPES.map((st) => {
                  const selected = sourceType === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSourceType(st)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer transition-all ${
                        selected
                          ? 'bg-[#7b5230] text-white border-[#5e3d22] shadow-xs'
                          : 'bg-white text-stone-600 border-[#e0d3bf] hover:border-[#b59c7c]'
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. 먹은 메뉴 목록 (인라인 편집 칩 + 자동완성 + 자주 먹는 메뉴 추천) */}
          <div className="bg-white border border-[#e4d8c7] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <label className="text-xs font-extrabold text-[#6b4d32]">
                먹은 메뉴 (menu_items, 1개 이상 필수) *
              </label>
              <span className="text-[11px] font-bold text-stone-400">
                Enter·쉼표(,)로 추가 · 칩 클릭 시 바로 수정
              </span>
            </div>

            {/* 현재 추가된 메뉴 칩 목록 */}
            {menuItems.length > 0 && (
              <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-[#faf5ec] border border-[#eae0cf]">
                {menuItems.map((item, idx) =>
                  editingChipIdx === idx ? (
                    <span
                      key={`edit-${idx}`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-white border-2 border-[#7b5230]"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editingChipText}
                        onChange={(e) => setEditingChipText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitEditingChip();
                          } else if (e.key === 'Escape') {
                            setEditingChipIdx(null);
                            setEditingChipText('');
                          }
                        }}
                        onBlur={commitEditingChip}
                        className="w-28 sm:w-36 text-xs font-extrabold text-stone-900 outline-none px-1"
                      />
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={commitEditingChip}
                        className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
                        aria-label="수정 완료"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ) : (
                    <span
                      key={`${item}-${idx}`}
                      className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg bg-[#7b5230] text-white text-xs font-extrabold"
                    >
                      <button
                        type="button"
                        onClick={() => startEditingChip(idx)}
                        className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                        title="클릭하여 메뉴명 수정"
                      >
                        <span>{item}</span>
                        <Pencil className="w-2.5 h-2.5 opacity-65" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeMenuAt(idx)}
                        className="text-amber-200 hover:text-white cursor-pointer ml-0.5"
                        aria-label={`${item} 제거`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  )
                )}
              </div>
            )}

            {/* 메뉴 입력창 + 자동완성 드롭다운 */}
            <div className="relative flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  autoFocus={
                    !isEdit &&
                    (!initialPhotoFiles || initialPhotoFiles.length === 0)
                  }
                  value={menuInput}
                  onChange={(e) => setMenuInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addMenusFromString(menuInput);
                    }
                  }}
                  placeholder="예: 현미밥, 미역국, 계란후라이, 김자반"
                  className={`${inputCls} text-sm font-bold`}
                />

                {filteredSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#d6c3a8] rounded-xl shadow-lg overflow-hidden">
                    {filteredSuggestions.map((sug) => (
                      <button
                        key={sug.menu_item}
                        type="button"
                        onClick={() => addMenusFromString(sug.menu_item)}
                        className="w-full text-left px-3.5 py-2 text-xs hover:bg-[#f7f1e6] flex items-center justify-between border-b last:border-b-0 border-stone-100 cursor-pointer"
                      >
                        <span className="font-bold text-stone-800">
                          {sug.menu_item}
                        </span>
                        <span className="text-[11px] font-mono text-stone-400">
                          {sug.eat_count}회 기록
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => addMenusFromString(menuInput)}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shrink-0 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> 추가
              </button>
            </div>

            {/* 자주 먹는 메뉴 원클릭 칩 (2회 이상 먹은 메뉴만 표시) */}
            {topSuggestions.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <div className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500">
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  자주 먹는 메뉴 빠른 추가
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {topSuggestions.map((sug) => {
                    const added = menuItems.includes(sug.menu_item);
                    return (
                      <button
                        key={sug.menu_item}
                        type="button"
                        disabled={added}
                        onClick={() => addMenusFromString(sug.menu_item)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                          added
                            ? 'bg-stone-100 text-stone-400 border-stone-200 cursor-default'
                            : 'bg-[#faf5ec] hover:bg-[#efe4d2] text-stone-700 border-[#e0d2bc] cursor-pointer'
                        }`}
                      >
                        + {sug.menu_item}
                        <span className="ml-1 text-[10px] opacity-60">
                          ({sug.eat_count})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3. 선택 연동: 레시피 (집밥) & 식당 (외식/배달) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* 레시피 연동 */}
            <div className="bg-[#f4f8f2] border border-[#d6e5d0] rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#3d6834]">
                  <ChefHat className="w-3.5 h-3.5" /> 레시피 연동 (선택)
                </span>
                {recipeId && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecipeId(null);
                      setRecipeName('');
                    }}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    연결 해제
                  </button>
                )}
              </div>

              {recipeId ? (
                <div className="px-3 py-2 rounded-xl bg-white border border-[#bdd6b4] text-xs font-extrabold text-stone-800">
                  {recipeName || '연결된 레시피'}
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={recipeSearch}
                    onChange={(e) => setRecipeSearch(e.target.value)}
                    placeholder="레시피 이름 검색..."
                    className={`${inputCls} pl-8`}
                  />
                  {recipeSearch.trim() !== '' && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#bdd6b4] rounded-xl shadow-lg max-h-44 overflow-y-auto">
                      {isSearchingRecipe ? (
                        <div className="p-2.5 text-xs text-stone-400 flex items-center gap-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> 검색 중...
                        </div>
                      ) : recipeResults.length === 0 ? (
                        <div className="p-2.5 text-xs text-stone-400">
                          일치하는 레시피가 없습니다.
                        </div>
                      ) : (
                        recipeResults.map((rc) => (
                          <button
                            key={rc.id}
                            type="button"
                            onClick={() => {
                              setRecipeId(rc.id);
                              setRecipeName(rc.name);
                              setRecipeSearch('');
                              setRecipeResults([]);
                              if (menuItems.length === 0) {
                                addMenusFromString(rc.name);
                              }
                            }}
                            className="w-full text-left px-3 py-2 text-xs font-bold text-stone-800 hover:bg-[#eef6eb] border-b last:border-b-0 border-stone-100 cursor-pointer"
                          >
                            {rc.name}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 식당 연동 */}
            <div className="bg-[#fdf6f1] border border-[#eed6c4] rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#a14d28]">
                  <Store className="w-3.5 h-3.5" /> 식당 연동 (선택)
                </span>
                {restaurantId && (
                  <button
                    type="button"
                    onClick={() => {
                      setRestaurantId(null);
                      setRestaurantName('');
                    }}
                    className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    연결 해제
                  </button>
                )}
              </div>

              {restaurantId ? (
                <div className="px-3 py-2 rounded-xl bg-white border border-[#e7c3aa] text-xs font-extrabold text-stone-800">
                  {restaurantName || '연결된 식당'}
                </div>
              ) : (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={restSearch}
                    onChange={(e) => setRestSearch(e.target.value)}
                    placeholder="식당 이름 검색..."
                    className={`${inputCls} pl-8`}
                  />
                  {restSearch.trim() !== '' && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#e7c3aa] rounded-xl shadow-lg max-h-44 overflow-y-auto">
                      {isSearchingRest ? (
                        <div className="p-2.5 text-xs text-stone-400 flex items-center gap-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> 검색 중...
                        </div>
                      ) : restResults.length === 0 ? (
                        <div className="p-2.5 text-xs text-stone-400">
                          일치하는 식당이 없습니다.
                        </div>
                      ) : (
                        restResults.map((rs) => (
                          <button
                            key={rs.id}
                            type="button"
                            onClick={() => {
                              setRestaurantId(rs.id);
                              setRestaurantName(rs.title);
                              setRestSearch('');
                              setRestResults([]);
                            }}
                            className="w-full text-left px-3 py-2 text-xs hover:bg-[#fdf1eb] border-b last:border-b-0 border-stone-100 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="font-bold text-stone-800 truncate">
                              {rs.title}
                            </span>
                            <span className="text-[10px] text-stone-400 shrink-0">
                              {[rs.place_type, rs.food_type]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 4. 만족도(평점) · 태그 · 메모 · 사진 URL */}
          <div className="bg-white border border-[#e4d8c7] rounded-2xl p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
              {/* 맛 · 만족도 */}
              <div className="sm:col-span-5">
                <label className={labelCls}>맛 · 만족도 (선택)</label>
                <div className="bg-[#faf5ec] border border-[#e4d8c7] rounded-xl px-3 py-2 flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((lv) => (
                      <button
                        key={lv}
                        type="button"
                        onClick={() =>
                          setRating((prev) => (prev === lv ? null : lv))
                        }
                        className="p-0.5 cursor-pointer hover:scale-110 transition-transform"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            rating !== null && lv <= rating
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-stone-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <span className="text-xs font-mono font-bold text-stone-500">
                    {rating ? `${rating}.0` : '미평가'}
                  </span>
                </div>
              </div>

              {/* 태그 */}
              <div className="sm:col-span-7">
                <label className={labelCls}>태그 (쉼표 구분, 선택)</label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="예: 혼밥, 가볍게, 단백질"
                  className={inputCls}
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {QUICK_MEAL_TAGS.map((tag) => {
                    const active = activeTagsSet.has(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleQuickTag(tag)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#7b5230] text-white border-[#5e3d22]'
                            : 'bg-[#faf5ec] text-stone-600 border-[#e0d2bc] hover:bg-[#efe4d2]'
                        }`}
                      >
                        #{tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 메모 */}
            <div>
              <label className={labelCls}>메모 (동행자, 과식 여부, 소화 상태 등)</label>
              <textarea
                rows={3}
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="간단한 식사 메모를 자유롭게 남겨보세요."
                className={`${inputCls} leading-relaxed resize-y`}
              />
            </div>

            {/* 외부 사진 URL (직접 링크 기록용, 선택) */}
            <div>
              <label className="flex items-center gap-1 text-[11px] font-extrabold text-[#6b4d32] mb-1">
                <ImageIcon className="w-3.5 h-3.5" /> 식단 사진 URL (줄바꿈 구분, 선택)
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
                      alt={`사진 미리보기 ${idx + 1}`}
                      className="w-16 h-12 rounded-lg object-cover border border-[#dccdb8] bg-stone-100"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 하단 버튼 (편집 시 좌측 하단 Soft Delete) */}
          <div className="flex items-center justify-between pt-3 border-t border-[#e4d8c7]">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting || isSaving}
                  onClick={handleSoftDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-xl cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  식단 삭제
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-stone-600 bg-stone-200/80 hover:bg-stone-300/80 rounded-xl cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSaving || isDeleting || isAnalyzingPhotos}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#7b5230] hover:bg-[#5e3d22] rounded-xl shadow-xs cursor-pointer disabled:opacity-50 transition-colors"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isEdit ? '수정 저장' : '식단 기록'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}