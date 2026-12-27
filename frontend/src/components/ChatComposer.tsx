import {
  Check,
  ImagePlus,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Mic,
  MicOff,
  Navigation,
  Send,
  Settings,
  X,
} from 'lucide-react'
import { type DragEvent, type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { useVoiceInput } from '../hooks/useVoiceInput'
import { getSpeechLocale, TRANSLATIONS, type AppLanguage } from '../i18n/translations'
import type { PhaseId } from '../types/api'

const PHASE_OPTIONS: { id: PhaseId; label: string }[] = [
  { id: 'diagnosis', label: '1. Diagnosis' },
  { id: 'research', label: '2. Research & Safety' },
  { id: 'parts', label: '3. Spare Parts' },
  { id: 'service', label: '4. Service Plan' },
]

const MACHINE_PRESET_OPTIONS = [
  'Water Pump',
  'Diesel Generator',
  'Induction Motor',
  'Air Compressor',
  'Farm Tractor',
  'Hydraulic Press',
  'CNC Machine',
  'Centrifugal Blower',
]

const CITY_QUICK_OPTIONS = ['Pune', 'Mumbai', 'Delhi', 'Bengaluru', 'Austin', 'London']

interface ChatComposerProps {
  chatting: boolean
  machineType: string
  symptoms: string
  city: string
  imagePreviewUrl: string | null
  isRunning: boolean
  isLocating: boolean
  error: string | null
  allowedPhases: PhaseId[]
  selectedPhases: PhaseId[]
  language?: AppLanguage
  onTogglePhase: (phase: PhaseId) => void
  onMachineChange: (value: string) => void
  onSymptomsChange: (value: string) => void
  onCityChange: (value: string) => void
  onImageSelected: (file: File) => void
  onClearImage: () => void
  onUseGps: () => void
  onSubmit: (e: FormEvent) => void
}

export function ChatComposer({
  chatting,
  machineType,
  symptoms,
  city,
  imagePreviewUrl,
  isRunning,
  isLocating,
  error,
  allowedPhases,
  selectedPhases,
  language = 'en',
  onTogglePhase,
  onMachineChange,
  onSymptomsChange,
  onCityChange,
  onImageSelected,
  onClearImage,
  onUseGps,
  onSubmit,
}: ChatComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const composerRef = useRef<HTMLFormElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [openMenu, setOpenMenu] = useState<'machine' | 'city' | 'phases' | null>(null)
  const [voiceLang, setVoiceLang] = useState(() => getSpeechLocale(language))
  const t = TRANSLATIONS[language]

  useEffect(() => {
    setVoiceLang(getSpeechLocale(language))
  }, [language])

  useEffect(() => {
    if (!openMenu) return
    const handleOutside = (event: MouseEvent) => {
      if (composerRef.current && !composerRef.current.contains(event.target as Node)) {
        setOpenMenu(null)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [openMenu])

  const symptomsRef = useRef(symptoms)
  symptomsRef.current = symptoms

  const voice = useVoiceInput({
    lang: voiceLang,
    onFinalTranscript: (spoken) => {
      const current = symptomsRef.current.trimEnd()
      const next = current ? `${current} ${spoken}` : spoken
      onSymptomsChange(next.slice(0, 2500))
    },
  })

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (voice.isListening) voice.stop()
      if (!isRunning) {
        onSubmit(e as unknown as FormEvent)
      }
    }
  }

  const handleDrop = (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file && file.type.startsWith('image/')) {
      onImageSelected(file)
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl">
      {(error || voice.voiceError) && (
        <div
          role="alert"
          className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2 text-xs text-rose-200"
        >
          <span>{error ?? voice.voiceError}</span>
          {voice.voiceError && !error && (
            <button
              type="button"
              onClick={voice.clearVoiceError}
              className="text-rose-300 hover:text-white"
              aria-label="Dismiss voice error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      <form
        ref={composerRef}
        onSubmit={(e) => {
          if (voice.isListening) voice.stop()
          setOpenMenu(null)
          onSubmit(e)
        }}
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative rounded-2xl bg-[#16161A]/95 p-3.5 backdrop-blur-xl transition-all duration-200 ${
          isDragging
            ? 'border-2 border-dashed border-amber-400 ring-2 ring-amber-400/30 shadow-[0_0_40px_rgba(245,158,11,0.32)]'
            : 'ff-amber-glow-border'
        }`}
      >
        {isDragging && (
          <div className="pointer-events-none mb-2 flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 py-1.5 text-xs font-medium text-amber-200">
            <ImagePlus className="h-3.5 w-3.5 text-amber-300" />
            Drop machine photo here to attach
          </div>
        )}

        {/* Image Preview Chip */}
        {imagePreviewUrl && (
          <div className="mb-3 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#111114]/90 p-2">
            <img
              src={imagePreviewUrl}
              alt="Machine upload preview"
              className="h-14 w-14 rounded-lg object-cover ring-1 ring-white/10"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-white">Machine Photo Attached</div>
              <div className="text-[11px] text-[#9CA3AF]">
                Diagnosis Agent will visually inspect this photo.
              </div>
            </div>
            <button
              type="button"
              onClick={onClearImage}
              disabled={isRunning}
              className="rounded-lg p-1.5 text-[#9CA3AF] transition hover:bg-white/[0.06] hover:text-white"
              aria-label="Remove photo"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Main Prompt Textarea */}
        {voice.isListening && (
          <div className="mb-1.5 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200">
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-rose-500" />
            <span className="truncate">
              {voice.interimText ? voice.interimText : 'Listening… speak your machine symptoms clearly.'}
            </span>
          </div>
        )}
        <textarea
          rows={2}
          value={symptoms}
          disabled={isRunning}
          onKeyDown={handleKeyDown}
          onChange={(e) => onSymptomsChange(e.target.value)}
          maxLength={2500}
          placeholder={chatting ? t.chatPlaceholder : t.symptomsPlaceholder}
          className="w-full resize-none rounded-xl bg-white/[0.02] px-2.5 py-2 text-sm text-white placeholder-[#9CA3AF] focus:outline-none disabled:opacity-60"
        />

        {/* Bottom Action Bar */}
        <div className="mt-2.5 flex flex-nowrap items-center justify-between gap-1.5 border-t border-white/[0.08] pt-2.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) onImageSelected(file)
                e.target.value = ''
              }}
            />
            <button
              type="button"
              disabled={isRunning}
              onClick={() => fileInputRef.current?.click()}
              title={t.scanPhoto}
              aria-label={t.scanPhoto}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/[0.1] bg-[#1C1C22] !p-0 text-xs font-medium text-white transition hover:border-amber-500/45 hover:bg-[#23232A] disabled:opacity-50 sm:h-auto sm:w-auto sm:rounded-xl sm:!px-3 sm:!py-1.5"
            >
              <ImagePlus className="h-4 w-4 shrink-0 text-amber-400 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">{t.scanPhoto}</span>
            </button>

            <div className="inline-flex items-center rounded-full border border-white/[0.1] bg-[#1C1C22] p-0.5 sm:rounded-xl">
              <button
                type="button"
                disabled={isRunning}
                onClick={voice.toggle}
                title={voice.isListening ? 'Stop voice dictation' : 'Dictate prompt by voice'}
                aria-label={voice.isListening ? 'Stop voice input' : 'Voice input'}
                className={`inline-flex h-8 w-8 items-center justify-center gap-1.5 rounded-full !p-0 text-xs font-medium transition disabled:opacity-50 sm:h-auto sm:w-auto sm:rounded-lg sm:!px-2.5 sm:!py-1 ${
                  voice.isListening
                    ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/50'
                    : 'text-white hover:bg-[#23232A] hover:text-amber-300'
                }`}
              >
                {voice.isListening ? (
                  <>
                    <MicOff className="h-4 w-4 animate-pulse text-rose-400 sm:h-3.5 sm:w-3.5" />
                    <span className="hidden sm:inline">{t.stop}</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4 text-amber-400 sm:h-3.5 sm:w-3.5" />
                    <span className="hidden sm:inline">{t.voice}</span>
                  </>
                )}
              </button>
              <select
                aria-label="Voice language"
                disabled={isRunning || voice.isListening}
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value)}
                className="hidden bg-transparent pr-1.5 text-[11px] font-medium text-[#9CA3AF] focus:outline-none disabled:opacity-50 sm:inline-block"
              >
                <option value="en-US" className="bg-[#16161A] text-white">EN</option>
                <option value="hi-IN" className="bg-[#16161A] text-white">HI</option>
                <option value="mr-IN" className="bg-[#16161A] text-white">MR</option>
                <option value="ta-IN" className="bg-[#16161A] text-white">TA</option>
                <option value="te-IN" className="bg-[#16161A] text-white">TE</option>
              </select>
            </div>

            <span className="hidden text-[11px] text-[#9CA3AF] md:inline">
              Enter to send • Shift+Enter for new line
            </span>
          </div>

          {/* Right Action Cluster: Icon-only Machine, City, Phases + Send Arrow */}
          <div className="relative ml-auto flex shrink-0 items-center gap-1.5">
            {/* Machine Type Icon Button */}
            <button
              type="button"
              disabled={isRunning}
              onClick={() => setOpenMenu((prev) => (prev === 'machine' ? null : 'machine'))}
              title={machineType ? `Machine: ${machineType}` : 'Select machine type'}
              aria-label="Choose machine type"
              className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border !p-0 transition disabled:opacity-50 sm:h-10 sm:w-10 ${
                openMenu === 'machine' || machineType.trim()
                  ? 'border-amber-500/45 bg-amber-500/15 text-amber-300'
                  : 'border-white/[0.1] bg-[#1C1C22] text-[#d8d4d2] hover:border-amber-500/40 hover:text-amber-300'
              }`}
            >
              <Settings className="h-4 w-4" />
              {machineType.trim() && (
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-400" />
              )}
            </button>

            {/* City / Location Icon Button */}
            <button
              type="button"
              disabled={isRunning}
              onClick={() => setOpenMenu((prev) => (prev === 'city' ? null : 'city'))}
              title={city ? `Location: ${city}` : 'Select city or GPS'}
              aria-label="Choose city or GPS"
              className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border !p-0 transition disabled:opacity-50 sm:h-10 sm:w-10 ${
                openMenu === 'city' || city.trim()
                  ? 'border-amber-500/45 bg-amber-500/15 text-amber-300'
                  : 'border-white/[0.1] bg-[#1C1C22] text-[#d8d4d2] hover:border-amber-500/40 hover:text-amber-300'
              }`}
            >
              {isLocating ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
              {city.trim() && (
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-400" />
              )}
            </button>

            {/* Phases Icon Button */}
            {!chatting && (
              <button
                type="button"
                disabled={isRunning}
                onClick={() => setOpenMenu((prev) => (prev === 'phases' ? null : 'phases'))}
                title={`Phases (${selectedPhases.length}/4)`}
                aria-label="Open phase selector"
                className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border !p-0 transition disabled:opacity-50 sm:h-10 sm:w-10 ${
                  openMenu === 'phases'
                    ? 'border-amber-500/45 bg-amber-500/15 text-amber-300'
                    : 'border-white/[0.1] bg-[#1C1C22] text-[#d8d4d2] hover:border-amber-500/40 hover:text-amber-300'
                }`}
              >
                <Layers className="h-4 w-4" />
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-[#160a02]">
                  {selectedPhases.length}
                </span>
              </button>
            )}

            {/* Send Button */}
            <button
              type="submit"
              disabled={isRunning}
              className="ff-amber-btn inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl !p-0 transition disabled:cursor-not-allowed disabled:opacity-50 sm:h-10 sm:w-10"
              aria-label={chatting ? 'Send reply' : 'Run diagnosis'}
              title={chatting ? 'Send reply' : 'Run 4-Agent Repair Pipeline'}
            >
              {isRunning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send fill="currentColor" className="h-4 w-4 stroke-[2.25]" />
              )}
            </button>

            {/* Machine Type Popover */}
            {openMenu === 'machine' && (
              <div className="ff-panel-anim absolute bottom-full right-0 z-50 mb-2.5 w-64 rounded-2xl border border-white/[0.14] bg-[#171516] p-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.9)]">
                <div className="mb-2 text-[11px] font-semibold text-[#9CA3AF]">Machine Type</div>
                <input
                  type="text"
                  maxLength={120}
                  aria-label="Machine type"
                  value={machineType}
                  onChange={(e) => onMachineChange(e.target.value)}
                  placeholder={t.machinePlaceholder}
                  className="mb-2 w-full rounded-xl border border-white/[0.1] bg-[#0c0a0a] px-3 py-1.5 text-xs text-white placeholder-[#71717A] focus:border-amber-500/60 focus:outline-none"
                />
                <div className="max-h-48 space-y-0.5 overflow-y-auto">
                  {MACHINE_PRESET_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        onMachineChange(option)
                        setOpenMenu(null)
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs transition ${
                        machineType === option
                          ? 'bg-amber-500/15 font-semibold text-amber-300'
                          : 'text-[#E5E7EB] hover:bg-white/[0.06]'
                      }`}
                    >
                      <span>{option}</span>
                      {machineType === option && <Check className="h-3.5 w-3.5 text-amber-400" />}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* City / Location Popover */}
            {openMenu === 'city' && (
              <div className="ff-panel-anim absolute bottom-full right-0 z-50 mb-2.5 w-64 rounded-2xl border border-white/[0.14] bg-[#171516] p-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.9)]">
                <div className="mb-2 text-[11px] font-semibold text-[#9CA3AF]">Location for Local Shops</div>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => onCityChange(e.target.value)}
                  placeholder={t.cityPlaceholder}
                  className="mb-2 w-full rounded-xl border border-white/[0.1] bg-[#0c0a0a] px-3 py-1.5 text-xs text-white placeholder-[#71717A] focus:border-amber-500/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null)
                    onUseGps()
                  }}
                  className="mb-2 flex w-full items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-left text-xs font-medium text-amber-300 transition hover:bg-amber-500/20"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Use Current GPS Location
                </button>
                <div className="grid grid-cols-2 gap-1">
                  {CITY_QUICK_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        onCityChange(c)
                        setOpenMenu(null)
                      }}
                      className={`rounded-xl px-2.5 py-1.5 text-left text-xs transition ${
                        city === c
                          ? 'bg-amber-500/15 font-semibold text-amber-300'
                          : 'text-[#E5E7EB] hover:bg-white/[0.06]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Phases Popover */}
            {openMenu === 'phases' && !chatting && (
              <div className="ff-panel-anim absolute bottom-full right-0 z-50 mb-2.5 w-64 rounded-2xl border border-white/[0.14] bg-[#171516] p-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.9)]">
                <div className="mb-2 text-[11px] font-semibold text-[#9CA3AF]">
                  Select Active Phases
                </div>
                <div className="space-y-1">
                  {PHASE_OPTIONS.map((phase) => {
                    const permitted = allowedPhases.includes(phase.id)
                    const active = selectedPhases.includes(phase.id)
                    return (
                      <button
                        key={phase.id}
                        type="button"
                        disabled={!permitted}
                        onClick={() => permitted && onTogglePhase(phase.id)}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                          !permitted
                            ? 'cursor-not-allowed text-[#6B7280] opacity-60'
                            : active
                              ? 'bg-amber-500/15 font-semibold text-amber-300'
                              : 'text-[#E5E7EB] hover:bg-white/[0.06]'
                        }`}
                      >
                        <span>{phase.label}</span>
                        {!permitted ? (
                          <Lock className="h-3 w-3" />
                        ) : active ? (
                          <Check className="h-3.5 w-3.5 text-amber-400" />
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </form>
    </div>
  )
}
