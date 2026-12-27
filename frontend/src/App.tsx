import {
  Camera,
  Check,
  Cpu,
  Disc,
  Droplet,
  Globe,
  Loader2,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Tractor,
  AirVent,
  Cable,
} from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import {
  ApiError,
  fetchPresets,
  fetchStages,
  fetchStatus,
  searchLocalShops,
  sendChat,
  streamRepairPipeline,
} from './api/client'
import { conversation, firstQuestion, updatedSymptoms } from './chat'
import './workspace.css'
import { AmbientVideoBackground } from './components/AmbientVideoBackground'
import { ChatComposer } from './components/ChatComposer'
import { FeedbackAndNotifications } from './components/FeedbackAndNotifications'
import { HelpChatbot } from './components/HelpChatbot'
import { LocalShopsPanel } from './components/LocalShopsPanel'
import { LoginPage, type AuthUser } from './components/LoginPage'
import { MachineIdentificationPanel } from './components/MachineIdentificationPanel'
import { PipelineProgress } from './components/PipelineProgress'
import { ResultsView } from './components/ResultsView'
import { Sidebar } from './components/Sidebar'
import { SplashGreeting } from './components/SplashGreeting'
import { LANGUAGE_OPTIONS, TRANSLATIONS, type AppLanguage } from './i18n/translations'
import type {
  AgentStageInfo,
  ChatSession,
  ChatTurn,
  MachineProfile,
  PhaseId,
  ProgressEventData,
  ScenarioPreset,
  StatusResponse,
} from './types/api'

const STORAGE_KEY = 'fieldfix_recent_chats_v1'
const AUTH_STORAGE_KEY = 'fieldfix_auth_user_v1'
const AUTH_TOKEN_KEY = 'fieldfix_auth_token_v1'
const MAX_STORED_SESSIONS = 20

const PRESET_ICONS = [Droplet, Cable, Disc, AirVent, Tractor]

const FALLBACK_STAGES: AgentStageInfo[] = [
  { step: 1, id: 'diagnosis', name: 'Diagnosis', subtitle: 'Fault & photo scan', tool: 'lookup_faults' },
  { step: 2, id: 'research', name: 'Research', subtitle: 'Safety & steps', tool: 'get_repair_manual' },
  { step: 3, id: 'parts', name: 'Parts', subtitle: 'Spares & hours', tool: 'find_spare_parts' },
  { step: 4, id: 'service', name: 'Service', subtitle: 'Plan & checklist', tool: 'build_service_plan' },
]

function loadSessionsFromStorage(): ChatSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as ChatSession[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveSessionsToStorage(sessions: ChatSession[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, MAX_STORED_SESSIONS)))
  } catch {
    // Ignore storage quota errors (e.g., if large images were stored)
  }
}

function fileToBase64(file: File): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result || '')
      const commaIdx = dataUrl.indexOf(',')
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl
      resolve({ dataUrl, base64, mimeType: file.type || 'image/jpeg' })
    }
    reader.onerror = () => reject(new Error('Failed to read image file.'))
    reader.readAsDataURL(file)
  })
}

