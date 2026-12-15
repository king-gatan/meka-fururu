'use client';

import { useState } from 'react';
import {
  X,
  Save,
  Trash2,
  Loader2,
  AlertCircle,
  BookMarked,
  Plus,
  Eye,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Sparkles,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import DiaryMarkdownView from '@/components/diary/DiaryMarkdownView';
import {
  type DiaryItem,
  type DiaryWeather,
  DIARY_WEATHERS,
  EMOTION_PRESETS,
  MOOD_META,
  WEATHER_ICON_TEXT,
  makeSafeDeletedAt,
} from '@/lib/diaryTypes';

type Props = {
  initialDiary: DiaryItem | null;
  defaultDate: string;
  fontClassName: string;
  onClose: () => void;
  onSaved: (savedDate: string, message: string) => void;
  onDeleted: (deletedDate: string, message: string) => void;
};

export default function DiaryFormModal({
  initialDiary,
  defaultDate,
  fontClassName,
  onClose,
  onSaved,
  onDeleted,
}: Props) {
  const isEdit = Boolean(initialDiary);

  const [diaryDate, setDiaryDate] = useState(
    initialDiary?.diary_date || defaultDate
  );
  const [weather, setWeather] = useState<DiaryWeather | ''>(
    initialDiary?.weather || ''
  );
  const [moodScore, setMoodScore] = useState<number | null>(
    initialDiary?.mood_score ?? null
  );
  const [selectedEmotions, setSelectedEmotions] = useState<string[]>(
    initialDiary?.emotions || []
  );
  const [customEmotionText, setCustomEmotionText] = useState('');
  const [content, setContent] = useState(initialDiary?.content || '');
  const [previewMode, setPreviewMode] = useState(false);

  const [highlights, setHighlights] = useState<string[]>(() =>
    initialDiary && initialDiary.highlights.length > 0
      ? [...initialDiary.highlights]
      : []
  );
  const [tomorrowNote, setTomorrowNote] = useState(
    initialDiary?.tomorrow_note || ''
  );
  const [imageUrlsText, setImageUrlsText] = useState(
    (initialDiary?.image_urls || []).join('\n')
  );
  const [tagsText, setTagsText] = useState(
    (initialDiary?.tags || []).join(', ')
  );
  // 개인 일기는 기본값 TRUE (AI 챗봇 RAG 임베딩 제외)
  const [excludeFromRag, setExcludeFromRag] = useState<boolean>(
    initialDiary ? initialDiary.exclude_from_rag : true
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const toggleEmotion = (emo: string) => {
    setSelectedEmotions((prev) =>
      prev.includes(emo) ? prev.filter((e) => e !== emo) : [...prev, emo]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!diaryDate) return setErrorMsg('일기 날짜를 선택하세요.');
    if (!content.trim()) return setErrorMsg('일기 본문을 작성하세요.');

    const extraEmotions = customEmotionText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const mergedEmotions = Array.from(
      new Set([...selectedEmotions, ...extraEmotions])
    );

    const cleanHighlights = highlights.map((h) => h.trim()).filter(Boolean);
    const cleanImageUrls = imageUrlsText
      .split('\n')
      .map((u) => u.trim())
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
      diary_date: diaryDate,
      content: content.trimEnd(),
      mood_score: moodScore,
      emotions: mergedEmotions,
      weather: weather || null,
      highlights: cleanHighlights,
      tomorrow_note: tomorrowNote.trim() || null,
      image_urls: cleanImageUrls,
      tags: cleanTags,
      exclude_from_rag: excludeFromRag,
    };

    setIsSaving(true);
    const { error } = isEdit
      ? await supabase
          .from('diaries')
          .update(payload)
          .eq('id', initialDiary!.id)
      : await supabase.from('diaries').insert(payload);
    setIsSaving(false);

    if (error) {
      if (error.code === '23505') {
        setErrorMsg(
          `${diaryDate} 날짜에는 이미 작성된 일기가 있습니다. 해당 날짜를 선택해 편집해 주세요.`
        );
      } else {
        setErrorMsg(`일기 저장 실패: ${error.message}`);
      }
      return;
    }

    onSaved(
      diaryDate,
      isEdit
        ? `${diaryDate} 일기가 수정되었습니다.`
        : `${diaryDate} 일기가 일기장에 기록되었습니다.`
    );
  };

  const handleSoftDelete = async () => {
    if (!initialDiary) return;
    if (!window.confirm(`${initialDiary.diary_date} 일기를 삭제할까요?`)) {
      return;
    }

    setIsDeleting(true);
    setErrorMsg('');

    const { error } = await supabase
      .from('diaries')
      .update({ deleted_at: makeSafeDeletedAt(initialDiary.created_at) })
      .eq('id', initialDiary.id);

    setIsDeleting(false);

    if (error) {
      setErrorMsg(`일기 삭제 실패: ${error.message}`);
      return;
    }

    onDeleted(
      initialDiary.diary_date,
      `${initialDiary.diary_date} 일기가 삭제되었습니다.`
    );
  };

  const trimmedCharCount = content.trim().length;

  return (
    <div className="fixed inset-0 z-50 bg-[#1a140e]/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-[#fcf8f0] rounded-2xl shadow-2xl border border-[#cfc0a9] w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* 양장 가죽 헤더 */}
        <div className="bg-[#3b2c22] text-[#faf4ea] px-5 py-4 flex items-center justify-between shrink-0 border-b-2 border-[#a87c54]">
          <div className="flex items-center gap-2">
            <BookMarked className="w-5 h-5 text-[#e4b88a]" />
            <h2 className={`${fontClassName} text-lg font-bold`}>
              {isEdit ? `${initialDiary?.diary_date} 일기 고쳐 쓰기` : '오늘의 일기 쓰기'}
            </h2>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white/10 text-[#ebd8c3]">
              {trimmedCharCount.toLocaleString('ko-KR')}자
            </span>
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

          {/* 1. 날짜 · 날씨 · 기분 */}
          <div className="bg-[#f5eee1] border border-[#dfd2bc] rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label className="block text-xs font-extrabold text-[#5c4836] mb-1">
                  일기 날짜 (diary_date) *
                </label>
                <input
                  type="date"
                  value={diaryDate}
                  onChange={(e) => setDiaryDate(e.target.value)}
                  required
                  className="w-full border border-[#d4c5ad] bg-white rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#2b2017]"
                />
              </div>

              <div className="sm:col-span-7">
                <label className="block text-xs font-extrabold text-[#5c4836] mb-1">
                  날씨 (weather)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {DIARY_WEATHERS.map((w) => {
                    const active = weather === w;
                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setWeather((prev) => (prev === w ? '' : w))}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#3b2c22] text-[#faf4ea] border-[#3b2c22]'
                            : 'bg-white text-[#6a5746] border-[#d8cbb4] hover:bg-[#efe6d6]'
                        }`}
                      >
                        {WEATHER_ICON_TEXT[w]} {w}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 오늘의 기분 (숫자 없이 라벨만 표시) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-extrabold text-[#5c4836]">
                  오늘의 기분 (다시 클릭해 해제)
                </label>
                <span className="text-[11px] font-bold text-[#8b5e3c]">
                  {moodScore ? MOOD_META[moodScore].label : '미선택'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((score) => {
                  const meta = MOOD_META[score];
                  const selected = moodScore === score;
                  return (
                    <button
                      key={score}
                      type="button"
                      onClick={() =>
                        setMoodScore((prev) => (prev === score ? null : score))
                      }
                      className={`py-2 px-1 rounded-xl border text-xs font-extrabold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                        selected
                          ? `${meta.badgeClass} ring-1 ring-[#3b2c22] border-[#3b2c22]`
                          : 'bg-white border-[#dfd3be] text-[#7a6856] hover:bg-[#faf4ea]'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${meta.dotClass}`} />
                      <span className="text-[10px] leading-tight text-center break-keep">
                        {meta.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. 세부 감정 칩 */}
          <div className="space-y-2">
            <label className="block text-xs font-extrabold text-[#5c4836]">
              세부 감정 (emotions)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {EMOTION_PRESETS.map((emo) => {
                const active = selectedEmotions.includes(emo);
                return (
                  <button
                    key={emo}
                    type="button"
                    onClick={() => toggleEmotion(emo)}
                    className={`px-2.5 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#8b5e3c] text-white border-[#8b5e3c]'
                        : 'bg-white text-[#6a5746] border-[#d8cbb4] hover:bg-[#f4ece0]'
                    }`}
                  >
                    {emo}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={customEmotionText}
              onChange={(e) => setCustomEmotionText(e.target.value)}
              placeholder="직접 감정 추가 입력 (쉼표 구분, 예: 홀가분함, 묘한 여운)"
              className="w-full border border-[#d6c8b0] bg-white rounded-xl px-3 py-1.5 text-xs outline-none focus:border-[#8b5e3c]"
            />
          </div>

          {/* 3. 일기 본문 (Markdown 작성 / 미리보기 토글) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-[#5c4836]">
                일기 본문 (Markdown 지원) *
              </label>
              <div className="inline-flex rounded-lg border border-[#d6c8b0] bg-white overflow-hidden text-[11px] font-extrabold">
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 cursor-pointer ${
                    !previewMode
                      ? 'bg-[#3b2c22] text-white'
                      : 'text-[#6e5b49] hover:bg-[#f5eee1]'
                  }`}
                >
                  <Pencil className="w-3 h-3" /> 쓰기
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode(true)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 border-l border-[#d6c8b0] cursor-pointer ${
                    previewMode
                      ? 'bg-[#3b2c22] text-white'
                      : 'text-[#6e5b49] hover:bg-[#f5eee1]'
                  }`}
                >
                  <Eye className="w-3 h-3" /> 미리보기
                </button>
              </div>
            </div>

            {!previewMode ? (
              <textarea
                rows={10}
                autoFocus
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="오늘 하루 어떤 일이 있었나요? (# 소제목, **강조**, > 인용구, - 목록 등 마크다운 사용 가능)"
                required
                className={`${fontClassName} w-full border border-[#d6c8b0] bg-white rounded-xl p-4 text-[15px] leading-[1.9] text-[#2b2017] focus:border-[#8b5e3c] outline-none resize-y`}
              />
            ) : (
              <div className="min-h-[240px] max-h-[360px] overflow-y-auto border border-[#d6c8b0] bg-[#fdfaf3] rounded-xl p-4">
                {content.trim() ? (
                  <DiaryMarkdownView
                    content={content}
                    fontClassName={fontClassName}
                  />
                ) : (
                  <p className="text-xs italic text-[#9c8b78] py-8 text-center">
                    미리볼 본문 내용이 없습니다.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 4. 오늘 좋았던 일 · 기억할 순간 (highlights) */}
          <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-amber-950 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                오늘 좋았던 일 · 감사한 순간 (highlights)
              </label>
              <button
                type="button"
                onClick={() => setHighlights((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-[11px] font-extrabold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> 한 줄 추가
              </button>
            </div>

            {highlights.length === 0 ? (
              <p className="text-[11px] italic text-amber-800/60">
                작더라도 좋았던 일을 남겨두고 싶을 때 추가해 보세요.
              </p>
            ) : (
              <div className="space-y-1.5">
                {highlights.map((val, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-amber-700 w-5 text-center">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={val}
                      onChange={(e) =>
                        setHighlights((prev) =>
                          prev.map((h, i) => (i === idx ? e.target.value : h))
                        )
                      }
                      placeholder="예: 퇴근길 노을이 유난히 예뻤음"
                      className="flex-1 border border-amber-200 bg-white rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setHighlights((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-amber-700/60 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 5. 내일을 위한 메모 · 첨부 사진 URL · 태그 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-[#5c4836] mb-1">
                내일의 나에게 · 다짐 (tomorrow_note)
              </label>
              <textarea
                rows={3}
                value={tomorrowNote}
                onChange={(e) => setTomorrowNote(e.target.value)}
                placeholder="내일 잊지 말아야 할 일이나 작은 다짐"
                className="w-full border border-[#d6c8b0] bg-white rounded-xl p-2.5 text-xs leading-relaxed outline-none focus:border-[#8b5e3c]"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#5c4836] mb-1">
                첨부 사진 URL (줄바꿈 구분, 선택)
              </label>
              <textarea
                rows={3}
                value={imageUrlsText}
                onChange={(e) => setImageUrlsText(e.target.value)}
                placeholder={'https://.../photo1.jpg\nhttps://.../photo2.jpg'}
                className="w-full border border-[#d6c8b0] bg-white rounded-xl p-2.5 text-xs font-mono leading-relaxed outline-none focus:border-[#8b5e3c]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-7">
              <label className="block text-xs font-extrabold text-[#5c4836] mb-1">
                태그 (인물 · 사건 · 주제, 쉼표 구분)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="예: 가족, 산책, 회고"
                className="w-full border border-[#d6c8b0] bg-white rounded-xl px-3 py-2 text-xs outline-none focus:border-[#8b5e3c]"
              />
            </div>

            {/* RAG 임베딩 제어 스위치 (기본 TRUE: 제외) */}
            <div className="sm:col-span-5 pt-4">
              <button
                type="button"
                onClick={() => setExcludeFromRag((prev) => !prev)}
                className={`w-full py-2 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  excludeFromRag
                    ? 'bg-[#efe8dc] border-[#b7a58c] text-[#4a3a2d]'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                }`}
                title="TRUE면 AI 챗봇(RAG) 검색·임베딩 대상에서 이 일기를 제외합니다"
              >
                {excludeFromRag ? (
                  <>
                    <ShieldOff className="w-4 h-4 text-[#8b5e3c]" />
                    AI 챗봇(RAG) 제외됨
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    AI 챗봇(RAG) 허용됨
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 하단 버튼 */}
          <div className="flex items-center justify-between pt-3 border-t border-[#e5d9c6]">
            <div>
              {isEdit && (
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleSoftDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  일기 삭제
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-[#6e5c4a] bg-[#eee6d8] hover:bg-[#e3d8c6] rounded-xl cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold text-white bg-[#3b2c22] hover:bg-[#523d2f] rounded-xl cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isEdit ? '수정 저장' : '일기 저장'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}