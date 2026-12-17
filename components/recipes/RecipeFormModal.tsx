'use client';

import { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  Save,
  Upload,
  ChevronUp,
  ChevronDown,
  Star,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  type RecipeItem,
  type RecipeGenre,
  type RecipeDishType,
  type RecipeIngredient,
  type RecipeStep,
  RECIPE_GENRES,
  RECIPE_DISH_TYPES,
  getRecipeImageUrl,
  formatDurationMinutes,
  makeSafeDeletedAt,
  normalizeRecipeRow,
} from '@/lib/recipeTypes';

type Props = {
  initialRecipe: RecipeItem | null;
  onClose: () => void;
  onSaved: (saved: RecipeItem, message: string, imageUpdated: boolean) => void;
  onDeleted: (deletedId: string, message: string) => void;
};

type IngredientDraft = {
  name: string;
  amount: string;
  unit: string;
  group: string;
  note: string;
  optional: boolean;
};

type StepDraft = {
  instruction: string;
  timer_min: string;
};

const EMPTY_INGREDIENT: IngredientDraft = {
  name: '',
  amount: '',
  unit: '',
  group: '',
  note: '',
  optional: false,
};

const EMPTY_STEP: StepDraft = {
  instruction: '',
  timer_min: '',
};

const UNIT_PRESETS = [
  '큰술',
  '작은술',
  'T',
  't',
  'g',
  'kg',
  'ml',
  'L',
  '개',
  '컵',
  '꼬집',
  '약간',
];

