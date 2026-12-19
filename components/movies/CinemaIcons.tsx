'use client';

/** 빈티지 필름 영사기(Projector) + 영사 빔 커스텀 SVG */
export function VintageProjectorIcon({
  className = 'w-11 h-11',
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
      {/* 영사 빔 광선 */}
      <path
        d="M49 34L63 24V46L49 38V34Z"
        fill="url(#projector-beam-grad)"
        opacity="0.85"
      />
      <defs>
        <linearGradient
          id="projector-beam-grad"
          x1="49"
          y1="35"
          x2="63"
          y2="35"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#fbbf24" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fbbf24" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* 좌측 필름 릴 */}
      <circle
        cx="20"
        cy="18"
        r="10"
        fill="#272420"
        stroke="#e5a93c"
        strokeWidth="2.2"
      />
      <circle cx="20" cy="18" r="3" fill="#e5a93c" />
      <circle cx="20" cy="11.5" r="1.4" fill="#a89f91" />
      <circle cx="20" cy="24.5" r="1.4" fill="#a89f91" />
      <circle cx="13.5" cy="18" r="1.4" fill="#a89f91" />
      <circle cx="26.5" cy="18" r="1.4" fill="#a89f91" />

      {/* 우측 필름 릴 */}
      <circle
        cx="39"
        cy="20"
        r="8.5"
        fill="#272420"
        stroke="#e5a93c"
        strokeWidth="2.2"
      />
      <circle cx="39" cy="20" r="2.6" fill="#e5a93c" />
      <circle cx="39" cy="14.5" r="1.2" fill="#a89f91" />
      <circle cx="39" cy="25.5" r="1.2" fill="#a89f91" />

      {/* 영사기 본체 */}
      <rect
        x="11"
        y="28"
        width="32"
        height="18"
        rx="3"
        fill="#1e1b18"
        stroke="#d6c5a3"
        strokeWidth="2"
      />
      {/* 본체 디테일 램프/다이얼 */}
      <rect x="16" y="33" width="12" height="8" rx="1.5" fill="#2e2924" />
      <circle cx="34.5" cy="35.5" r="2" fill="#e5a93c" />
      <circle cx="34.5" cy="41" r="1.5" fill="#dc2626" />

      {/* 영사 렌즈 */}
      <path
        d="M43 32L49 29.5V42.5L43 40V32Z"
        fill="#3a332c"
        stroke="#e5a93c"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* 삼각대 다리 */}
      <path
        d="M21 46L15 58M33 46L39 58M27 46V56"
        stroke="#a89f91"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 35mm 필름 퍼포레이션(천공 구멍) 수평 스트립 */
export function FilmSprocketStrip() {
  return (
    <div
      aria-hidden="true"
      className="w-full h-5 bg-[#0b0a09] border-y border-amber-500/25 flex items-center justify-between px-3 overflow-hidden gap-2.5 select-none"
    >
      {Array.from({ length: 28 }).map((_, idx) => (
        <span
          key={idx}
          className="w-3.5 h-2.5 rounded-[2px] bg-[#24201c] border border-amber-200/15 shrink-0"
        />
      ))}
    </div>
  );
}