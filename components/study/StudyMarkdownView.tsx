'use client';

import { useState, useMemo } from 'react';
import hljs from 'highlight.js';
import 'highlight.js/styles/atom-one-dark.css';
import { Copy, Check } from 'lucide-react';

type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'code'; lang: string; code: string };

/** 펜스 코드블록(```lang ... ```)과 일반 마크다운 텍스트 블록 분리 */
function splitMarkdownBlocks(content: string): ContentBlock[] {
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: ContentBlock[] = [];

  let textBuf: string[] = [];
  let inCode = false;
  let codeLang = '';
  let codeBuf: string[] = [];

  const flushText = () => {
    if (textBuf.length > 0) {
      blocks.push({ type: 'text', text: textBuf.join('\n') });
      textBuf = [];
    }
  };

  for (const line of lines) {
    const fenceMatch = line.match(/^```([a-zA-Z0-9_+-]*)\s*$/);
    if (!inCode && fenceMatch) {
      flushText();
      inCode = true;
      codeLang = fenceMatch[1] || '';
      codeBuf = [];
    } else if (inCode && /^```\s*$/.test(line)) {
      blocks.push({
        type: 'code',
        lang: codeLang,
        code: codeBuf.join('\n'),
      });
      inCode = false;
      codeLang = '';
      codeBuf = [];
    } else if (inCode) {
      codeBuf.push(line);
    } else {
      textBuf.push(line);
    }
  }

  if (inCode) {
    blocks.push({ type: 'code', lang: codeLang, code: codeBuf.join('\n') });
  } else {
    flushText();
  }

  return blocks;
}

/**
 * 인라인 마크다운 렌더링
 * - ==형광펜==
 * - ***굵게+기울임***
 * - **굵게**
 * - *기울임*
 * - `인라인 코드`, [링크](url)
 * (형광펜과 굵게/기울임의 상호 중첩도 지원)
 */
function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(
    /(==[^=\n]+==|\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*[^*\n]+\*)/g
  );

  return parts.map((part, idx) => {
    // 1. 형광펜 (==텍스트==)
    if (part.startsWith('==') && part.endsWith('==') && part.length > 4) {
      return (
        <mark
          key={idx}
          className="bg-yellow-200/85 text-[#111315] px-1 py-0.5 rounded-sm box-decoration-clone"
        >
          {renderInline(part.slice(2, -2))}
        </mark>
      );
    }

    // 2. 굵게 + 기울임 (***텍스트***)
    if (part.startsWith('***') && part.endsWith('***') && part.length > 6) {
      return (
        <strong key={idx} className="font-bold text-[#111315]">
          <em className="italic">{renderInline(part.slice(3, -3))}</em>
        </strong>
      );
    }

    // 3. 굵게 (**텍스트**)
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[#111315]">
          {renderInline(part.slice(2, -2))}
        </strong>
      );
    }

    // 4. 인라인 코드 (`코드`)
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200/80 text-[#1e40af] font-mono text-[0.86em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    // 5. 하이퍼링크 ([텍스트](url))
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#1d4ed8] underline decoration-blue-300 hover:decoration-[#1d4ed8] underline-offset-2 font-semibold"
        >
          {linkMatch[1]}
        </a>
      );
    }

    // 6. 기울임 (*텍스트*)
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-neutral-700">
          {renderInline(part.slice(1, -1))}
        </em>
      );
    }

    return <span key={idx}>{part}</span>;
  });
}

function HighlightedCodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const html = useMemo(() => {
    try {
      const normalizedLang = lang.trim().toLowerCase();
      if (normalizedLang && hljs.getLanguage(normalizedLang)) {
        return hljs.highlight(code, {
          language: normalizedLang,
          ignoreIllegals: true,
        }).value;
      }
      return hljs.highlightAuto(code).value;
    } catch {
      return code
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }
  }, [lang, code]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // 클립보드 권한 미허용 시 무시
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-neutral-800 bg-[#1a1d24] shadow-xs">
      <div className="px-3.5 py-1.5 bg-[#12141a] border-b border-white/10 flex items-center justify-between text-[11px] font-mono">
        <span className="text-neutral-400 font-bold uppercase">
          {lang || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-neutral-300 hover:text-white cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" /> 복사됨
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" /> 복사
            </>
          )}
        </button>
      </div>
      <div className="overflow-x-auto p-3.5">
        <pre className="m-0 text-xs sm:text-[13px] leading-6 font-mono text-neutral-100 whitespace-pre">
          <code
            className="hljs !bg-transparent !p-0"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </pre>
      </div>
    </div>
  );
}

export default function StudyMarkdownView({
  content,
  fontClassName,
}: {
  content: string;
  fontClassName: string;
}) {
  const blocks = useMemo(() => splitMarkdownBlocks(content), [content]);

  return (
    <div
      className={`${fontClassName} text-[15px] sm:text-[16px] leading-[1.9] text-[#1c1e21] space-y-2`}
    >
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return (
            <HighlightedCodeBlock
              key={`code-${bIdx}`}
              lang={block.lang}
              code={block.code}
            />
          );
        }

        const lines = block.text.split('\n');
        return (
          <div key={`txt-${bIdx}`} className="space-y-1.5">
            {lines.map((rawLine, lIdx) => {
              const line = rawLine.trimEnd();
              const trimmed = line.trim();

              if (!trimmed) return <div key={lIdx} className="h-2.5" />;

              if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
                return (
                  <hr
                    key={lIdx}
                    className="my-4 border-t border-dashed border-neutral-300"
                  />
                );
              }

              if (trimmed.startsWith('### ')) {
                return (
                  <h4
                    key={lIdx}
                    className="text-base sm:text-[17px] font-bold text-[#1d4ed8] pt-3 pb-0.5"
                  >
                    {renderInline(trimmed.slice(4))}
                  </h4>
                );
              }

              if (trimmed.startsWith('## ')) {
                return (
                  <h3
                    key={lIdx}
                    className="text-lg sm:text-[19px] font-bold text-[#1c1e21] pt-4 pb-1 border-b border-neutral-200"
                  >
                    <span className="inline-block w-1.5 h-4 bg-[#1d4ed8] rounded-full mr-2 align-middle" />
                    {renderInline(trimmed.slice(3))}
                  </h3>
                );
              }

              if (trimmed.startsWith('# ')) {
                return (
                  <h2
                    key={lIdx}
                    className="text-xl sm:text-2xl font-bold text-[#111315] pt-2 pb-1.5 border-b-2 border-[#1c1e21]"
                  >
                    {renderInline(trimmed.slice(2))}
                  </h2>
                );
              }

              if (trimmed.startsWith('> ')) {
                return (
                  <blockquote
                    key={lIdx}
                    className="border-l-[3px] border-[#1d4ed8] bg-blue-50/45 pl-4 pr-3 py-2 my-2 text-neutral-700 rounded-r-lg"
                  >
                    {renderInline(trimmed.slice(2))}
                  </blockquote>
                );
              }

              const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
              if (bulletMatch) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-2">
                    <span className="text-[#1d4ed8] font-black select-none">
                      •
                    </span>
                    <p className="flex-1 break-words">
                      {renderInline(bulletMatch[1])}
                    </p>
                  </div>
                );
              }

              const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
              if (numMatch) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-2">
                    <span className="font-mono text-xs font-bold text-[#1d4ed8] mt-1.5 shrink-0">
                      {numMatch[1]}
                    </span>
                    <p className="flex-1 break-words">
                      {renderInline(numMatch[2])}
                    </p>
                  </div>
                );
              }

              return (
                <p key={lIdx} className="break-words">
                  {renderInline(line)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}