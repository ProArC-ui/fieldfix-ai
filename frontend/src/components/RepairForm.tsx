import { AlertCircle, Loader2, Rocket } from 'lucide-react'
import type { FormEvent } from 'react'

interface RepairFormProps {
  machineType: string
  symptoms: string
  isRunning: boolean
  error: string | null
  onMachineChange: (value: string) => void
  onSymptomsChange: (value: string) => void
  onSubmit: (e: FormEvent) => void
}

export function RepairForm({
  machineType,
  symptoms,
  isRunning,
  error,
  onMachineChange,
  onSymptomsChange,
  onSubmit,
}: RepairFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-800/90 bg-slate-900/55 p-4 sm:p-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <label htmlFor="machine-type" className="mb-1.5 block text-xs font-semibold text-slate-300">
            Machine / Equipment Type (any machine supported)
          </label>
          <input
            id="machine-type"
            type="text"
            value={machineType}
            disabled={isRunning}
            onChange={(e) => onMachineChange(e.target.value)}
            placeholder="e.g., Water Pump, Air Compressor, Farm Tractor, CNC Lathe..."
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 transition focus:border-teal-400 focus:ring-2 focus:ring-teal-500/25 focus:outline-none disabled:opacity-60"
          />
        </div>

        <div className="lg:col-span-2">
          <label htmlFor="symptoms" className="mb-1.5 block text-xs font-semibold text-slate-300">
            Observed Symptoms &amp; Context
          </label>
          <textarea
            id="symptoms"
            rows={3}
            value={symptoms}
            disabled={isRunning}
            onChange={(e) => onSymptomsChange(e.target.value)}
            placeholder="Describe noises, vibrations, heat, leaks, stalling, or operating conditions..."
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 transition focus:border-teal-400 focus:ring-2 focus:ring-teal-500/25 focus:outline-none disabled:opacity-60"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="submit"
          disabled={isRunning}
          className="ff-run-btn inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white shadow-lg transition hover:-translate-y-0.5 hover:shadow-blue-600/30 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
        >
          {isRunning ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Running 4-Agent Pipeline...
            </>
          ) : (
            <>
              <Rocket className="h-4 w-4" />
              Run 4-Agent Repair Pipeline
            </>
          )}
        </button>

        <span className="text-xs text-slate-400">
          Matches verified local catalog or falls back to Gemini engineering diagnosis.
        </span>
      </div>
    </form>
  )
}
