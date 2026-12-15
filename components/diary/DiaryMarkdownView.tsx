'use client';

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[#1f1914]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#efe7d8] text-[#5e3d28] font-mono text-[0.86em]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-[#4f4033]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function DiaryMarkdownView({
  content,
  fontClassName,
}: {
  content: string;
  fontClassName: string;
}) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');

  return (
    <div
      className={`${fontClassName} text-[15px] sm:text-[16px] leading-[2rem] text-[#2c241d] tracking-[-0.01em] space-y-1`}
    >
      {lines.map((rawLine, idx) => {
        const line = rawLine.trimEnd();
        const trimmed = line.trim();

        if (!trimmed) {
          return <div key={idx} className="h-4" />;
        }

        if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
          return (
            <hr key={idx} className="my-4 border-t border-dashed border-[#c9b99f]" />
          );
        }

        if (trimmed.startsWith('### ')) {
          return (
            <h4
              key={idx}
              className="text-[17px] font-bold text-[#3f2e21] pt-3 pb-0.5"
            >
              {renderInlineMarkdown(trimmed.slice(4))}
            </h4>
          );
        }

        if (trimmed.startsWith('## ')) {
          return (
            <h3
              key={idx}
              className="text-[19px] font-bold text-[#2b2017] pt-3 pb-1 border-b border-[#dfd3be]"
            >
              {renderInlineMarkdown(trimmed.slice(3))}
            </h3>
          );
        }

        if (trimmed.startsWith('# ')) {
          return (
            <h2
              key={idx}
              className="text-[21px] font-bold text-[#1f1710] pt-2 pb-1.5 border-b-2 border-[#7b5539]/35"
            >
              {renderInlineMarkdown(trimmed.slice(2))}
            </h2>
          );
        }

        if (trimmed.startsWith('> ')) {
          return (
            <blockquote
              key={idx}
              className="border-l-[3px] border-[#8b5e3c] bg-[#f4ece0]/85 pl-4 pr-3 py-1.5 my-2 text-[#4a3a2d] italic rounded-r-lg"
            >
              {renderInlineMarkdown(trimmed.slice(2))}
            </blockquote>
          );
        }

        const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="text-[#8b5e3c] font-bold select-none">•</span>
              <p className="flex-1 break-words">
                {renderInlineMarkdown(bulletMatch[1])}
              </p>
            </div>
          );
        }

        const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="font-mono text-xs font-bold text-[#8b5e3c] mt-1.5 shrink-0">
                {numMatch[1]}
              </span>
              <p className="flex-1 break-words">
                {renderInlineMarkdown(numMatch[2])}
              </p>
            </div>
          );
        }

        return (
          <p key={idx} className="break-words">
            {renderInlineMarkdown(line)}
          </p>
        );
      })}
    </div>
  );
}