export default function RecipeFormModal({
  initialRecipe,
  onClose,
  onSaved,
  onDeleted,
}: Props) {
  const isEdit = Boolean(initialRecipe);

  const [name, setName] = useState(initialRecipe?.name || '');
  const [genre, setGenre] = useState<RecipeGenre>(initialRecipe?.genre || '한식');
  const [dishType, setDishType] = useState<RecipeDishType | ''>(
    initialRecipe?.dish_type || ''
  );
  const [cookTimeMin, setCookTimeMin] = useState(
    initialRecipe?.cook_time_min ? String(initialRecipe.cook_time_min) : ''
  );
  const [servings, setServings] = useState(
    initialRecipe?.servings ? String(initialRecipe.servings) : '1'
  );
  const [difficulty, setDifficulty] = useState<number | null>(
    initialRecipe?.difficulty ?? null
  );
  const [rating, setRating] = useState<number | null>(initialRecipe?.rating ?? null);
  const [isFavorite, setIsFavorite] = useState(initialRecipe?.is_favorite ?? false);
  const [comment, setComment] = useState(initialRecipe?.comment || '');
  const [sourceUrl, setSourceUrl] = useState(initialRecipe?.source_url || '');
  const [tagsText, setTagsText] = useState((initialRecipe?.tags || []).join(', '));
  const [memosText, setMemosText] = useState((initialRecipe?.memos || []).join('\n'));

  const [ingredients, setIngredients] = useState<IngredientDraft[]>(() => {
    if (initialRecipe && initialRecipe.ingredients.length > 0) {
      return initialRecipe.ingredients.map((i) => ({
        name: i.name || '',
        amount: i.amount !== undefined && i.amount !== null ? String(i.amount) : '',
        unit: i.unit || '',
        group: i.group || '',
        note: i.note || '',
        optional: Boolean(i.optional),
      }));
    }
    return [{ ...EMPTY_INGREDIENT }];
  });

  const [steps, setSteps] = useState<StepDraft[]>(() => {
    if (initialRecipe && initialRecipe.steps.length > 0) {
      return [...initialRecipe.steps]
        .sort((a, b) => (a.step || 0) - (b.step || 0))
        .map((s) => ({
          instruction: s.instruction || '',
          timer_min:
            s.timer_min !== undefined && s.timer_min !== null
              ? String(s.timer_min)
              : '',
        }));
    }
    return [{ ...EMPTY_STEP }];
  });

  // 이미지 업로드 상태
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>(
    initialRecipe ? getRecipeImageUrl(initialRecipe.id) : ''
  );
  const [previewError, setPreviewError] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setPreviewError(false);
  };

  const updateIngredient = (
    idx: number,
    field: keyof IngredientDraft,
    val: string | boolean
  ) => {
    setIngredients((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  };

  const updateStep = (idx: number, field: keyof StepDraft, val: string) => {
    setSteps((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  };

  const moveStep = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= steps.length) return;
    setSteps((prev) => {
      const copy = [...prev];
      [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
      return copy;
    });
  };

  const handleDelete = async () => {
    if (!initialRecipe) return;
    if (!window.confirm(`"${initialRecipe.name}" 레시피를 정말 삭제할까요?`)) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('recipe')
      .update({ deleted_at: makeSafeDeletedAt(initialRecipe.created_at) })
      .eq('id', initialRecipe.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`레시피 삭제 실패: ${error.message}`);
      return;
    }

    onDeleted(initialRecipe.id, `"${initialRecipe.name}" 레시피가 삭제되었습니다.`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = name.trim();
    if (!trimmedName) return setErrorMsg('레시피 이름을 입력하세요.');

    const parsedServings = parseFloat(servings);
    if (Number.isNaN(parsedServings) || parsedServings <= 0) {
      return setErrorMsg('기준 인원은 0보다 큰 숫자여야 합니다. (예: 1, 1.5, 2)');
    }

    let parsedCookTime: number | null = null;
    if (cookTimeMin.trim() !== '') {
      parsedCookTime = parseInt(cookTimeMin, 10);
      if (Number.isNaN(parsedCookTime) || parsedCookTime <= 0) {
        return setErrorMsg('조리 시간은 1분 이상의 정수로 입력하세요.');
      }
    }

    const trimmedUrl = sourceUrl.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      return setErrorMsg('레시피 URL은 http:// 또는 https://로 시작해야 합니다.');
    }

    const cleanIngredients: RecipeIngredient[] = ingredients
      .map((row) => ({
        name: row.name.trim(),
        amount: row.amount.trim() || undefined,
        unit: row.unit.trim() || undefined,
        group: row.group.trim() || undefined,
        note: row.note.trim() || undefined,
        optional: row.optional || undefined,
      }))
      .filter((row) => row.name !== '');

    const cleanSteps: RecipeStep[] = steps
      .map((row) => ({
        instruction: row.instruction.trim(),
        timer_min:
          row.timer_min.trim() && parseInt(row.timer_min, 10) > 0
            ? parseInt(row.timer_min, 10)
            : undefined,
      }))
      .filter((row) => row.instruction !== '')
      .map((row, idx) => ({
        step: idx + 1,
        instruction: row.instruction,
        ...(row.timer_min ? { timer_min: row.timer_min } : {}),
      }));

    const cleanMemos = memosText
      .split('\n')
      .map((line) => line.trim())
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
      name: trimmedName,
      genre,
      dish_type: dishType || null,
      cook_time_min: parsedCookTime,
      servings: parsedServings,
      difficulty,
      rating,
      comment: comment.trim() || null,
      ingredients: cleanIngredients,
      steps: cleanSteps,
      memos: cleanMemos,
      tags: cleanTags,
      source_url: trimmedUrl || null,
      is_favorite: isFavorite,
    };

    setIsSaving(true);

    const query = isEdit
      ? supabase
          .from('recipe')
          .update(payload)
          .eq('id', initialRecipe!.id)
          .select('*')
          .single()
      : supabase.from('recipe').insert(payload).select('*').single();

    const { data, error } = await query;

    if (error || !data) {
      setIsSaving(false);
      setErrorMsg(`레시피 저장 실패: ${error?.message || '알 수 없는 오류'}`);
      return;
    }

    const savedRecipe = normalizeRecipeRow(data as Record<string, unknown>);
    let imageUpdated = false;
    let uploadWarning = '';

    // 선택된 사진이 있으면 meka-fururu/recipe/{id}.jpg 로 업로드
    if (imageFile) {
      const { error: uploadErr } = await supabase.storage
        .from('meka-fururu')
        .upload(`recipe/${savedRecipe.id}.jpg`, imageFile, {
          upsert: true,
          contentType: 'image/jpeg',
        });

      if (uploadErr) {
        uploadWarning = ` (단, 사진 업로드 실패: ${uploadErr.message})`;
      } else {
        imageUpdated = true;
      }
    }

    setIsSaving(false);
    onSaved(
      savedRecipe,
      `${isEdit ? '레시피가 수정되었습니다.' : '새 레시피가 등록되었습니다.'}${uploadWarning}`,
      imageUpdated
    );
  };

  const cookTimeNumber = parseInt(cookTimeMin, 10);
  const cookTimePreview =
    !Number.isNaN(cookTimeNumber) && cookTimeNumber >= 60
      ? formatDurationMinutes(cookTimeNumber)
      : '';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 헤더 */}
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <h2 className="text-base sm:text-lg font-extrabold">
            {isEdit ? '레시피 편집' : '새 레시피 추가'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold p-3 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 기본 정보 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                레시피 이름 *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: 소고기 찹스테이크"
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold focus:border-[#1b4d5c] outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                장르 *
              </label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value as RecipeGenre)}
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
              >
                {RECIPE_GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                요리 타입 (선택)
              </label>
              <select
                value={dishType}
                onChange={(e) =>
                  setDishType(e.target.value as RecipeDishType | '')
                }
                className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold bg-white"
              >
                <option value="">미지정</option>
                {RECIPE_DISH_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-extrabold text-slate-600">
                  조리 시간 (분)
                </label>
                {cookTimePreview && (
                  <span className="text-[10px] font-extrabold text-[#1b4d5c]">
                    → {cookTimePreview}
                  </span>
                )}
              </div>
              <input
                type="number"
                min={1}
                value={cookTimeMin}
                onChange={(e) => setCookTimeMin(e.target.value)}
                placeholder="예: 20, 360"
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                기준 인원 *
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={servings}
                onChange={(e) => setServings(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold"
              />
            </div>

            {/* 평점 1~5 */}
            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                레시피 평가 (1~5)
              </label>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setRating((prev) => (prev === lv ? null : lv))}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                      rating !== null && lv <= rating
                        ? 'bg-[#dde48e] border-[#bac25d] text-slate-900'
                        : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100'
                    }`}
                  >
                    {lv}
                  </button>
                ))}
              </div>
            </div>

            {/* 난이도 1~5 */}
            <div className="sm:col-span-3">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                난이도 (1~5)
              </label>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() =>
                      setDifficulty((prev) => (prev === lv ? null : lv))
                    }
                    className={`flex-1 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
                      difficulty !== null && lv <= difficulty
                        ? 'bg-[#f4bc8c] border-[#df9b62] text-slate-900'
                        : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100'
                    }`}
                  >
                    {lv}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 사진 업로드 + 즐겨찾기 + 영상 URL */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div className="sm:col-span-4 flex items-center gap-3">
              <div className="w-16 h-16 rounded-lg overflow-hidden border border-slate-300 bg-white shrink-0 flex items-center justify-center">
                {previewUrl && !previewError ? (
                  <img
                    src={previewUrl}
                    alt="미리보기"
                    onError={() => setPreviewError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] font-bold text-slate-400">
                    JPG
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-extrabold text-slate-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> 사진 선택 (.jpg)
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
                <p className="text-[10px] text-slate-400 mt-1 truncate">
                  {imageFile ? imageFile.name : 'meka-fururu/recipe/{id}.jpg'}
                </p>
              </div>
            </div>

            <div className="sm:col-span-6">
              <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                레시피 영상 / 참고 URL (http:// 또는 https://)
              </label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="sm:col-span-2 flex sm:justify-end">
              <button
                type="button"
                onClick={() => setIsFavorite((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                  isFavorite
                    ? 'bg-amber-50 border-amber-300 text-amber-700'
                    : 'bg-white border-slate-300 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    isFavorite ? 'fill-amber-400 text-amber-500' : ''
                  }`}
                />
                즐겨찾기
              </button>
            </div>
          </div>

          {/* 레시피 총평 & 태그 */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                레시피 총평 (메인 평가 숫자 클릭 시 툴팁 표시)
              </label>
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="예: 고기와 채소를 따로 볶으면 식감이 훨씬 좋음"
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-extrabold text-slate-600 mb-1">
                태그 (쉼표 구분)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="예: 자취, 술안주, 에어프라이어"
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* 재료 입력 목록 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-slate-700">
                재료 목록 (ingredients)
              </label>
              <button
                type="button"
                onClick={() =>
                  setIngredients((prev) => [...prev, { ...EMPTY_INGREDIENT }])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-extrabold rounded-lg bg-[#1b4d5c]/10 hover:bg-[#1b4d5c]/20 text-[#1b4d5c] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> 재료 추가
              </button>
            </div>

            <datalist id="recipe-unit-presets">
              {UNIT_PRESETS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>

            <div className="space-y-1.5">
              {ingredients.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-1.5 items-center bg-slate-50/80 p-1.5 rounded-lg border border-slate-200/80"
                >
                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) => updateIngredient(idx, 'name', e.target.value)}
                    placeholder="재료명 *"
                    className="col-span-3 border border-slate-300 bg-white rounded-md px-2 py-1.5 text-xs font-bold"
                  />
                  <input
                    type="text"
                    value={row.amount}
                    onChange={(e) =>
                      updateIngredient(idx, 'amount', e.target.value)
                    }
                    placeholder="양 (예: 150, 1/2)"
                    className="col-span-2 border border-slate-300 bg-white rounded-md px-2 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    list="recipe-unit-presets"
                    value={row.unit}
                    onChange={(e) => updateIngredient(idx, 'unit', e.target.value)}
                    placeholder="단위 (큰술, g, T)"
                    className="col-span-2 border border-slate-300 bg-white rounded-md px-2 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={row.group}
                    onChange={(e) =>
                      updateIngredient(idx, 'group', e.target.value)
                    }
                    placeholder="구분 (양념)"
                    className="col-span-1 border border-slate-300 bg-white rounded-md px-1.5 py-1.5 text-[11px]"
                  />
                  <input
                    type="text"
                    value={row.note}
                    onChange={(e) => updateIngredient(idx, 'note', e.target.value)}
                    placeholder="비고 (빨강·노랑)"
                    className="col-span-2 border border-slate-300 bg-white rounded-md px-2 py-1.5 text-xs"
                  />
                  <label
                    className="col-span-1 flex items-center justify-center gap-0.5 text-[10px] font-bold text-slate-500 cursor-pointer"
                    title="선택 재료 여부"
                  >
                    <input
                      type="checkbox"
                      checked={row.optional}
                      onChange={(e) =>
                        updateIngredient(idx, 'optional', e.target.checked)
                      }
                      className="accent-[#1b4d5c]"
                    />
                    선택
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setIngredients((prev) =>
                        prev.length > 1
                          ? prev.filter((_, i) => i !== idx)
                          : [{ ...EMPTY_INGREDIENT }]
                      )
                    }
                    className="col-span-1 flex justify-center p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="재료 행 제거"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 조리 순서 입력 목록 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-slate-700">
                조리 순서 (steps)
              </label>
              <button
                type="button"
                onClick={() => setSteps((prev) => [...prev, { ...EMPTY_STEP }])}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-extrabold rounded-lg bg-[#1b4d5c]/10 hover:bg-[#1b4d5c]/20 text-[#1b4d5c] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> 단계 추가
              </button>
            </div>

            <div className="space-y-1.5">
              {steps.map((row, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-1.5 bg-slate-50/80 p-1.5 rounded-lg border border-slate-200/80"
                >
                  <span className="w-6 text-center text-xs font-black text-[#1b4d5c] shrink-0">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={row.instruction}
                    onChange={(e) =>
                      updateStep(idx, 'instruction', e.target.value)
                    }
                    placeholder="조리 설명을 입력하세요"
                    className="flex-1 min-w-0 border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    value={row.timer_min}
                    onChange={(e) => updateStep(idx, 'timer_min', e.target.value)}
                    placeholder="분"
                    title="타이머(분, 선택)"
                    className="w-14 border border-slate-300 bg-white rounded-md px-1.5 py-1.5 text-xs text-center shrink-0"
                  />
                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveStep(idx, -1)}
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 cursor-pointer"
                      title="위로 이동"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === steps.length - 1}
                      onClick={() => moveStep(idx, 1)}
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-25 cursor-pointer"
                      title="아래로 이동"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSteps((prev) =>
                          prev.length > 1
                            ? prev.filter((_, i) => i !== idx)
                            : [{ ...EMPTY_STEP }]
                        )
                      }
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="단계 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 레시피 메모·팁 (줄바꿈 구분 -> TEXT[]) */}
          <div>
            <label className="block text-xs font-extrabold text-slate-600 mb-1">
              레시피 메모 · 팁 (줄바꿈으로 여러 줄 입력)
            </label>
            <textarea
              rows={3}
              value={memosText}
              onChange={(e) => setMemosText(e.target.value)}
              placeholder={
                '고기와 채소 따로 볶아야 식감이 좋다.\n강불 조리시간은 짧게 하기(양념이 탈 수 있음)'
              }
              className="w-full border border-slate-300 rounded-xl p-3 text-xs leading-relaxed focus:border-[#1b4d5c] outline-none resize-y"
            />
          </div>

          {/* 하단 버튼 (좌측: 편집 시 레시피 삭제 / 우측: 취소 · 저장) */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting || isSaving}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  레시피 삭제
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
                disabled={isSaving || isDeleting}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#1b4d5c] hover:bg-[#133844] rounded-xl cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isEdit ? '레시피 수정 저장' : '레시피 등록'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}