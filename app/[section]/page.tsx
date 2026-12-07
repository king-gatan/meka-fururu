import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import MechaOwlIcon from '@/components/MechaOwlIcon';

const LABELS: Record<string, string> = {
  planner: '플래너',
  memo: '메모',
  diary: '일기',
  bugs: '버그 리스트',
  projects: '프로젝트',
  mandalart: '만다라트',
  recipes: '레시피',
  medical: '의료 기록',
  books: '독서',
  workout: '운동 기록',
  travel: '여행 기록',
  reviews: '리뷰',
  study: '스터디',
  programs: '프로그램',
};

async function SectionTitle({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const title = LABELS[section] || section;

  return <h1 className="text-2xl font-black text-slate-900 mb-2">{title}</h1>;
}

export default function PlaceholderPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  return (
    <main className="min-h-screen bg-[#f5f6f8] flex flex-col items-center justify-center p-6 text-center">
      <MechaOwlIcon className="w-20 h-20 mb-4" />
      <Suspense
        fallback={
          <h1 className="text-2xl font-black text-slate-400 mb-2">불러오는 중...</h1>
        }
      >
        <SectionTitle params={params} />
      </Suspense>
      <p className="text-sm text-slate-500 mb-6">
        해당 DB 테이블 및 페이지가 아직 연결되지 않았습니다.
      </p>
      <Link
        href="/"
        className="inline-flex items-center gap-2 bg-[#156082] hover:bg-[#0f4863] text-white text-sm font-bold px-5 py-2.5 rounded-xl shadow-sm transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> 메인으로 돌아가기
      </Link>
    </main>
  );
}