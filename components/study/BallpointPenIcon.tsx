'use client';

import { UNDERSTANDING_LABELS } from '@/lib/studyTypes';

/** 3색 볼펜(검정·파랑·빨강) 커스텀 SVG */
export function BallpointPenIcon({
  className = 'w-8 h-8',
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <g transform="rotate(35 32 32)">
        {/* 상단 3색 노크 슬라이더 (검정 · 파랑 · 빨강) */}
        <rect x="24" y="5" width="4" height="9" rx="1.5" fill="#1c1e21" />
        <rect x="30" y="3" width="4" height="11" rx="1.5" fill="#1d4ed8" />
        <rect x="36" y="6" width="4" height="8" rx="1.5" fill="#dc2626" />

        {/* 투명 클립 */}
        <path
          d="M40 12H43C44.1 12 45 12.9 45 14V29C45 30.1 44.1 31 43 31H40"
          stroke="#52525b"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* 볼펜 바디 (무지 반투명 화이트 배럴) */}
        <rect
          x="24"
          y="12"
          width="16"
          height="32"
          rx="3"
          fill="#fafaf9"
          stroke="#1c1e21"
          strokeWidth="2.2"
        />

        {/* 내부 3색 잉크 심 실루엣 */}
        <line x1="28.5" y1="15" x2="28.5" y2="41" stroke="#1c1e21" strokeWidth="1.6" />
        <line x1="32" y1="15" x2="32" y2="41" stroke="#1d4ed8" strokeWidth="1.6" />
        <line x1="35.5" y1="15" x2="35.5" y2="41" stroke="#dc2626" strokeWidth="1.6" />

        {/* 그립 링 */}
        <rect x="24" y="37" width="16" height="5" fill="#e5e5e5" stroke="#1c1e21" strokeWidth="1.8" />

        {/* 펜촉 콘 & 볼팁 */}
        <path
          d="M24.5 44L32 58L39.5 44H24.5Z"
          fill="#f4f4f5"
          stroke="#1c1e21"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M29.8 54L32 58.5L34.2 54H29.8Z" fill="#1d4ed8" />
        <circle cx="32" cy="59.2" r="1.4" fill="#1c1e21" />
      </g>
    </svg>
  );
}

/** 이해도(1~5) 볼펜 잉크 점 표시기 */
export function UnderstandingInkDots({
  level,
  showLabel = false,
}: {
  level: number | null;
  showLabel?: boolean;
}) {
  if (!level) {
    return <span className="text-xs text-neutral-300 font-mono">-</span>;
  }

  const label = UNDERSTANDING_LABELS[level] || '';

  return (
    <div
      className="inline-flex flex-col items-center gap-0.5"
      title={`이해도 ${level}/5 (${label})`}
    >
      <div className="inline-flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => {
          const filled = n <= level;
          return (
            <span
              key={n}
              className={`w-2 h-2 rounded-full transition-colors ${
                filled
                  ? level >= 4
                    ? 'bg-[#1d4ed8]'
                    : level === 3
                    ? 'bg-[#1c1e21]'
                    : 'bg-[#dc2626]'
                  : 'bg-neutral-200'
              }`}
            />
          );
        })}
      </div>
      {showLabel && (
        <span className="text-[10px] font-bold text-neutral-500">{label}</span>
      )}
    </div>
  );
}