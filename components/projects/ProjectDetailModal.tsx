'use client';

import { useEffect } from 'react';
import {
  X,
  Pin,
  Calendar,
  ExternalLink,
  Tag,
  Code2,
  FolderKanban,
} from 'lucide-react';
import {
  type ProjectItem,
  PROJECT_STATUS_BADGE_CLASS,
  formatKstDateTime,
} from '@/lib/projectTypes';

type Props = {
  project: ProjectItem;
  onClose: () => void;
};

export default function ProjectDetailModal({ project, onClose }: Props) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const linkEntries = Object.entries(project.links || {});
  const endDateDisplay = project.end_date
    ? project.end_date
    : project.target_end_date
    ? `${project.target_end_date} (목표)`
    : '미정';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* 상단 헤더 */}
        <div className="bg-[#1b4d5c] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <span className="px-2 py-0.5 rounded bg-white/15 text-[11px] font-extrabold">
                {project.project_type}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-extrabold ${
                  PROJECT_STATUS_BADGE_CLASS[project.status]
                }`}
              >
                {project.status} ({project.progress_pct}%)
              </span>
              {project.is_pinned && (
                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-amber-400/25 text-amber-200 text-[11px] font-extrabold">
                  <Pin className="w-3 h-3" /> 상단 고정
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-black truncate flex items-center gap-2">
              <FolderKanban className="w-5 h-5 text-cyan-200 shrink-0" />
              <span>{project.name}</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer shrink-0"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 본문 */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-5 bg-[#fafbfc]">
          {/* 요약 + 진행률 바 + 기간 */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            {project.summary?.trim() && (
              <p className="text-sm font-bold text-slate-800">{project.summary}</p>
            )}

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span className="text-slate-500">진행률 (수동)</span>
                <span className="text-[#1b4d5c]">{project.progress_pct}%</span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1b4d5c] rounded-full transition-all"
                  style={{ width: `${project.progress_pct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-bold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#1b4d5c]" />
                시작일: {project.start_date || '미정'}
              </span>
              <span>종료일: {endDateDisplay}</span>
              {project.end_date && project.target_end_date && (
                <span className="text-slate-400">
                  (목표 종료일: {project.target_end_date})
                </span>
              )}
            </div>
          </div>

          {/* 개요 / 목표 / 기대 효과 */}
          <div className="grid grid-cols-1 gap-3.5">
            <DetailSection title="개요 (목적 및 시작 배경)" content={project.overview} />
            <DetailSection title="프로젝트 목표" content={project.goals} />
            <DetailSection title="기대 효과" content={project.expected_effects} />
            <DetailSection title="최종 회고 요약" content={project.retrospective} highlight />
            <DetailSection title="운영 · 유지보수 가이드" content={project.maintenance_guide} />
          </div>

          {/* 기술 스택 / 관련 링크 / 태그 */}
          {(project.tech_stack.length > 0 ||
            linkEntries.length > 0 ||
            project.tags.length > 0) && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              {project.tech_stack.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-600 mb-1.5">
                    <Code2 className="w-3.5 h-3.5 text-[#1b4d5c]" /> 사용 기술 스택
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {project.tech_stack.map((tech) => (
                      <span
                        key={tech}
                        className="px-2.5 py-0.5 rounded-lg bg-[#eef5f7] border border-[#cde0e6] text-[#1b4d5c] text-xs font-extrabold"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {linkEntries.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-600 mb-1.5">
                    <ExternalLink className="w-3.5 h-3.5 text-[#1b4d5c]" /> 관련 링크
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {linkEntries.map(([label, url]) => (
                      <a
                        key={label}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-extrabold text-[#1b4d5c]"
                      >
                        <span className="uppercase text-[10px] text-slate-400">
                          {label}
                        </span>
                        <span className="truncate max-w-[220px]">{url}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {project.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-slate-500 mr-1">
                    <Tag className="w-3 h-3" /> 태그:
                  </span>
                  {project.tags.map((t) => (
                    <span
                      key={t}
                      className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 flex flex-wrap justify-between text-[11px] font-mono text-slate-400">
            <span>생성: {formatKstDateTime(project.created_at)}</span>
            <span>수정: {formatKstDateTime(project.updated_at)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function DetailSection({
  title,
  content,
  highlight = false,
}: {
  title: string;
  content: string | null;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl p-4 border ${
        highlight
          ? 'bg-amber-50/60 border-amber-200/80'
          : 'bg-white border-slate-200'
      }`}
    >
      <div className="text-xs font-extrabold text-slate-600 mb-1.5">{title}</div>
      {content?.trim() ? (
        <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
          {content}
        </p>
      ) : (
        <p className="text-xs italic text-slate-400">작성된 내용이 없습니다.</p>
      )}
    </div>
  );
}