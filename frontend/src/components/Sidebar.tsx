import { Activity, Boxes, CircleCheck, Home, ImagePlus, LogOut, MessageSquare, Mic, MicOff, PanelLeftClose, Plus, ScanLine, Search, Trash2, X, Zap } from 'lucide-react'
import { useRef, useState } from 'react'
import { fetchCatalog } from '../api/client'
import { useVoiceInput } from '../hooks/useVoiceInput'
import { TRANSLATIONS, type AppLanguage } from '../i18n/translations'
import type { CatalogFaultSummary, ChatSession, ScenarioPreset, StatusResponse } from '../types/api'
import { BrandLogo } from './BrandLogo'

interface SidebarProps {
  collapsed: boolean
  home: boolean
  identifying: boolean
  onIdentify: () => void
  sessions: ChatSession[]
  activeSessionId: string | null
  status: StatusResponse | null
  statusError: string | null
  isRunning: boolean
  isOpenMobile: boolean
  onCloseMobile: () => void
  onNewChat: () => void
  onSelectSession: (id: string) => void
  onDeleteSession: (id: string) => void
  onSelectPreset: (preset: ScenarioPreset) => void
  user?: { name: string; email: string } | null
  onLogout?: () => void
  language?: AppLanguage
}

function relativeTime(timestamp: number) {
  const mins = Math.floor((Date.now() - timestamp) / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return mins + 'm ago'
  if (mins < 1440) return Math.floor(mins / 60) + 'h ago'
  return Math.floor(mins / 1440) + 'd ago'
}

export function Sidebar(props: SidebarProps) {
  const { status, statusError, isRunning, onCloseMobile, onNewChat, isOpenMobile, language = 'en' } = props
  const t = TRANSLATIONS[language]
  const [catalog, setCatalog] = useState<CatalogFaultSummary[]>([])
  const [catalogQuery, setCatalogQuery] = useState('')
  const [error, setError] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const catalogQueryRef = useRef(catalogQuery)
  catalogQueryRef.current = catalogQuery

  const catalogVoice = useVoiceInput({
    lang: 'en-US',
    onFinalTranscript: (spoken) => {
      const next = catalogQueryRef.current.trim() ? `${catalogQueryRef.current.trim()} ${spoken}` : spoken
      setCatalogQuery(next)
    },
  })

  const filteredCatalog = catalog.filter((f) => {
    const q = catalogQuery.trim().toLowerCase()
    if (!q) return true
    return (
      f.machine_type.toLowerCase().includes(q) ||
      f.fault_name.toLowerCase().includes(q) ||
      f.aliases.some((a) => a.toLowerCase().includes(q))
    )
  })
  async function openCatalog() {
    dialog.current?.showModal()
    setError(false)
    try { setCatalog(await fetchCatalog()) } catch { setError(true) }
  }
  const ready = status?.status === 'ready'
  const actions = [
    { label: t.home, icon: Home, action: onNewChat, active: props.home },
    { label: t.guidedDiagnostics, icon: Zap, action: props.onIdentify, active: props.identifying },
    { label: t.photoDiagnosis, icon: ImagePlus, action: () => document.querySelector<HTMLInputElement>('footer input[type=file]')?.click() },
    { label: t.faultCatalog, icon: Boxes, action: openCatalog },
  ]
  return (
    <>
      {isOpenMobile && <div className="fixed inset-0 z-30 bg-black/70 lg:hidden" onClick={onCloseMobile} />}
      <aside id="chat-sidebar" className={`rail fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col lg:static ${props.collapsed ? 'lg:hidden' : ''} ${isOpenMobile ? '' : 'max-lg:hidden'}`}>
        <div className="brand">
          <BrandLogo size={42} subtitle="4-Agent Repair Assistant" />
          <button className="ml-auto lg:hidden" onClick={onCloseMobile} aria-label="Close sidebar"><PanelLeftClose size={20} /></button>
        </div>
        <button className="new-chat" disabled={isRunning} onClick={() => { onNewChat(); onCloseMobile() }}><Plus />{t.newChat}</button>
        <nav>
          {actions.map(({ label, icon: Icon, action, active }) => (
            <button key={label} disabled={isRunning} aria-current={active ? 'page' : undefined}
              onClick={() => { action(); onCloseMobile() }}><Icon />{label}</button>
          ))}
        </nav>
        <h2>{t.recentChats}</h2>
        <div className="recents">
          {!props.sessions.length && <small>Your diagnoses will appear here.</small>}
          {[...props.sessions].sort((a,b) => b.updatedAt - a.updatedAt).map(s => (
            <div key={s.id} className="recent" data-selected={s.id === props.activeSessionId}>
              <button disabled={isRunning} onClick={() => { props.onSelectSession(s.id); onCloseMobile() }}>
                <MessageSquare /><span className="truncate">{s.title}<small>{relativeTime(s.updatedAt)}</small></span>
              </button>
              <button disabled={isRunning} aria-label={'Delete ' + s.title} onClick={() => props.onDeleteSession(s.id)}><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
        <button className="guide" disabled={isRunning} onClick={() => { props.onIdentify(); onCloseMobile() }}>
          <ScanLine /><span>{t.identifyMachine}<small>{t.identifySubtitle}</small></span>
        </button>
        <div className="connection">
          {ready ? <CircleCheck /> : <Activity />}
          <span>{ready ? 'FieldFix AI' : statusError ? 'Backend offline' : status ? 'API key missing' : 'Connecting…'}
            <small>{props.user ? props.user.email : (status?.model ?? 'Local workspace')}</small>
          </span>
          {props.onLogout && (
            <button
              type="button"
              onClick={props.onLogout}
              title="Sign out"
              aria-label="Sign out"
              className="ml-auto rounded-lg p-2 text-[#bdb6b3] transition hover:bg-white/[0.08] hover:text-[#ff872e]"
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      </aside>
      <dialog ref={dialog} className="catalog">
        <div className="mb-3 flex items-center justify-between"><h2>Fault catalog</h2><button aria-label="Close catalog" onClick={() => dialog.current?.close()}><X /></button></div>
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#0c0a0a] px-3 py-2 text-xs">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#ff872e]" />
          <input
            type="text"
            value={catalogQuery}
            onChange={(e) => setCatalogQuery(e.target.value)}
            placeholder="Search faults or machines..."
            className="w-full bg-transparent text-white placeholder-[#9CA3AF] focus:outline-none"
          />
          <button
            type="button"
            onClick={catalogVoice.toggle}
            aria-label={catalogVoice.isListening ? 'Stop catalog voice search' : 'Voice search fault catalog'}
            className={`rounded-md p-1 ${catalogVoice.isListening ? 'text-rose-400' : 'text-[#9CA3AF] hover:text-[#ff872e]'}`}
          >
            {catalogVoice.isListening ? <MicOff className="h-3.5 w-3.5 animate-pulse" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
        </div>
        {error ? 'Unable to load the catalog. Check the backend connection.' : !catalog.length ? 'Loading…' : !filteredCatalog.length ? 'No matching faults found.' : filteredCatalog.map(f => (
          <button key={f.fault_code} onClick={() => {
            props.onSelectPreset({ id: f.fault_code, label: f.fault_name, machine_type: f.machine_type, symptoms: f.fault_name })
            dialog.current?.close()
          }}>{f.machine_type}<small>{f.fault_name}</small></button>
        ))}
      </dialog>
    </>
  )
}


