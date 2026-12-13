'use client';

import { useState, useEffect } from 'react';
import {
  X,
  FileText,
  Loader2,
  ExternalLink,
  Copy,
  Check,
  BookOpen,
} from 'lucide-react';
import {
  type BookItem,
  getBookSummaryStorageUrl,
} from '@/lib/bookTypes';

type Props = {
  book: BookItem;
  serifClassName: string;
  onClose: () => void;
};

type SummaryLoadState =
  | { status: 'loading' }
  | { status: 'markdown'; content: string; url: string; ext: 'md' | 'txt' }
  | { status: 'pdf'; url: string }
  | { status: 'missing' };

/** 외부 라이브러리 없이 마크다운 인라인(**굵게**, `코드`) 안전 렌더링 */
function renderInlineText(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[#1f1a15]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#ede6d8] text-[#5c3d28] font-mono text-[0.88em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

/** 가벼운 책 노트용 마크다운 블록 렌더러 */
function SimpleMarkdownView({
  content,
  serifClassName,
}: {
  content: string;
  serifClassName: string;
}) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');

  return (
    <div className="space-y-2.5 text-[14px] leading-[1.85] text-[#2e2720]">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trimEnd();
        const trimmed = line.trim();

        if (!trimmed) {
          return <div key={idx} className="h-2" />;
        }

        if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
          return (
            <hr key={idx} className="my-4 border-t border-[#d8cdb8]" />
          );
        }

        if (trimmed.startsWith('### ')) {
          return (
            <h4
              key={idx}
              className={`${serifClassName} text-base font-bold text-[#3c2d20] pt-3`}
            >
              {renderInlineText(trimmed.slice(4))}
            </h4>
          );
        }

        if (trimmed.startsWith('## ')) {
          return (
            <h3
              key={idx}
              className={`${serifClassName} text-lg font-bold text-[#2b2118] pt-4 pb-1 border-b border-[#e5dccb]`}
            >
              {renderInlineText(trimmed.slice(3))}
            </h3>
          );
        }

        if (trimmed.startsWith('# ')) {
          return (
            <h2
              key={idx}
              className={`${serifClassName} text-xl font-bold text-[#1f1812] pt-2 pb-1.5 border-b-2 border-[#3c2d20]/30`}
            >
              {renderInlineText(trimmed.slice(2))}
            </h2>
          );
        }

        if (trimmed.startsWith('> ')) {
          return (
            <blockquote
              key={idx}
              className={`${serifClassName} border-l-[3px] border-[#8c5a3c] bg-[#f4ede0]/80 pl-3.5 pr-3 py-2 text-[#4a3b2e] italic rounded-r-md`}
            >
              {renderInlineText(trimmed.slice(2))}
            </blockquote>
          );
        }

        const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="text-[#8c5a3c] font-bold mt-0.5">•</span>
              <p className="flex-1 break-words">
                {renderInlineText(bulletMatch[1])}
              </p>
            </div>
          );
        }

        const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="font-mono text-xs font-bold text-[#8c5a3c] mt-1 shrink-0">
                {numMatch[1]}
              </span>
              <p className="flex-1 break-words">
                {renderInlineText(numMatch[2])}
              </p>
            </div>
          );
        }

        return (
          <p key={idx} className="break-words">
            {renderInlineText(line)}
          </p>
        );
      })}
    </div>
  );
}

