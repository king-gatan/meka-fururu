'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  FileEdit,
  Pin,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import MechaOwlIcon from '@/components/MechaOwlIcon';
import ProjectDetailModal from '@/components/projects/ProjectDetailModal';
import ProjectFormModal from '@/components/projects/ProjectFormModal';
import KanbanBoardTab from '@/components/projects/KanbanBoardTab';
import TroubleshootingTab from '@/components/projects/TroubleshootingTab';
import MaintenanceLogsTab from '@/components/projects/MaintenanceLogsTab';
import {
  type ProjectItem,
  PROJECT_STATUS_BADGE_CLASS,
  normalizeProjectRow,
} from '@/lib/projectTypes';

type TabKey = 'list' | 'kanban' | 'troubleshooting' | 'maintenance';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'list', label: '프로젝트 목록' },
  { key: 'kanban', label: '칸반 보드' },
  { key: 'troubleshooting', label: '트러블슈팅 로그' },
  { key: 'maintenance', label: '유지보수 로그' },
];

export default function ProjectsPage() {
  const [todayStr, setTodayStr] = useState('');
  const [activeTab, setActiveTab] = useState<TabKey>('list');

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // 탭 1 모달 상태
  const [detailProject, setDetailProject] = useState<ProjectItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectItem | null>(
    null
  );

  // 클라이언트 마운트 시점에만 오늘 날짜 계산 (Next.js 16 cacheComponents 호환)
  useEffect(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setTodayStr(`${y}-${m}-${day}`);
  }, []);

  const fetchProjects = useCallback(async (preferProjectId?: string | null) => {
    setIsLoading(true);
    setErrorMsg('');

    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .is('deleted_at', null)
      .order('is_pinned', { ascending: false })
      .order('updated_at', { ascending: false });

    if (error) {
      setErrorMsg(`프로젝트 목록 불러오기 실패: ${error.message}`);
      setIsLoading(false);
      return;
    }

    const list = (data || []).map((row) =>
      normalizeProjectRow(row as Record<string, unknown>)
    );
    setProjects(list);

    setSelectedProjectId((prev) => {
      if (preferProjectId && list.some((p) => p.id === preferProjectId)) {
        return preferProjectId;
      }
      if (prev && list.some((p) => p.id === prev)) {
        return prev;
      }
      return list[0]?.id ?? null;
    });

    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  return (
    <main className="min-h-screen bg-[#f5f6f8] px-4 sm:px-8 py-7">
      <div className="max-w-[1220px] mx-auto">
        {/* 상단 헤더 */}
        <header className="grid grid-cols-3 items-center mb-6">
          <Link
            href="/"
            className="justify-self-start inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> MEKA-FURURU
          </Link>

          <div className="flex items-center justify-center gap-2.5">
            <MechaOwlIcon className="w-8 h-8" />
            <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
              프로젝트
            </h1>
          </div>

          <div className="justify-self-end text-xs font-extrabold text-slate-500">
            총 {projects.length}건
          </div>
        </header>

        {/* 상단 탭 바 (+ 프로젝트 목록 탭일 때 우측 [내용 추가] 버튼) */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="inline-flex flex-wrap rounded-xl border border-slate-800 bg-white overflow-hidden shadow-2xs">
            {TABS.map((tab, idx) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-4 py-2 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer ${
                    idx > 0 ? 'border-l border-slate-800' : ''
                  } ${
                    isActive
                      ? 'bg-[#1b4d5c] text-white'
                      : 'bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'list' && (
            <button
              type="button"
              onClick={() => {
                setEditingProject(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-extrabold rounded-xl bg-[#1b4d5c] hover:bg-[#133844] text-white shadow-sm cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" /> 내용 추가
            </button>
          )}
        </div>

        {/* 에러 / 토스트 배너 */}
        {errorMsg && (
          <div className="mb-3 flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold px-4 py-3 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {toastMsg && !errorMsg && (
          <div className="mb-3 flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold px-4 py-2 rounded-xl">
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="cursor-pointer opacity-60 hover:opacity-100"
            >
              닫기
            </button>
          </div>
        )}

        {/* =====================================================
         * TAB 1: 프로젝트 목록
         * ===================================================== */}
        {activeTab === 'list' && (
          <div className="space-y-3">
            <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse min-w-[740px] text-sm">
                  <thead>
                    <tr className="bg-[#1b4d5c] text-white text-xs tracking-wider">
                      <th className="py-3.5 px-4 font-extrabold w-56 text-center">
                        프로젝트명
                      </th>
                      <th className="py-3.5 px-4 font-extrabold w-44 text-center">
                        진행 현황
                      </th>
                      <th className="py-3.5 px-4 font-extrabold text-center">
                        요약
                      </th>
                      <th className="py-3.5 px-4 font-extrabold w-48 text-center">
                        프로젝트 기간
                      </th>
                      <th className="py-3.5 px-3 font-extrabold w-14 text-center">
                        편집
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-16 text-center text-sm font-bold text-[#1b4d5c]"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Loader2 className="w-5 h-5 animate-spin" /> 프로젝트 목록을 불러오는 중...
                          </span>
                        </td>
                      </tr>
                    ) : projects.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-16 text-center text-sm font-bold text-slate-400"
                        >
                          등록된 프로젝트가 없습니다. 우측 상단 [내용 추가] 버튼으로 첫 프로젝트를 만들어 보세요.
                        </td>
                      </tr>
                    ) : (
                      projects.map((project, idx) => {
                        const displayEnd =
                          project.end_date || project.target_end_date;
                        const isTargetEnd =
                          !project.end_date && Boolean(project.target_end_date);

                        return (
                          <tr
                            key={project.id}
                            className={`transition-colors ${
                              idx % 2 === 1 ? 'bg-[#f8f9fa]' : 'bg-white'
                            } hover:bg-[#eef5f7]`}
                          >
                            {/* 프로젝트명 클릭 -> 읽기 전용 상세 모달 */}
                            <td className="py-3.5 px-4 text-center">
                              <button
                                type="button"
                                onClick={() => setDetailProject(project)}
                                className="inline-flex items-center justify-center gap-1.5 font-black text-slate-900 hover:text-[#1b4d5c] hover:underline cursor-pointer"
                              >
                                {project.is_pinned && (
                                  <Pin className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />
                                )}
                                <span>{project.name}</span>
                              </button>
                            </td>

                            {/* 진행 현황: status + 수동 progress_pct */}
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-full text-xs font-extrabold ${
                                  PROJECT_STATUS_BADGE_CLASS[project.status]
                                }`}
                              >
                                {project.status} ({project.progress_pct}%)
                              </span>
                            </td>

                            {/* 요약 */}
                            <td className="py-3.5 px-4 text-center text-slate-700 font-semibold break-words">
                              {project.summary?.trim() || (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>

                            {/* 프로젝트 기간: start_date ~ end_date (없으면 target_end_date) */}
                            <td className="py-3.5 px-4 text-center font-mono text-xs font-bold text-slate-700 whitespace-nowrap">
                              {project.start_date || displayEnd ? (
                                <div className="leading-snug">
                                  <div>{project.start_date || '미정'}</div>
                                  <div className="text-slate-500">
                                    ~ {displayEnd || '미정'}
                                    {isTargetEnd && (
                                      <span className="font-sans text-[10px] font-bold text-slate-400 ml-1">
                                        (목표)
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <span className="font-sans text-slate-300">-</span>
                              )}
                            </td>

                            {/* 행 끝 편집 버튼 */}
                            <td className="py-3.5 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProject(project);
                                  setFormOpen(true);
                                }}
                                className="p-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1b4d5c] hover:bg-[#1b4d5c] hover:text-white text-slate-500 transition-colors cursor-pointer"
                                title="프로젝트 편집"
                              >
                                <FileEdit className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <p className="text-[11px] font-semibold text-slate-400 text-right">
              Tip: 프로젝트명을 클릭하면 상세 정보 모달이 열리고, 우측 편집 버튼으로 수정·삭제할 수 있습니다.
            </p>
          </div>
        )}

        {/* =====================================================
         * TAB 2: 칸반 보드
         * ===================================================== */}
        {activeTab === 'kanban' && (
          <KanbanBoardTab
            projects={projects}
            selectedProjectId={selectedProjectId}
            onSelectProject={setSelectedProjectId}
            onToast={setToastMsg}
          />
        )}

        {/* =====================================================
         * TAB 3: 트러블슈팅 로그
         * ===================================================== */}
        {activeTab === 'troubleshooting' && (
          <TroubleshootingTab
            projects={projects}
            selectedProjectId={selectedProjectId}
            todayStr={todayStr}
            onSelectProject={setSelectedProjectId}
            onToast={setToastMsg}
          />
        )}

        {/* =====================================================
         * TAB 4: 유지보수 로그
         * ===================================================== */}
        {activeTab === 'maintenance' && (
          <MaintenanceLogsTab
            projects={projects}
            selectedProjectId={selectedProjectId}
            todayStr={todayStr}
            onSelectProject={setSelectedProjectId}
            onToast={setToastMsg}
          />
        )}
      </div>

      {/* 프로젝트 읽기 전용 상세 모달 */}
      {detailProject && (
        <ProjectDetailModal
          project={detailProject}
          onClose={() => setDetailProject(null)}
        />
      )}

      {/* 프로젝트 UPSERT / 삭제 모달 */}
      {formOpen && (
        <ProjectFormModal
          initialProject={editingProject}
          todayStr={todayStr}
          onClose={() => {
            setFormOpen(false);
            setEditingProject(null);
          }}
          onSaved={(savedId, msg) => {
            setFormOpen(false);
            setEditingProject(null);
            setToastMsg(msg);
            fetchProjects(savedId);
          }}
          onDeleted={(_deletedId, msg) => {
            setFormOpen(false);
            setEditingProject(null);
            setToastMsg(msg);
            fetchProjects(null);
          }}
        />
      )}
    </main>
  );
}