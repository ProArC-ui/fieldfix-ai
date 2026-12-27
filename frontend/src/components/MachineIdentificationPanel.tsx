import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  Edit3,
  HelpCircle,
  Loader2,
  RotateCcw,
  Save,
  Sparkles,
  X,
} from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import {
  ApiError,
  fetchIdentifyCategories,
  patchIdentificationProfile,
  stepMachineIdentification,
} from '../api/client'
import type {
  AnswerSource,
  IdentificationStatus,
  IdentificationStepResponse,
  ImageKind,
  MachineCategoryInfo,
  MachineProfile,
} from '../types/api'

interface MachineIdentificationPanelProps {
  onContinueToDiagnosis: (profile: MachineProfile, sessionId: string) => void
  onSkipToQuickDiagnosis: () => void
}

const STATUS_META: Record<
  IdentificationStatus,
  { label: string; badgeClass: string }
> = {
  in_progress: {
    label: 'In Progress',
    badgeClass: 'border-white/[0.1] bg-[#1C1C22] text-[#D1D5DB]',
  },
  fully_identified: {
    label: 'Fully Identified',
    badgeClass: 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300',
  },
  partially_identified: {
    label: 'Partially Identified',
    badgeClass: 'border-amber-500/40 bg-amber-950/50 text-amber-300',
  },
  machine_identified_model_unknown: {
    label: 'Model Unknown',
    badgeClass: 'border-amber-500/40 bg-amber-950/40 text-amber-200',
  },
  identification_uncertain: {
    label: 'Uncertain — Needs Review',
    badgeClass: 'border-rose-500/40 bg-rose-950/40 text-rose-200',
  },
}

const IMAGE_KIND_OPTIONS: { value: ImageKind; label: string }[] = [
  { value: 'nameplate', label: 'Nameplate / Rating Plate' },
  { value: 'machine_photo', label: 'Full Machine Photo' },
  { value: 'serial_plate', label: 'Serial Number Plate' },
  { value: 'engine_label', label: 'Engine Label' },
  { value: 'component', label: 'Component Photo' },
]

const EDITABLE_FIELDS: { key: keyof MachineProfile; label: string; placeholder: string }[] = [
  { key: 'category', label: 'Category', placeholder: 'e.g. Water Pump' },
  { key: 'machine_type', label: 'Machine Type', placeholder: 'e.g. Centrifugal' },
  { key: 'manufacturer', label: 'Manufacturer', placeholder: 'e.g. Kirloskar' },
  { key: 'model', label: 'Model', placeholder: 'e.g. KDS-516' },
  { key: 'power_source', label: 'Power Source', placeholder: 'e.g. Three-Phase Electric' },
  { key: 'horsepower', label: 'Horsepower', placeholder: 'e.g. 5 HP' },
  { key: 'capacity', label: 'Capacity', placeholder: 'e.g. 15 kVA / 200 LPM' },
  { key: 'manufacturing_year', label: 'Year', placeholder: 'e.g. 2021' },
]

function fileToEncoded(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result || '')
      const idx = dataUrl.indexOf(',')
      resolve({
        base64: idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl,
        mimeType: file.type || 'image/jpeg',
      })
    }
    reader.onerror = () => reject(new Error('Failed to read image file.'))
    reader.readAsDataURL(file)
  })
}

