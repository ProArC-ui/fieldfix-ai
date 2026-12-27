import { BookOpen, ClipboardCheck, Search, Settings, Wrench } from 'lucide-react'
import type { AgentStageInfo } from '../types/api'

interface HeroBannerProps {
  stages: AgentStageInfo[]
  activeStageId: string | null
  completedSteps: number
}

const STAGE_ICONS: Record<string, typeof Search> = {
  diagnosis: Search,
  research: BookOpen,
  parts: Settings,
  service: ClipboardCheck,
}

export function HeroBanner({ stages, activeStageId, completedSteps }: HeroBannerProps) {
  return (
    <div className="space-y-4">
      <section className="ff-hero rounded-2xl border border-teal-400/30 p-5 sm:p-6 shadow-xl">
        <div className="relative z-10">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-teal-300/40 bg-teal-500/15 px-3 py-1 text-[11px] font-bold tracking-wider text-teal-100">
            <span className="h-2 w-2 animate-pulse rounded-full bg-teal-300" />
            AUTONOMOUS 4-AGENT WORKFLOW
          </div>

          <h1 className="flex items-center gap-3 text-xl font-extrabold tracking-tight text-white sm:text-2xl">
            <span className="ff-orbit-icon inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-teal-300/70 bg-slate-900/40">
              <Wrench className="h-4 w-4 text-teal-300" />
            </span>
            FieldFix AI — Autonomous Repair Assistant
          </h1>

          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-200/90">
            Enter any machine or breakdown symptom. Four specialized agents collaborate sequentially to
            diagnose root causes, retrieve safety &amp; repair steps, check spare parts, and build a
            prioritized field service plan.
          </p>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-800/90 bg-slate-900/60 p-3 sm:grid-cols-2 xl:grid-cols-4">
        {stages.map((stage) => {
          const Icon = STAGE_ICONS[stage.id] ?? Wrench
          const isActive = activeStageId === stage.id
          const isDone = completedSteps >= stage.step && activeStageId !== stage.id

          return (
            <div
              key={stage.id}
              className={`rounded-xl border px-3.5 py-3 transition duration-200 ${
                isActive
                  ? 'border-teal-400 bg-teal-950/50 shadow-md shadow-teal-500/10'
                  : isDone
                    ? 'border-emerald-500/40 bg-slate-900/90'
                    : 'border-sky-500/25 bg-slate-900/85 hover:-translate-y-0.5 hover:border-teal-400/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                  <Icon
                    className={`h-4 w-4 ${
                      isActive ? 'animate-spin text-teal-300' : isDone ? 'text-emerald-400' : 'text-sky-400'
                    }`}
                  />
                  <span>{stage.name}</span>
                </div>
                {isActive && (
                  <span className="rounded-full bg-teal-500/20 px-2 py-0.5 text-[10px] font-semibold text-teal-200">
                    Running
                  </span>
                )}
                {isDone && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Done
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-400">{stage.subtitle}</p>
            </div>
          )
        })}
      </section>
    </div>
  )
}
