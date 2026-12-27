import {
  BookOpen,
  ClipboardCheck,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  Lock,
  Search,
  Settings,
} from 'lucide-react'
import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { PhaseId, RepairResponse } from '../types/api'
import {
  downloadMarkdownReport,
  exportReportToExcel,
  exportReportToPdf,
} from '../utils/exportReport'

interface ResultsViewProps {
  result: RepairResponse
  allowedPhases?: PhaseId[]
}

type TabId = 'overview' | PhaseId

const TABS: { id: TabId; label: string; icon: typeof LayoutGrid; phase?: PhaseId }[] = [
  { id: 'overview', label: '2×2 Overview', icon: LayoutGrid },
  { id: 'diagnosis', label: '1. Diagnosis', icon: Search, phase: 'diagnosis' },
  { id: 'research', label: '2. Research & Safety', icon: BookOpen, phase: 'research' },
  { id: 'parts', label: '3. Spare Parts', icon: Settings, phase: 'parts' },
  { id: 'service', label: '4. Service Plan', icon: ClipboardCheck, phase: 'service' },
]

function MarkdownPanel({ title, content, locked }: { title?: string; content: string; locked?: boolean }) {
  return (
    <div className="ff-panel-anim ff-glass-card ff-card-3d rounded-2xl p-4 sm:p-5">
      {title && (
        <h3 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-white">
          {locked && <Lock className="h-3.5 w-3.5 text-amber-400" />}
          {title}
        </h3>
      )}
      {locked ? (
        <p className="text-xs text-[#9CA3AF]">
          Your current role does not have permission to view or run this phase.
        </p>
      ) : (
        <div className="ff-prose text-sm">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      )}
    </div>
  )
}

export function ResultsView({ result, allowedPhases }: ResultsViewProps) {
  const [activeTab, setActiveTab] = useState<TabId>('overview')
  const [exportNotice, setExportNotice] = useState<string | null>(null)
  const allowedSet = new Set<PhaseId>(allowedPhases ?? ['diagnosis', 'research', 'parts', 'service'])

  const notifyExport = (filename: string) => {
    setExportNotice(`Exported ${filename}`)
    setTimeout(() => setExportNotice(null), 2600)
  }

  return (
    <div className="space-y-3">
      {/* Meta & Export Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#9CA3AF]">
          <span className="inline-flex items-center gap-1.5 text-white">
            <Clock className="h-3.5 w-3.5 text-amber-400" />
            {result.duration_seconds}s
          </span>
          <span>•</span>
          <span>{result.model}</span>
          {exportNotice && (
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-300">
              {exportNotice}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => notifyExport(downloadMarkdownReport(result))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#16161A] px-3 py-1.5 text-xs font-medium text-white transition hover:border-amber-500/45 hover:bg-[#1C1C22]"
          >
            <Download className="h-3.5 w-3.5 text-amber-400" />
            Download .MD
          </button>
          <button
            type="button"
            onClick={() => void exportReportToPdf(result).then(notifyExport)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#16161A] px-3 py-1.5 text-xs font-medium text-white transition hover:border-amber-500/45 hover:bg-[#1C1C22]"
          >
            <FileText className="h-3.5 w-3.5 text-amber-400" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => void exportReportToExcel(result).then(notifyExport)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#16161A] px-3 py-1.5 text-xs font-medium text-white transition hover:border-amber-500/45 hover:bg-[#1C1C22]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Phase Tabs with Access Control */}
      <div className="flex flex-wrap gap-1 rounded-2xl border border-white/[0.08] bg-[#111114] p-1.5">
        {TABS.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          const locked = tab.phase ? !allowedSet.has(tab.phase) : false
          return (
            <button
              key={tab.id}
              type="button"
              disabled={locked}
              title={locked ? 'Phase restricted by your role permissions' : tab.label}
              onClick={() => !locked && setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                locked
                  ? 'cursor-not-allowed border border-transparent text-[#6B7280] opacity-55'
                  : active
                    ? 'border border-amber-500/40 bg-amber-500/15 text-amber-300 shadow-[0_0_14px_rgba(245,158,11,0.16)]'
                    : 'border border-transparent text-[#9CA3AF] hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              {locked ? <Lock className="h-3 w-3" /> : <Icon className="h-3.5 w-3.5" />}
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <MarkdownPanel title="1. Diagnosis Agent" content={result.diagnosis} locked={!allowedSet.has('diagnosis')} />
          <MarkdownPanel title="2. Research & Safety Agent" content={result.research} locked={!allowedSet.has('research')} />
          <MarkdownPanel title="3. Parts Agent" content={result.parts} locked={!allowedSet.has('parts')} />
          <MarkdownPanel title="4. Service Agent" content={result.service} locked={!allowedSet.has('service')} />
        </div>
      )}

      {activeTab === 'diagnosis' && <MarkdownPanel content={result.diagnosis} locked={!allowedSet.has('diagnosis')} />}
      {activeTab === 'research' && <MarkdownPanel content={result.research} locked={!allowedSet.has('research')} />}
      {activeTab === 'parts' && <MarkdownPanel content={result.parts} locked={!allowedSet.has('parts')} />}
      {activeTab === 'service' && <MarkdownPanel content={result.service} locked={!allowedSet.has('service')} />}
    </div>
  )
}