export default function BookSummaryModal({
  book,
  serifClassName,
  onClose,
}: Props) {
  const [state, setState] = useState<SummaryLoadState>({ status: 'loading' });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;

    const loadSummary = async () => {
      setState({ status: 'loading' });

      // 1) .md -> 2) .txt 순서로 텍스트 요약 탐색
      for (const ext of ['md', 'txt'] as const) {
        const url = getBookSummaryStorageUrl(book.id, ext);
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (cancelled) return;
          const ct = res.headers.get('content-type') || '';
          if (res.ok && !ct.includes('text/html')) {
            const text = await res.text();
            if (cancelled) return;
            setState({ status: 'markdown', content: text, url, ext });
            return;
          }
        } catch {
          // 다음 확장자 폴백 시도
        }
      }

      // 3) .pdf 탐색
      const pdfUrl = getBookSummaryStorageUrl(book.id, 'pdf');
      try {
        const res = await fetch(pdfUrl, { method: 'HEAD', cache: 'no-store' });
        if (cancelled) return;
        if (res.ok) {
          setState({ status: 'pdf', url: pdfUrl });
          return;
        }
      } catch {
        // 없음 처리
      }

      if (!cancelled) {
        setState({ status: 'missing' });
      }
    };

    loadSummary();
    return () => {
      cancelled = true;
    };
  }, [book.id]);

  const handleCopyFilename = async () => {
    try {
      await navigator.clipboard.writeText(`${book.id}.md`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // 클립보드 권한 미허용 시 무시
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-[#1a1510]/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#fcf9f2] w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl border border-[#cfc2ab] flex flex-col overflow-hidden"
      >
        {/* 상단 헤더 */}
        <div className="bg-[#2c241d] text-[#f8f3ea] px-5 py-4 flex items-center justify-between gap-3 shrink-0 border-b-2 border-[#8c5a3c]">
          <div className="min-w-0">
            <div className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#d8bfa8]">
              READING SUMMARY NOTE
            </div>
            <h2
              className={`${serifClassName} text-base sm:text-lg font-bold truncate mt-0.5 flex items-center gap-2`}
            >
              <FileText className="w-4 h-4 text-[#d9a773] shrink-0" />
              <span>{book.title} — 독서 요약</span>
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(state.status === 'markdown' || state.status === 'pdf') && (
              <a
                href={state.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-[#f8f3ea]"
              >
                원본 열기 <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 본문 */}
        <div className="overflow-y-auto flex-1 p-5 sm:p-8">
          {state.status === 'loading' && (
            <div className="py-20 flex flex-col items-center justify-center gap-2 text-sm font-bold text-[#6e5640]">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span>Storage에서 독서 요약 노트를 불러오는 중...</span>
            </div>
          )}

          {state.status === 'markdown' && (
            <article className="max-w-2xl mx-auto">
              <div className="mb-5 pb-3 border-b border-dashed border-[#d6c9b4] flex flex-wrap items-center justify-between gap-2 text-xs text-[#7c6a57]">
                <span className="font-bold">{book.authors.join(', ')}</span>
                <span className="font-mono text-[11px]">
                  summary/{book.id}.{state.ext}
                </span>
              </div>

              {state.ext === 'md' ? (
                <SimpleMarkdownView
                  content={state.content}
                  serifClassName={serifClassName}
                />
              ) : (
                <pre className="whitespace-pre-wrap font-sans text-sm leading-[1.85] text-[#2e2720]">
                  {state.content}
                </pre>
              )}
            </article>
          )}

          {state.status === 'pdf' && (
            <div className="space-y-3 h-full">
              <iframe
                src={state.url}
                title={`${book.title} 독서 요약 PDF`}
                className="w-full h-[65vh] rounded-xl border border-[#d6c9b4] bg-white"
              />
            </div>
          )}

          {state.status === 'missing' && (
            <div className="py-14 text-center max-w-md mx-auto space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#efe7d8] text-[#8c5a3c] mx-auto flex items-center justify-center">
                <BookOpen className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3
                  className={`${serifClassName} text-lg font-bold text-[#2b2118]`}
                >
                  아직 업로드된 독서 요약 파일이 없습니다
                </h3>
                <p className="text-xs text-[#6f5e4d] leading-relaxed">
                  Supabase Storage의 아래 경로에 <strong>.md</strong>,{' '}
                  <strong>.txt</strong> 또는 <strong>.pdf</strong> 파일을 올리면
                  이 창에서 바로 열람할 수 있습니다.
                </p>
              </div>

              <div className="bg-[#f3ece0] border border-[#d8cbb5] rounded-xl p-3 text-left space-y-2">
                <div className="text-[11px] font-bold text-[#7c6a57]">
                  권장 업로드 경로
                </div>
                <div className="flex items-center justify-between gap-2 bg-white border border-[#e3d7c3] rounded-lg px-3 py-2">
                  <code className="text-xs font-mono text-[#2b2118] break-all">
                    meka-fururu/books/summary/{book.id}.md
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyFilename}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#2c241d] hover:bg-[#47392d] text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3 h-3" /> 복사됨
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> 파일명 복사
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}