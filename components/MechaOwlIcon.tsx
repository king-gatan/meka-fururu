import React from 'react';

type MechaOwlIconProps = {
  className?: string;
};

export default function MechaOwlIcon({ className = 'w-10 h-10' }: MechaOwlIconProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="MEKA-FURURU 기계 부엉이"
    >
      {/* 귀 안테나 (기계 깃털) */}
      <path d="M16 18L10 8L24 13Z" fill="#334155" stroke="#0F172A" strokeWidth="2" strokeLinejoin="round" />
      <path d="M48 18L54 8L40 13Z" fill="#334155" stroke="#0F172A" strokeWidth="2" strokeLinejoin="round" />

      {/* 외장 섀시 (머리 + 몸통) */}
      <rect x="13" y="13" width="38" height="42" rx="16" fill="#475569" stroke="#0F172A" strokeWidth="2.5" />

      {/* 이마 장갑판 + 중앙 센서 */}
      <path d="M22 14H42L38 22H26L22 14Z" fill="#1E293B" />
      <circle cx="32" cy="18" r="2" fill="#38BDF8" />

      {/* 눈 바이저 프레임 */}
      <circle cx="24" cy="30" r="8.5" fill="#0F172A" stroke="#94A3B8" strokeWidth="2" />
      <circle cx="40" cy="30" r="8.5" fill="#0F172A" stroke="#94A3B8" strokeWidth="2" />

      {/* 빛나는 기계 눈동자 (앰버/시안 듀얼 렌즈) */}
      <circle cx="24" cy="30" r="4.5" fill="#F59E0B" />
      <circle cx="24" cy="30" r="2" fill="#FEF3C7" />
      <circle cx="40" cy="30" r="4.5" fill="#38BDF8" />
      <circle cx="40" cy="30" r="2" fill="#E0F2FE" />

      {/* 금속 부리 */}
      <path d="M29 36H35L32 42L29 36Z" fill="#F59E0B" stroke="#0F172A" strokeWidth="1.5" strokeLinejoin="round" />

      {/* 흉부 패널 & 리벳 */}
      <path d="M21 44H43V51C43 52.6569 41.6569 54 40 54H24C22.3431 54 21 52.6569 21 51V44Z" fill="#1E293B" />
      <line x1="25" y1="48" x2="39" y2="48" stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="27" y1="51.5" x2="37" y2="51.5" stroke="#64748B" strokeWidth="1.5" strokeLinecap="round" />

      {/* 양측 날개 관절 */}
      <path d="M13 30C9 33 9 43 13 47" stroke="#0F172A" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M51 30C55 33 55 43 51 47" stroke="#0F172A" strokeWidth="2.5" strokeLinecap="round" />

      {/* 기계 발톱 */}
      <path d="M23 55V59M26 55V58M38 55V58M41 55V59" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}