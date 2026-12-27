export interface HealthResponse {
  status: 'ok'
  service: string
}

export interface StatusResponse {
  status: 'ready' | 'degraded'
  service: string
  version: string
  environment: string
  model: string
  gemini_configured: boolean
  catalog_faults_count: number
  presets_count: number
}

export interface ScenarioPreset {
  id: string
  label: string
  machine_type: string
  symptoms: string
}

export interface AgentStageInfo {
  step: number
  id: string
  name: string
  subtitle: string
  tool: string
}

export interface CatalogFaultSummary {
  fault_code: string
  machine_type: string
  aliases: string[]
  fault_name: string
  severity: string
  confidence_base: string
  estimated_hours: number
}

export interface TraceEvent {
  agent: string
  event: 'tool_call' | 'tool_response'
  tool: string
  payload: unknown
}

export type PhaseId = 'diagnosis' | 'research' | 'parts' | 'service'

export interface RepairRequest {
  machine_type: string
  symptoms: string
  image_base64?: string
  image_mime_type?: string
  machine_profile?: MachineProfile | null
  selected_phases?: PhaseId[]
  language?: string
}

export interface RepairResponse {
  machine_type: string
  symptoms: string
  diagnosis: string
  research: string
  parts: string
  service: string
  trace: TraceEvent[]
  markdown_report: string
  model: string
  duration_seconds: number
  had_image?: boolean
  machine_profile?: MachineProfile | null
  executed_phases?: PhaseId[]
}

export interface ProgressEventData {
  step: number
  stage_id: 'diagnosis' | 'research' | 'parts' | 'service' | 'complete'
  progress: number
  message: string
}

export interface ShopSearchRequest {
  problem_summary: string
  city?: string
  latitude?: number
  longitude?: number
  radius_km?: number
}

export interface LocalShop {
  name: string
  category: string
  address: string
  phone?: string | null
  website?: string | null
  opening_hours?: string | null
  distance_km?: number | null
  latitude: number
  longitude: number
  maps_url: string
}

export interface ShopSearchResponse {
  location_label: string
  latitude: number
  longitude: number
  specialty_query: string
  shops: LocalShop[]
  google_maps_search_url: string
  source: string
}

export interface ChatReply {
  answer: string
  question: string
  choices: string[]
}

export interface ChatTurn {
  reply?: ChatReply
  id: string
  createdAt: number
  machineType: string
  symptoms: string
  imageDataUrl?: string
  city?: string
  result?: RepairResponse
  error?: string
  shopsResult?: ShopSearchResponse
}

export interface ChatSession {
  id: string
  title: string
  updatedAt: number
  turns: ChatTurn[]
}

export type VerificationStatus = 'verified' | 'user_provided' | 'extracted_unverified' | 'unknown'
export type IdentificationStatus =
  | 'in_progress'
  | 'fully_identified'
  | 'partially_identified'
  | 'machine_identified_model_unknown'
  | 'identification_uncertain'
export type AnswerSource = 'text' | 'option' | 'photo' | 'dont_know' | 'edit'
export type ImageKind = 'machine_photo' | 'nameplate' | 'serial_plate' | 'engine_label' | 'component'

export interface MachineProfile {
  category?: string | null
  manufacturer?: string | null
  model?: string | null
  manufacturing_year?: string | null
  power_source?: string | null
  horsepower?: string | null
  capacity?: string | null
  machine_type?: string | null
  technical_specs: Record<string, string>
  user_provided_details: Record<string, string>
  extracted_image_details: Record<string, string>
  unverified_fields: string[]
  field_verification: Record<string, VerificationStatus>
  identification_status: IdentificationStatus
  confidence?: number | null
  limitations: string[]
  notes?: string | null
}

export interface IdentificationQuestion {
  id: string
  field: string
  question: string
  why_it_matters?: string | null
  options: string[]
  allow_custom_text: boolean
  allow_photo: boolean
  allow_dont_know: boolean
}

export interface IdentificationQAItem {
  question_id: string
  field: string
  question: string
  answer: string
  source: AnswerSource
}

export interface MachineCategoryInfo {
  id: string
  label: string
  required_fields: string[]
  optional_fields: string[]
  description: string
}

export interface IdentificationStepRequest {
  session_id?: string | null
  initial_description?: string
  category_hint?: string | null
  answer?: string | null
  answered_field?: string | null
  answered_question_id?: string | null
  answered_question_text?: string | null
  answer_source?: AnswerSource
  profile_updates?: Record<string, unknown> | null
  confirm_fields?: string[] | null
  image_base64?: string | null
  image_mime_type?: string | null
  image_kind?: ImageKind
  profile?: MachineProfile | null
  history?: IdentificationQAItem[]
}

export interface IdentificationStepResponse {
  session_id: string
  profile: MachineProfile
  history: IdentificationQAItem[]
  questions: IdentificationQuestion[]
  missing_required_fields: string[]
  progress_percent: number
  can_continue_to_diagnosis: boolean
  completion_message: string
  extracted_summary?: string | null
  used_ai: boolean
}

export interface AuthUserInfo {
  name: string
  email: string
  role: string
  allowed_phases: PhaseId[]
}

export interface AuthResponse {
  token: string
  user: AuthUserInfo
}

export interface ForgotPasswordResponse {
  message: string
  email: string
  smtp_sent: boolean
  expires_in_seconds: number
  reset_code?: string
}

export interface FeedbackPayload {
  name: string
  email: string
  category: string
  rating: number
  message: string
}

export interface FeedbackResponse extends FeedbackPayload {
  id: string
  recipient: string
  email_dispatched: boolean
  mailto_url: string
  created_at: number
}

export interface NotificationItem {
  id: string
  title: string
  message: string
  type: string
  read: boolean
  created_at: number
}

export interface AssistantHelpResponse {
  answer: string
  suggestions: string[]
}
