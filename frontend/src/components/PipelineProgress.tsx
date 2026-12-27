import { CheckCircle2, Loader2 } from 'lucide-react'
import type { ProgressEventData } from '../types/api'

interface PipelineProgressProps {
  progress: ProgressEventData | null
  logs: ProgressEventData[]
}

export function PipelineProgress({ progress, logs }: PipelineProgressProps) {
  if (!progress) return null

  return (
    <div className="ff-panel-anim ff-glass-card rounded-2xl p-4 shadow-[0_0_24px_rgba(245,158,11,0.08)]">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-medium text-white">
          {progress.progress < 100 ? (
            <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          )}
          <span>{progress.message}</span>
        </div>
        <span className="text-xs font-semibold text-amber-300">{progress.progress}%</span>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="ff-progress-shimmer h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-500 to-orange-500 shadow-[0_0_12px_rgba(245,158,11,0.6)] transition-all duration-300"
          style={{ width: `${progress.progress}%` }}
        />
      </div>

      {logs.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-white/[0.08] pt-2.5 text-[11px] text-[#9CA3AF]">
          {logs.map((entry, idx) => (
            <li key={`${entry.stage_id}-${idx}`} className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(245,158,11,0.8)]" />
              <span>{entry.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
