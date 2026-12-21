import Link from 'next/link';
import {
  Wallet,
  CalendarClock,
  StickyNote,
  BookHeart,
  Bug,
  FolderKanban,
  Grid3X3,
  UtensilsCrossed,
  Stethoscope,
  BookOpen,
  Dumbbell,
  Plane,
  Star,
  GraduationCap,
  Cpu,
  Clapperboard,
  Salad,
  HeartPulse,
  Shirt,
} from 'lucide-react';
import MechaOwlIcon from '@/components/MechaOwlIcon';

const MENU_ITEMS = [
  { href: '/ledger', label: '가계부', icon: Wallet, color: 'text-emerald-600', ready: true },
  { href: '/planner', label: '플래너', icon: CalendarClock, color: 'text-blue-600', ready: true },
  { href: '/memo', label: '메모', icon: StickyNote, color: 'text-amber-500', ready: true },
  { href: '/diary', label: '일기', icon: BookHeart, color: 'text-rose-500', ready: true },
  { href: '/bugs', label: '버그 리스트', icon: Bug, color: 'text-red-600', ready: true },
  { href: '/projects', label: '프로젝트', icon: FolderKanban, color: 'text-indigo-600', ready: true },
  { href: '/mandalart', label: '만다라트', icon: Grid3X3, color: 'text-violet-600', ready: true },
  { href: '/recipes', label: '레시피', icon: UtensilsCrossed, color: 'text-orange-500', ready: true },
  { href: '/medical-records', label: '의료 기록', icon: Stethoscope, color: 'text-teal-600', ready: true },
  { href: '/health', label: '증상 & 체중 기록', icon: HeartPulse, color: 'text-teal-600', ready: true },
  { href: '/books', label: '독서', icon: BookOpen, color: 'text-cyan-600', ready: true },
  { href: '/workout', label: '운동 기록', icon: Dumbbell, color: 'text-sky-600', ready: true },
  { href: '/travel', label: '여행 기록', icon: Plane, color: 'text-blue-500', ready: true },
  { href: '/reviews', label: '리뷰', icon: Star, color: 'text-yellow-500', ready: true },
  { href: '/study', label: '스터디', icon: GraduationCap, color: 'text-purple-600', ready: true },
  { href: '/programs', label: '프로그램', icon: Cpu, color: 'text-slate-700', ready: true },
  { href: '/movies', label: '영화', icon: Clapperboard, color: 'text-amber-600', ready: true },
  { href: '/meals', label: '식단', icon: Salad, color: 'text-emerald-600', ready: true },
  { href: '/fashion', label: '패션', icon: Shirt, color: 'text-amber-700', ready: true },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#f5f6f8] px-5 py-12 md:py-16">
      <div className="max-w-4xl mx-auto">
        {/* 상단 브랜드 헤더 + 기계 부엉이 마스코트 */}
        <header className="flex flex-col items-center justify-center mb-12">
          <div className="flex items-center gap-3.5">
            <MechaOwlIcon className="w-12 h-12 md:w-14 md:h-14 drop-shadow-sm" />
            <h1 className="text-3xl md:text-4xl font-black tracking-[0.14em] text-[#0f172a]">
              MEKA-FURURU
            </h1>
          </div>
          <p className="mt-2 text-xs font-semibold tracking-widest text-slate-400 uppercase">
            Personal Life Archive &amp; Dashboard
          </p>
        </header>

        {/* 15개 모듈 카드 그리드 */}
        <section className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 md:gap-6">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group relative bg-white rounded-3xl p-6 h-40 md:h-44 flex flex-col items-center justify-center gap-3.5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] hover:shadow-[0_12px_30px_rgba(15,23,42,0.12)] hover:-translate-y-1 transition-all duration-200 border border-slate-100"
              >
                {!item.ready && (
                  <span className="absolute top-3 right-3 text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                    준비중
                  </span>
                )}
                <Icon
                  className={`w-10 h-10 ${item.color} group-hover:scale-110 transition-transform duration-200`}
                  strokeWidth={2}
                />
                <span className="text-[15px] font-extrabold text-slate-800 tracking-tight">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </section>
      </div>
    </main>
  );
}