export function App() {
  const [showSplash, setShowSplash] = useState(true)
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => {
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY) ?? sessionStorage.getItem(AUTH_STORAGE_KEY)
      return raw ? (JSON.parse(raw) as AuthUser) : null
    } catch {
      return null
    }
  })

  const handleLogin = (user: AuthUser, token: string | null, remember: boolean) => {
    setAuthUser(user)
    setSelectedPhases(user.allowed_phases ?? ['diagnosis', 'research', 'parts', 'service'])
    try {
      if (remember) {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user))
        if (token) localStorage.setItem(AUTH_TOKEN_KEY, token)
        else localStorage.removeItem(AUTH_TOKEN_KEY)
        sessionStorage.removeItem(AUTH_STORAGE_KEY)
        sessionStorage.removeItem(AUTH_TOKEN_KEY)
      } else {
        sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user))
        if (token) sessionStorage.setItem(AUTH_TOKEN_KEY, token)
        else sessionStorage.removeItem(AUTH_TOKEN_KEY)
        localStorage.removeItem(AUTH_STORAGE_KEY)
        localStorage.removeItem(AUTH_TOKEN_KEY)
      }
    } catch {
      // Ignore storage errors
    }
  }

  const handleLogout = () => {
    setAuthUser(null)
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY)
      localStorage.removeItem(AUTH_TOKEN_KEY)
      sessionStorage.removeItem(AUTH_STORAGE_KEY)
      sessionStorage.removeItem(AUTH_TOKEN_KEY)
    } catch {
      // Ignore storage errors
    }
  }

  const allowedPhases: PhaseId[] = authUser?.allowed_phases ?? ['diagnosis', 'research', 'parts', 'service']
  const [selectedPhases, setSelectedPhases] = useState<PhaseId[]>(() => allowedPhases)
  const [language, setLanguage] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem('fieldfix_language_v1') as AppLanguage | null
      return saved && saved in TRANSLATIONS ? saved : 'en'
    } catch {
      return 'en'
    }
  })
  const t = TRANSLATIONS[language]

  const handleLanguageChange = (nextLang: AppLanguage) => {
    setLanguage(nextLang)
    try {
      localStorage.setItem('fieldfix_language_v1', nextLang)
    } catch {
      // Ignore storage errors
    }
  }

  const handleTogglePhase = (phase: PhaseId) => {
    setSelectedPhases((prev) => {
      if (prev.includes(phase)) {
        return prev.length > 1 ? prev.filter((p) => p !== phase) : prev
      }
      return [...prev, phase]
    })
  }

  const [sessions, setSessions] = useState<ChatSession[]>(() => loadSessionsFromStorage())
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)

  const [presets, setPresets] = useState<ScenarioPreset[]>([])
  const [stages, setStages] = useState<AgentStageInfo[]>(FALLBACK_STAGES)
  const [status, setStatus] = useState<StatusResponse | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)

  const [machineType, setMachineType] = useState('')
  const [symptoms, setSymptoms] = useState('')
  const [city, setCity] = useState('')
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null)
  const [isLocating, setIsLocating] = useState(false)

  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null)
  const [imageBase64, setImageBase64] = useState<string | null>(null)
  const [imageMimeType, setImageMimeType] = useState<string | null>(null)

  const [isRunning, setIsRunning] = useState(false)
  const [composerError, setComposerError] = useState<string | null>(null)
  const [progress, setProgress] = useState<ProgressEventData | null>(null)
  const [progressLogs, setProgressLogs] = useState<ProgressEventData[]>([])
  const [collapsed, setCollapsed] = useState(false)
  const [reportMode, setReportMode] = useState(false)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [showIdentification, setShowIdentification] = useState(false)
  const [activeMachineProfile, setActiveMachineProfile] = useState<MachineProfile | null>(null)

  const [shopSearchLoadingTurnId, setShopSearchLoadingTurnId] = useState<string | null>(null)
  const [shopSearchErrorByTurn, setShopSearchErrorByTurn] = useState<Record<string, string | null>>({})

  const abortRef = useRef<AbortController | null>(null)
  const threadEndRef = useRef<HTMLDivElement | null>(null)

  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? null

  const turns = activeSession?.turns ?? []
  const lastTurn = turns[turns.length - 1]
  const reportTurn = [...turns].reverse().find(t => t.result)
  const report = reportTurn?.result
  const sameMachine = reportTurn && machineType.trim() === reportTurn.machineType
  const canChat = Boolean(report && sameMachine && !imageBase64)
  const chatting = canChat && !reportMode

  useEffect(() => {
    saveSessionsToStorage(sessions)
  }, [sessions])

  useEffect(() => {
    let active = true
    async function loadInitialData() {
      try {
        const [statusRes, presetsRes, stagesRes] = await Promise.all([
          fetchStatus(),
          fetchPresets(),
          fetchStages(),
        ])
        if (!active) return
        setStatus(statusRes)
        setStatusError(null)
        setPresets(presetsRes)
        if (stagesRes.length > 0) setStages(stagesRes)
      } catch (err) {
        if (!active) return
        setStatusError(err instanceof Error ? err.message : 'Unable to reach backend API.')
      }
    }
    loadInitialData()
    return () => {
      active = false
      abortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    const thread = threadEndRef.current?.closest('main')
    if (activeSessionId && thread) thread.scrollTo({ top: thread.scrollHeight, behavior: 'smooth' })
  }, [activeSessionId, turns.length, progress?.progress, lastTurn?.reply, lastTurn?.result, lastTurn?.error])

  const handleImageSelected = async (file: File) => {
    if (file.size > 8 * 1024 * 1024) {
      setComposerError('Photo is larger than 8 MB. Please choose a smaller image.')
      return
    }
    try {
      const encoded = await fileToBase64(file)
      setImageDataUrl(encoded.dataUrl)
      setImageBase64(encoded.base64)
      setImageMimeType(encoded.mimeType)
      setComposerError(null)
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not read image.')
    }
  }

  const clearImage = () => {
    setImageDataUrl(null)
    setImageBase64(null)
    setImageMimeType(null)
  }

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setComposerError('Geolocation is not supported by your browser. Please type your city.')
      return
    }
    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude })
        setCity(`${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}`)
        setIsLocating(false)
      },
      () => {
        setComposerError('Unable to access GPS location. Please type your city name instead.')
        setIsLocating(false)
      },
      { timeout: 8000 },
    )
  }

  const handleNewChat = () => {
    setReportMode(false)
    setActiveSessionId(null)
    setMachineType('')
    setSymptoms('')
    clearImage()
    setComposerError(null)
    setProgress(null)
    setProgressLogs([])
    setActiveMachineProfile(null)
    setShowIdentification(false)
  }

  const handleSelectPreset = (preset: ScenarioPreset) => {
    setReportMode(false)
    setActiveSessionId(null)
    setMachineType(preset.machine_type)
    setSymptoms(preset.symptoms)
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>("footer textarea")?.focus())
    setComposerError(null)
    setActiveMachineProfile(null)
    setShowIdentification(false)
  }

  const handleContinueFromIdentification = (profile: MachineProfile) => {
    setActiveMachineProfile(profile)
    const label = [profile.manufacturer, profile.model, profile.category].filter(Boolean).join(' ')
    if (label) {
      setMachineType(label)
    }
    setShowIdentification(false)
    setComposerError(null)
  }

  const handleDeleteSession = (sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId))
    if (activeSessionId === sessionId) {
      handleNewChat()
    }
  }

  const updateTurnInSession = (sessionId: string, turnId: string, updater: (t: ChatTurn) => ChatTurn) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId
          ? { ...s, updatedAt: Date.now(), turns: s.turns.map((t) => (t.id === turnId ? updater(t) : t)) }
          : s,
      ),
    )
  }

  const runShopSearchForTurn = async (
    sessionId: string,
    turnId: string,
    problemSummary: string,
    targetCity?: string,
    targetCoords?: { lat: number; lon: number } | null,
  ) => {
    setShopSearchLoadingTurnId(turnId)
    setShopSearchErrorByTurn((prev) => ({ ...prev, [turnId]: null }))
    try {
      const shopsRes = await searchLocalShops({
        problem_summary: problemSummary,
        city: targetCoords ? undefined : targetCity,
        latitude: targetCoords?.lat,
        longitude: targetCoords?.lon,
      })
      updateTurnInSession(sessionId, turnId, (t) => ({ ...t, shopsResult: shopsRes }))
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to load nearby repair shops.'
      setShopSearchErrorByTurn((prev) => ({ ...prev, [turnId]: msg }))
    } finally {
      setShopSearchLoadingTurnId(null)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    await submitMessage(symptoms)
  }

  const submitMessage = async (text: string) => {
    if (isRunning) return
    const cleanSymptoms = text.trim()
    const cleanMachine = machineType.trim() || (imageBase64 ? 'Machine from Photo' : 'General Machinery')
    const hasImage = Boolean(imageBase64)

    if (chatting && !cleanSymptoms) {
      setComposerError('Choose a reply or type a message.')
      return
    }
    const context = reportTurn ? turns.slice(turns.indexOf(reportTurn)) : []
    const updateReport = reportMode && canChat
    if (!chatting && !updateReport && !hasImage && cleanSymptoms.length < 3) {
      setComposerError('Please describe the symptoms (at least 3 characters) or attach a machine photo.')
      return
    }

    const sessionId = activeSessionId ?? `chat-${Date.now()}`
    const turnId = `turn-${Date.now()}`
    const newTurn: ChatTurn = {
      id: turnId,
      createdAt: Date.now(),
      machineType: cleanMachine,
      symptoms: cleanSymptoms || (updateReport ? 'Update the report using our conversation.' : 'Analyze the uploaded machine photo for visible faults and repair plan.'),
      imageDataUrl: imageDataUrl ?? undefined,
      city: city.trim() || undefined,
    }

    const titlePreview =
      cleanMachine !== 'General Machinery'
        ? cleanMachine
        : cleanSymptoms.slice(0, 36) || 'Photo Diagnosis'

    if (!activeSessionId) {
      const newSession: ChatSession = {
        id: sessionId,
        title: titlePreview,
        updatedAt: Date.now(),
        turns: [newTurn],
      }
      setSessions((prev) => [newSession, ...prev])
      setActiveSessionId(sessionId)
    } else {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId ? { ...s, updatedAt: Date.now(), turns: [...s.turns, newTurn] } : s,
        ),
      )
    }

    const payload = {
      machine_type: cleanMachine,
      symptoms: updateReport && report
        ? updatedSymptoms(report, context, cleanSymptoms)
        : cleanSymptoms,
      image_base64: imageBase64 ?? undefined,
      image_mime_type: imageMimeType ?? undefined,
      machine_profile: activeMachineProfile ?? undefined,
    }
    const cityAtSubmit = city.trim()
    const coordsAtSubmit = coords

    setMachineType(cleanMachine)
    setSymptoms('')
    clearImage()
    setComposerError(null)
    setIsRunning(true)
    setProgressLogs([])
    setProgress(chatting ? null : {
      step: 1,
      stage_id: 'diagnosis',
      progress: 5,
      message: 'Starting 4-agent orchestration pipeline...',
    })

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    try {
      if (chatting && report) {
        const reply = await sendChat({
          machine: cleanMachine,
          report: [report.machine_type, report.symptoms, report.diagnosis, report.research, report.parts, report.service]
            .map(section => section.slice(0, 2000)).join('\n'),
          history: conversation(context),
          message: cleanSymptoms,
        }, controller.signal)
        updateTurnInSession(sessionId, turnId, t => ({ ...t, reply }))
        return
      }
      let finalResult: ChatTurn['result'] | undefined
      await streamRepairPipeline(
        { ...payload, selected_phases: selectedPhases, language },
        {
          onProgress: (event) => {
            setProgress(event)
            setProgressLogs((prev) => [...prev, event])
          },
          onResult: (data) => {
            finalResult = data
            setReportMode(false)
            updateTurnInSession(sessionId, turnId, (t) => ({ ...t, result: data }))
          },
        },
        controller.signal,
      )

      if (finalResult && (cityAtSubmit || coordsAtSubmit)) {
        await runShopSearchForTurn(
          sessionId,
          turnId,
          `${finalResult.machine_type} ${finalResult.diagnosis.slice(0, 220)}`,
          cityAtSubmit || undefined,
          coordsAtSubmit,
        )
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      if (chatting) setSymptoms(cleanSymptoms)
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unexpected error while running the 4-agent pipeline.'
      updateTurnInSession(sessionId, turnId, (t) => ({ ...t, error: message }))
    } finally {
      setIsRunning(false)
      setProgress(null)
    }
  }

  const home = !activeSession && !showIdentification
  const composer = (
        <footer className="relative z-10 border-t border-white/[0.06] bg-[#0A0A0C]/85 px-4 py-3 backdrop-blur-md sm:px-6">
          {activeMachineProfile && (
            <div className="mx-auto mb-2.5 flex max-w-4xl flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-[#16161A] px-3 py-1.5 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-white">
                <Cpu className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-medium">
                  {[activeMachineProfile.manufacturer, activeMachineProfile.model, activeMachineProfile.category]
                    .filter(Boolean)
                    .join(' ') || 'Identified Machine'}
                </span>
                {activeMachineProfile.horsepower && (
                  <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[11px] text-[#D1D5DB]">
                    {activeMachineProfile.horsepower}
                  </span>
                )}
                {activeMachineProfile.power_source && (
                  <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[11px] text-[#D1D5DB]">
                    {activeMachineProfile.power_source}
                  </span>
                )}
                <span className="text-[11px] text-[#9CA3AF]">
                  ({activeMachineProfile.identification_status.replace(/_/g, ' ')})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setActiveSessionId(null); setShowIdentification(true) }}
                  className="text-[11px] text-amber-400 hover:underline"
                >
                  Edit Identity
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMachineProfile(null)}
                  className="text-[11px] text-[#9CA3AF] hover:text-white"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
          {canChat && (
            <div className="mx-auto mb-2 flex max-w-4xl items-center gap-2 text-xs">
              {['Chat', 'Update report'].map((label, index) => (
                <button key={label} type="button" disabled={isRunning} aria-pressed={reportMode === Boolean(index)}
                  onClick={() => setReportMode(Boolean(index))}
                  className="rounded-lg px-3 py-1.5 text-gray-400 hover:text-white aria-pressed:bg-amber-400/10 aria-pressed:text-amber-300">
                  {label}
                </button>
              ))}
            </div>
          )}
          <ChatComposer
            chatting={chatting}
            machineType={machineType}
            symptoms={symptoms}
            city={city}
            imagePreviewUrl={imageDataUrl}
            isRunning={isRunning}
            isLocating={isLocating}
            error={composerError}
            allowedPhases={allowedPhases}
            selectedPhases={selectedPhases}
            language={language}
            onTogglePhase={handleTogglePhase}
            onMachineChange={setMachineType}
            onSymptomsChange={setSymptoms}
            onCityChange={(val) => {
              setCity(val)
              setCoords(null)
            }}
            onImageSelected={handleImageSelected}
            onClearImage={clearImage}
            onUseGps={handleUseGps}
            onSubmit={handleSubmit}
          />
        </footer>
  )
  const activeStepNumber = isRunning && progress ? progress.step : 1

  if (showSplash) {
    return <SplashGreeting userName={authUser?.name} onDone={() => setShowSplash(false)} />
  }

  if (!authUser) {
    return <LoginPage onLogin={handleLogin} />
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#0A0A0C] text-white">
      <Sidebar
        collapsed={collapsed}
        user={authUser}
        onLogout={handleLogout}
        language={language}
        sessions={sessions}
        activeSessionId={activeSessionId}
        home={home}
        identifying={showIdentification && !activeSession}
        onIdentify={() => { handleNewChat(); setShowIdentification(true) }}
        status={status}
        statusError={statusError}
        isRunning={isRunning}
        isOpenMobile={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onNewChat={handleNewChat}
        onSelectSession={(id) => {
          const selected = sessions.find(s => s.id === id)
          const previous = selected?.turns[selected.turns.length - 1]
          setMachineType(previous?.machineType ?? '')
          setActiveMachineProfile(selected?.turns.slice().reverse().find(t => t.result)?.result?.machine_profile ?? null)
          setReportMode(false)
          setSymptoms('')
          clearImage()
          setShowIdentification(false)
          setActiveSessionId(id)
          setComposerError(null)
        }}
        onDeleteSession={handleDeleteSession}
        onSelectPreset={handleSelectPreset}
      />

      <div className={`workspace relative flex min-w-0 flex-1 flex-col overflow-hidden ${home ? 'welcome' : ''}`}>
        <AmbientVideoBackground opacityClass={home ? 'opacity-35' : 'opacity-15'} />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_68%_38%,transparent_12%,rgba(12,10,10,0.72)_62%,#0c0a0a_100%)]"
        />
        <div className="flare flare-top" />
        <div className="flare flare-bottom" />
        {/* Top Header Bar: Minimal breadcrumb + 4-step progress stepper */}
        <header className="relative z-20 flex items-center justify-between gap-2 border-b border-white/[0.07] bg-[#0A0A0C]/80 px-3 py-2.5 backdrop-blur-md sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="rounded-xl border border-white/[0.08] bg-[#16161A] p-1.5 text-[#9CA3AF] transition hover:border-amber-500/40 hover:text-white lg:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-controls="chat-sidebar"
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'}
              title={collapsed ? 'Show sidebar' : 'Hide sidebar'}
              onClick={() => setCollapsed(value => !value)}
              className="hidden shrink-0 rounded-lg border border-white/10 bg-[#16161A] p-2 text-gray-300 hover:border-amber-400/40 hover:text-amber-300 lg:block"
            >
              {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            </button>
            <h1 className="hidden truncate text-sm font-semibold tracking-tight text-white sm:block">
              {activeSession ? activeSession.title : t.newConsultation}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <div className="steps hidden items-center gap-1.5 xl:flex">
              {stages.map((s) => {
                const cleanLabel = s.name.replace(/^\d+\.\s*/, '').replace(/ Agent$/, '')
                const isSelected = selectedPhases.includes(s.id as PhaseId)
                const isWorking = isRunning && progress?.stage_id !== 'complete' && s.step === activeStepNumber
                const latestExecuted = activeSession?.turns.slice().reverse().find((turn) => turn.result)?.result?.executed_phases
                const isDone =
                  (isRunning && isSelected && (progress?.stage_id === 'complete' || s.step < activeStepNumber)) ||
                  (!isRunning && Boolean(latestExecuted?.includes(s.id as PhaseId)))
                return (
                  <div
                    key={s.id}
                    data-active={isWorking}
                    title={
                      isWorking
                        ? `${cleanLabel} Agent is currently working...`
                        : isDone
                          ? `${cleanLabel} Agent completed`
                          : isSelected
                            ? `${cleanLabel} Agent ready`
                            : `${cleanLabel} Agent skipped`
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
                      isWorking
                        ? 'border border-amber-400/65 bg-gradient-to-r from-amber-500/30 via-amber-500/20 to-orange-500/15 text-amber-100 shadow-[0_0_20px_rgba(245,158,11,0.35)]'
                        : isDone
                          ? 'border border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                          : isSelected
                            ? 'border border-transparent text-[#9CA3AF]'
                            : 'border border-transparent text-[#6B7280] opacity-45'
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                        isWorking
                          ? 'bg-gradient-to-br from-amber-300 to-orange-500 text-[#0A0A0C]'
                          : isDone
                            ? 'bg-emerald-500/25 text-emerald-300'
                            : 'bg-white/[0.08] text-[#9CA3AF]'
                      }`}
                    >
                      {isWorking ? (
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      ) : isDone ? (
                        <Check className="h-2.5 w-2.5" />
                      ) : (
                        s.step
                      )}
                    </span>
                    <span>{cleanLabel}</span>
                    {isWorking && (
                      <span className="ml-0.5 h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />
                    )}
                  </div>
                )
              })}
            </div>

            {/* Multi-language Selector */}
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#16161A] px-2.5 py-1.5 text-xs">
              <Globe className="h-3.5 w-3.5 text-[#ff872e]" />
              <select
                aria-label={t.languageLabel}
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value as AppLanguage)}
                className="bg-transparent text-xs font-medium text-white focus:outline-none"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code} className="bg-[#16161A] text-white">
                    {opt.nativeLabel}
                  </option>
                ))}
              </select>
            </div>

            <FeedbackAndNotifications userName={authUser.name} userEmail={authUser.email} language={language} />
          </div>
        </header>

        {/* Scrollable Chat Thread */}
        <main className="relative z-10 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          <div className={home ? "landing" : "mx-auto max-w-4xl space-y-6"}>
            {!activeSession || activeSession.turns.length === 0 ? (
              showIdentification ? (
                <MachineIdentificationPanel
                  onContinueToDiagnosis={(profile) => handleContinueFromIdentification(profile)}
                  onSkipToQuickDiagnosis={() => setShowIdentification(false)}
                />
              ) : (
                <>
                  <section className="hero">
                    <div className="hero-copy">
                      <h2>{t.heroLead}<br /><span>{t.heroHighlight}</span></h2>
                      <p>{t.heroDesc}</p>
                    </div>
                  </section>
                  <div className="scenarios">
                    {presets.map((preset, idx) => {
                      const Icon = PRESET_ICONS[idx % PRESET_ICONS.length]
                      const label = preset.label.split(' ')
                      const split = [2, 1, 1, 2, 1][idx] ?? 1
                      return (
                        <button key={preset.id} type="button" onClick={() => handleSelectPreset(preset)}
                          aria-pressed={machineType === preset.machine_type && symptoms === preset.symptoms}>
                          <Icon strokeWidth={2.2} />
                          <span>{label.slice(0, split).join(' ')}<br />{label.slice(split).join(' ')}</span>
                        </button>
                      )
                    })}
                  </div>
                  {composer}
                </>
              )
            ) : (
              activeSession.turns.map((turn, idx) => {
                const reply = turn.reply ?? (turn.result && firstQuestion(turn.result))
                const isLastTurn = idx === activeSession.turns.length - 1
                return (
                  <div key={turn.id} className="space-y-4">
                    {/* User Bubble */}
                    <div className="flex justify-end">
                      <div className="max-w-xl rounded-2xl border border-white/[0.09] bg-[#1C1C22] px-4 py-3 text-sm text-white shadow-lg">
                        <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#9CA3AF]">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-white/[0.06] bg-[#111114] px-2 py-0.5 font-medium text-white">
                            <Cpu className="h-3 w-3 text-amber-400" />
                            {turn.machineType}
                          </span>
                          {turn.city && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-white/[0.06] bg-[#111114] px-2 py-0.5 text-amber-300">
                              <MapPin className="h-3 w-3" />
                              {turn.city}
                            </span>
                          )}
                          {turn.imageDataUrl && (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-white/[0.06] bg-[#111114] px-2 py-0.5 text-[#D1D5DB]">
                              <Camera className="h-3 w-3 text-amber-400" />
                              Photo
                            </span>
                          )}
                        </div>
                        {turn.imageDataUrl && (
                          <img
                            src={turn.imageDataUrl}
                            alt="Uploaded machine"
                            className="mb-2.5 max-h-56 rounded-xl border border-white/10 object-contain"
                          />
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed">{turn.symptoms}</p>
                      </div>
                    </div>

                    {/* Assistant Response */}
                    <div className="space-y-3">
                      {isLastTurn && isRunning && !turn.result && !reply && !progress && (
                        <p role="status" className="animate-pulse text-sm text-amber-300">FieldFix is thinking…</p>
                      )}
                      {isLastTurn && isRunning && !turn.result && progress && (
                        <PipelineProgress progress={progress} logs={progressLogs} />
                      )}

                      {turn.error && (
                        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 p-4 text-xs text-rose-200">
                          {turn.error}
                        </div>
                      )}

                      {turn.result && (
                        <>
                          <ResultsView result={turn.result} allowedPhases={allowedPhases} />
                          <LocalShopsPanel
                            shopsResult={turn.shopsResult}
                            defaultCity={turn.city || city}
                            isSearching={shopSearchLoadingTurnId === turn.id}
                            searchError={shopSearchErrorByTurn[turn.id] ?? null}
                            onSearchByCity={(targetCity) =>
                              runShopSearchForTurn(
                                activeSession.id,
                                turn.id,
                                `${turn.result!.machine_type} ${turn.result!.diagnosis.slice(0, 220)}`,
                                targetCity,
                                null,
                              )
                            }
                            onSearchByGps={() => {
                              if (!navigator.geolocation) {
                                setShopSearchErrorByTurn((prev) => ({
                                  ...prev,
                                  [turn.id]: 'Geolocation is not supported by your browser.',
                                }))
                                return
                              }
                              setShopSearchLoadingTurnId(turn.id)
                              navigator.geolocation.getCurrentPosition(
                                (pos) => {
                                  runShopSearchForTurn(
                                    activeSession.id,
                                    turn.id,
                                    `${turn.result!.machine_type} ${turn.result!.diagnosis.slice(0, 220)}`,
                                    undefined,
                                    { lat: pos.coords.latitude, lon: pos.coords.longitude },
                                  )
                                },
                                () => {
                                  setShopSearchLoadingTurnId(null)
                                  setShopSearchErrorByTurn((prev) => ({
                                    ...prev,
                                    [turn.id]: 'Unable to access GPS. Please enter your city name.',
                                  }))
                                },
                                { timeout: 8000 },
                              )
                            }}
                          />
                        </>
                      )}
                      {reply && (
                        <section aria-live="polite" className="max-w-2xl rounded-2xl rounded-bl-sm border border-white/10 bg-[#16161A] p-4 text-sm leading-relaxed">
                          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-amber-300">
                            <Sparkles size={14} /> FieldFix AI
                          </div>
                          <p className="whitespace-pre-wrap text-gray-300">{reply.answer}</p>
                          <p className="mt-2 font-medium">{reply.question}</p>
                          {isLastTurn && chatting && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {reply.choices.map((choice, i) => (
                                <button type="button" key={i} disabled={isRunning}
                                  onClick={() => symptoms.trim() ? setSymptoms(symptoms.trim() + ' ' + choice) : submitMessage(choice)}
                                  className="rounded-xl border border-amber-400/30 bg-amber-400/5 px-3 py-2 text-left text-xs text-amber-200 transition hover:border-amber-300 hover:bg-amber-400/15 disabled:opacity-50">
                                  {choice}
                                </button>
                              ))}
                            </div>
                          )}
                        </section>
                      )}
                    </div>
                  </div>
                )
              })
            )}
            <div ref={threadEndRef} />
          </div>
        </main>

        {!home && composer}
      </div>
      <HelpChatbot currentView={home ? 'home' : showIdentification ? 'guided-diagnostics' : 'results'} language={language} />
    </div>
  )
}

export default App