export function MachineIdentificationPanel({
  onContinueToDiagnosis,
  onSkipToQuickDiagnosis,
}: MachineIdentificationPanelProps) {
  const [categories, setCategories] = useState<MachineCategoryInfo[]>([])
  const [sessionState, setSessionState] = useState<IdentificationStepResponse | null>(null)
  const [initialInput, setInitialInput] = useState('')
  const [answersByQId, setAnswersByQId] = useState<Record<string, string>>({})
  const [imageKind, setImageKind] = useState<ImageKind>('nameplate')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [isEditingProfile, setIsEditingProfile] = useState(false)
  const [editDraft, setEditDraft] = useState<Record<string, string>>({})
  const photoInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    let active = true
    fetchIdentifyCategories()
      .then((list) => {
        if (active) setCategories(list)
      })
      .catch(() => {
        // Fallback silently; user can still type any machine
      })
    return () => {
      active = false
    }
  }, [])

  const runStep = async (payload: Parameters<typeof stepMachineIdentification>[0]) => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await stepMachineIdentification({
        session_id: sessionState?.session_id ?? undefined,
        profile: sessionState?.profile ?? undefined,
        history: sessionState?.history ?? [],
        ...payload,
      })
      setSessionState(res)
      setAnswersByQId({})
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to process identification step.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleStartCategory = (categoryLabel: string) => {
    runStep({ category_hint: categoryLabel })
  }

  const handleStartDescription = (e: FormEvent) => {
    e.preventDefault()
    const text = initialInput.trim()
    if (!text) return
    runStep({ initial_description: text })
    setInitialInput('')
  }

  const handleAnswerQuestion = (
    questionId: string,
    field: string,
    questionText: string,
    answer: string,
    source: AnswerSource,
  ) => {
    runStep({
      answered_question_id: questionId,
      answered_field: field,
      answered_question_text: questionText,
      answer,
      answer_source: source,
    })
  }

  const handlePhotoUpload = async (file: File) => {
    if (file.size > 8 * 1024 * 1024) {
      setError('Photo exceeds 8 MB limit. Please upload a smaller image.')
      return
    }
    try {
      const encoded = await fileToEncoded(file)
      await runStep({
        image_base64: encoded.base64,
        image_mime_type: encoded.mimeType,
        image_kind: imageKind,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read uploaded photo.')
    }
  }

  const openEditProfile = () => {
    if (!sessionState) return
    const draft: Record<string, string> = {}
    for (const item of EDITABLE_FIELDS) {
      const val = sessionState.profile[item.key]
      draft[item.key] = typeof val === 'string' ? val : ''
    }
    setEditDraft(draft)
    setIsEditingProfile(true)
  }

  const handleSaveProfileEdits = async () => {
    if (!sessionState) return
    setIsLoading(true)
    setError(null)
    try {
      const res = await patchIdentificationProfile(
        sessionState.session_id,
        editDraft,
        sessionState.profile.unverified_fields,
      )
      setSessionState(res)
      setIsEditingProfile(false)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save profile edits.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleConfirmUnverified = async () => {
    if (!sessionState || sessionState.profile.unverified_fields.length === 0) return
    setIsLoading(true)
    setError(null)
    try {
      const res = await patchIdentificationProfile(
        sessionState.session_id,
        {},
        sessionState.profile.unverified_fields,
      )
      setSessionState(res)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to confirm extracted fields.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleReset = () => {
    setSessionState(null)
    setInitialInput('')
    setAnswersByQId({})
    setIsEditingProfile(false)
    setError(null)
  }

  const profile = sessionState?.profile
  const statusMeta = profile ? STATUS_META[profile.identification_status] : STATUS_META.in_progress

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#16161A] p-5 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-400">
              <Cpu className="h-3 w-3" />
              Dynamic Machine Identification
            </div>
            <h2 className="mt-2 text-lg font-semibold text-white sm:text-xl">
              Let&apos;s identify your machine before diagnosing
            </h2>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              Select a category, describe your equipment, or upload a nameplate/machine photo.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {sessionState && (
              <button
                type="button"
                onClick={handleReset}
                disabled={isLoading}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#111114] px-2.5 py-1.5 text-xs text-[#D1D5DB] transition hover:border-stone-500 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Start Over
              </button>
            )}
            <button
              type="button"
              onClick={onSkipToQuickDiagnosis}
              className="rounded-lg border border-white/[0.1]/80 bg-[#111114] px-2.5 py-1.5 text-xs text-[#9CA3AF] transition hover:text-white/90"
            >
              Skip to Quick Diagnosis
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        {sessionState && (
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9CA3AF]">
                Identification Progress ({sessionState.progress_percent}%)
              </span>
              <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}>
                {statusMeta.label}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#111114]">
              <div
                className="h-full rounded-full bg-amber-500 transition-all duration-300"
                style={{ width: `${sessionState.progress_percent}%` }}
              />
            </div>
            <p className="text-xs text-[#D1D5DB]">{sessionState.completion_message}</p>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-2.5 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Initial Selection State */}
      {!sessionState && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#16161A] p-5 space-y-4">
          <div>
            <div className="mb-2.5 text-xs font-medium uppercase tracking-wider text-[#9CA3AF]">
              Select Machine Category
            </div>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleStartCategory(cat.label)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1]/80 bg-[#111114] px-3 py-2 text-xs font-medium text-white/90 transition hover:border-amber-500 hover:text-white disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3 text-amber-400" />
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleStartDescription} className="space-y-2 border-t border-white/[0.08] pt-4">
            <label className="block text-xs font-medium text-[#D1D5DB]">
              Or describe your machine (brand, model, HP, or custom equipment)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={initialInput}
                disabled={isLoading}
                onChange={(e) => setInitialInput(e.target.value)}
                placeholder="e.g. Kirloskar 5 HP centrifugal water pump, or custom hydraulic press"
                className="flex-1 rounded-xl border border-white/[0.1] bg-[#111114] px-3.5 py-2 text-sm text-white placeholder-[#9CA3AF] focus:border-amber-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isLoading || !initialInput.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#c56c47] disabled:opacity-50"
              >
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Identify'}
              </button>
            </div>
          </form>

          {/* Direct Photo / Nameplate Upload */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
            <div className="flex items-center gap-2">
              <select
                value={imageKind}
                onChange={(e) => setImageKind(e.target.value as ImageKind)}
                className="rounded-lg border border-white/[0.1] bg-[#111114] px-2.5 py-1.5 text-xs text-white/90 focus:outline-none"
              >
                {IMAGE_KIND_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) handlePhotoUpload(f)
                  e.target.value = ''
                }}
              />
              <button
                type="button"
                disabled={isLoading}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#111114] px-3 py-1.5 text-xs font-medium text-white/90 transition hover:border-amber-500"
              >
                <Camera className="h-3.5 w-3.5 text-amber-400" />
                Upload Nameplate / Photo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Conversational Questions */}
      {sessionState && sessionState.questions.length > 0 && (
        <div className="space-y-3">
          {sessionState.questions.map((q) => {
            const textVal = answersByQId[q.id] ?? ''
            return (
              <div
                key={q.id}
                className="rounded-2xl border border-white/[0.08] bg-[#16161A] p-4 shadow-md"
              >
                <div className="text-sm font-medium text-white">{q.question}</div>
                {q.why_it_matters && (
                  <div className="mt-1 text-xs text-[#9CA3AF]">{q.why_it_matters}</div>
                )}

                {q.options.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {q.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        disabled={isLoading}
                        onClick={() => handleAnswerQuestion(q.id, q.field, q.question, opt, 'option')}
                        className="rounded-lg border border-white/[0.1] bg-[#111114] px-3 py-1.5 text-xs text-white/90 transition hover:border-amber-500 hover:text-white disabled:opacity-50"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  {q.allow_custom_text && (
                    <div className="flex flex-1 gap-2">
                      <input
                        type="text"
                        value={textVal}
                        disabled={isLoading}
                        onChange={(e) =>
                          setAnswersByQId((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && textVal.trim()) {
                            e.preventDefault()
                            handleAnswerQuestion(q.id, q.field, q.question, textVal.trim(), 'text')
                          }
                        }}
                        placeholder="Type your answer..."
                        className="flex-1 rounded-lg border border-white/[0.1] bg-[#111114] px-3 py-1.5 text-xs text-white placeholder-[#9CA3AF] focus:border-amber-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isLoading || !textVal.trim()}
                        onClick={() =>
                          handleAnswerQuestion(q.id, q.field, q.question, textVal.trim(), 'text')
                        }
                        className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-[#c56c47] disabled:opacity-40"
                      >
                        Send
                      </button>
                    </div>
                  )}

                  {q.allow_dont_know && (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() =>
                        handleAnswerQuestion(q.id, q.field, q.question, "I don't know", 'dont_know')
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/[0.1] bg-[#111114] px-3 py-1.5 text-xs text-[#9CA3AF] transition hover:border-stone-500 hover:text-white/90"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      I don&apos;t know
                    </button>
                  )}
                </div>
              </div>
            )
          })}

          {/* Photo upload bar during Q&A */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08]/80 bg-[#16161A]/70 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs text-[#D1D5DB]">
              <Camera className="h-4 w-4 text-amber-400" />
              <span>Have a nameplate or machine photo?</span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={imageKind}
                onChange={(e) => setImageKind(e.target.value as ImageKind)}
                className="rounded-lg border border-white/[0.1] bg-[#111114] px-2 py-1 text-xs text-white/90"
              >
                {IMAGE_KIND_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) handlePhotoUpload(f)
                  e.target.value = ''
                }}
              />
              <button
                type="button"
                disabled={isLoading}
                onClick={() => photoInputRef.current?.click()}
                className="rounded-lg border border-white/[0.1] bg-[#111114] px-3 py-1 text-xs font-medium text-white/90 hover:border-amber-500"
              >
                {isLoading ? 'Scanning...' : 'Upload Photo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Machine Identity Card Preview */}
      {sessionState && profile && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#16161A] p-5 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Machine Identity Card</h3>
              {profile.confidence !== null && profile.confidence !== undefined && (
                <p className="text-[11px] text-[#9CA3AF]">
                  Confidence: {Math.round(profile.confidence * 100)}%
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              {profile.unverified_fields.length > 0 && !isEditingProfile && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleConfirmUnverified}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1 text-xs text-emerald-200 hover:bg-emerald-900/50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Confirm Extracted
                </button>
              )}

              {!isEditingProfile ? (
                <button
                  type="button"
                  onClick={openEditProfile}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#111114] px-2.5 py-1 text-xs text-white/90 hover:border-amber-500"
                >
                  <Edit3 className="h-3.5 w-3.5 text-amber-400" />
                  Edit Profile
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSaveProfileEdits}
                    disabled={isLoading}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-[#c56c47]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingProfile(false)}
                    className="rounded-lg border border-white/[0.1] bg-[#111114] p-1 text-[#9CA3AF] hover:text-white/90"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {sessionState.extracted_summary && (
            <div className="mt-3 rounded-xl border border-white/[0.1]/70 bg-[#111114] px-3 py-2 text-xs text-[#D1D5DB]">
              <span className="font-medium text-amber-400">Photo scan: </span>
              {sessionState.extracted_summary}
            </div>
          )}

          {isEditingProfile ? (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {EDITABLE_FIELDS.map((f) => (
                <div key={f.key}>
                  <label className="mb-1 block text-[11px] font-medium text-[#9CA3AF]">
                    {f.label}
                  </label>
                  <input
                    type="text"
                    value={editDraft[f.key] ?? ''}
                    onChange={(e) =>
                      setEditDraft((prev) => ({ ...prev, [f.key]: e.target.value }))
                    }
                    placeholder={f.placeholder}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#111114] px-2.5 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {EDITABLE_FIELDS.map((f) => {
                const rawVal = profile[f.key]
                const val = typeof rawVal === 'string' && rawVal ? rawVal : null
                const vStatus = profile.field_verification[f.key]
                const isUnverified = profile.unverified_fields.includes(f.key)
                return (
                  <div
                    key={f.key}
                    className="rounded-xl border border-white/[0.08] bg-[#111114] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wide text-[#9CA3AF]">
                      <span>{f.label}</span>
                      {isUnverified ? (
                        <span className="text-amber-400" title="Unverified image extraction">
                          Unverified
                        </span>
                      ) : vStatus === 'verified' ? (
                        <span className="text-emerald-400">Verified</span>
                      ) : null}
                    </div>
                    <div className="mt-1 truncate text-xs font-medium text-white/90">
                      {val ?? (vStatus === 'unknown' ? 'Unknown' : '—')}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {profile.limitations.length > 0 && (
            <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-950/30 p-3 text-xs text-amber-200">
              <div className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                Diagnosis Limitations
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-amber-200/90">
                {profile.limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>
          )}

          {sessionState.can_continue_to_diagnosis && (
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => onContinueToDiagnosis(profile, sessionState.session_id)}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-[#c56c47] disabled:opacity-50"
              >
                Continue to Diagnosis
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
