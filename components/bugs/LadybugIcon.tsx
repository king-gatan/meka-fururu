'use client';

import { ANNOYANCE_LABELS } from '@/lib/bugTypes';

export function LadybugIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* 더듬이 */}
      <path
        d="M25 14C22 9 18 7 15 8"
        stroke="#1f2328"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M39 14C42 9 46 7 49 8"
        stroke="#1f2328"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="14.5" cy="8" r="2" fill="#1f2328" />
      <circle cx="49.5" cy="8" r="2" fill="#1f2328" />

      {/* 다리 6개 */}
      <path
        d="M14 27L7 23M12 37L5 38M15 47L9 53"
        stroke="#1f2328"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M50 27L57 23M52 37L59 38M49 47L55 53"
        stroke="#1f2328"
        strokeWidth="2.8"
        strokeLinecap="round"
      />

      {/* 머리 */}
      <path
        d="M21 22C21 15.5 25.8 11 32 11C38.2 11 43 15.5 43 22H21Z"
        fill="#1f2328"
      />
      {/* 눈 하이라이트 */}
      <circle cx="27" cy="16.5" r="1.6" fill="#fff5f5" />
      <circle cx="37" cy="16.5" r="1.6" fill="#fff5f5" />

      {/* 빨간 등딱지 */}
      <ellipse
        cx="32"
        cy="39"
        rx="20"
        ry="19"
        fill="#dc2626"
        stroke="#1f2328"
        strokeWidth="3"
      />
      {/* 광택 */}
      <path
        d="M20 29C22 25.5 25.5 23.5 29 23"
        stroke="#fca5a5"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* 중앙 날개선 */}
      <line
        x1="32"
        y1="20"
        x2="32"
        y2="58"
        stroke="#1f2328"
        strokeWidth="3"
      />

      {/* 무당벌레 검정 점 */}
      <circle cx="22.5" cy="33" r="3.4" fill="#1f2328" />
      <circle cx="41.5" cy="33" r="3.4" fill="#1f2328" />
      <circle cx="20.5" cy="45" r="3" fill="#1f2328" />
      <circle cx="43.5" cy="45" r="3" fill="#1f2328" />
      <circle cx="26.5" cy="51.5" r="2.3" fill="#1f2328" />
      <circle cx="37.5" cy="51.5" r="2.3" fill="#1f2328" />
    </svg>
  );
}

/** 불편 강도(1~5)를 무당벌레 등딱지 점(1~5개)으로 시각화 */
export function LadybugSpots({
  level,
  showLabel = false,
}: {
  level: number | null;
  showLabel?: boolean;
}) {
  if (!level) {
    return <span className="text-xs text-stone-300 font-semibold">-</span>;
  }

  const label = ANNOYANCE_LABELS[level] || '';

  return (
    <div
      className="inline-flex flex-col items-center gap-0.5"
      title={`불편 강도 ${level}/5 (${label})`}
    >
      <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-red-50 border border-red-200/90">
        {[1, 2, 3, 4, 5].map((n) => {
          const filled = n <= level;
          return (
            <span
              key={n}
              className={`w-2 h-2 rounded-full transition-colors ${
                filled
                  ? level >= 4
                    ? 'bg-[#1f2328] ring-1 ring-red-400/60'
                    : 'bg-[#1f2328]'
                  : 'bg-red-200/60'
              }`}
            />
          );
        })}
      </div>
      {showLabel && (
        <span className="text-[10px] font-bold text-stone-500">
          {level}/5 · {label}
        </span>
      )}
    </div>
  );
}