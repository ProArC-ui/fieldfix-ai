import type {
  AgentStageInfo,
  AssistantHelpResponse,
  AuthResponse,
  AuthUserInfo,
  ChatReply,
  CatalogFaultSummary,
  FeedbackPayload,
  FeedbackResponse,
  ForgotPasswordResponse,
  HealthResponse,
  IdentificationStepRequest,
  IdentificationStepResponse,
  MachineCategoryInfo,
  NotificationItem,
  PhaseId,
  ProgressEventData,
  RepairRequest,
  RepairResponse,
  ScenarioPreset,
  ShopSearchRequest,
  ShopSearchResponse,
  StatusResponse,
} from '../types/api'

const RAW_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''
const API_BASE_URL = RAW_BASE_URL.trim().replace(/\/+$/, '')

export class ApiError extends Error {
  status: number
  details?: unknown

  constructor(message: string, status: number, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

function buildUrl(path: string): string {
  return `${API_BASE_URL}${path}`
}

export function getStoredAuthToken(): string | null {
  try {
    return localStorage.getItem('fieldfix_auth_token_v1') ?? sessionStorage.getItem('fieldfix_auth_token_v1')
  } catch {
    return null
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredAuthToken()
  const response = await fetch(buildUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  })

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`
    let details: unknown
    try {
      const body = (await response.json()) as { detail?: string; errors?: unknown }
      if (body.detail) {
        message = body.detail
      }
      details = body
    } catch {
      // Ignore JSON parse errors on non-JSON error responses
    }
    throw new ApiError(message, response.status, details)
  }

  return (await response.json()) as T
}

export function sendChat(
  payload: { machine: string; report: string; history: string; message: string },
  signal: AbortSignal,
): Promise<ChatReply> {
  return requestJson<ChatReply>('/api/repair/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  })
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/health')
}

export function fetchStatus(): Promise<StatusResponse> {
  return requestJson<StatusResponse>('/api/status')
}

export function fetchPresets(): Promise<ScenarioPreset[]> {
  return requestJson<ScenarioPreset[]>('/api/presets')
}

export function fetchStages(): Promise<AgentStageInfo[]> {
  return requestJson<AgentStageInfo[]>('/api/stages')
}

export function fetchCatalog(): Promise<CatalogFaultSummary[]> {
  return requestJson<CatalogFaultSummary[]>('/api/catalog')
}

export function runRepairPipeline(payload: RepairRequest): Promise<RepairResponse> {
  return requestJson<RepairResponse>('/api/repair', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function searchLocalShops(payload: ShopSearchRequest): Promise<ShopSearchResponse> {
  return requestJson<ShopSearchResponse>('/api/shops', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchIdentifyCategories(): Promise<MachineCategoryInfo[]> {
  return requestJson<MachineCategoryInfo[]>('/api/identify/categories')
}

export function stepMachineIdentification(
  payload: IdentificationStepRequest,
): Promise<IdentificationStepResponse> {
  return requestJson<IdentificationStepResponse>('/api/identify/step', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function patchIdentificationProfile(
  sessionId: string,
  updates: Record<string, unknown>,
  confirmFields: string[] = [],
): Promise<IdentificationStepResponse> {
  return requestJson<IdentificationStepResponse>(`/api/identify/${encodeURIComponent(sessionId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ updates, confirm_fields: confirmFields }),
  })
}

export async function streamRepairPipeline(
  payload: RepairRequest,
  handlers: {
    onProgress: (event: ProgressEventData) => void
    onResult: (result: RepairResponse) => void
  },
  signal?: AbortSignal,
): Promise<void> {
  const token = getStoredAuthToken()
  const response = await fetch(buildUrl('/api/repair/stream'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
  })

  if (!response.ok) {
    let message = `Streaming request failed with status ${response.status}`
    try {
      const body = (await response.json()) as { detail?: string }
      if (body.detail) message = body.detail
    } catch {
      // Ignore parse error
    }
    throw new ApiError(message, response.status)
  }

  if (!response.body) {
    throw new ApiError('Streaming response body is unavailable.', 500)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let receivedResult = false

  const processBlock = (block: string) => {
    const lines = block.split(/\r?\n/)
    let eventName = 'message'
    const dataLines: string[] = []

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim()
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim())
      }
    }

    if (dataLines.length === 0) return
    const rawData = dataLines.join('\n')
    const parsed = JSON.parse(rawData) as unknown

    if (eventName === 'progress') {
      handlers.onProgress(parsed as ProgressEventData)
    } else if (eventName === 'result') {
      receivedResult = true
      handlers.onResult(parsed as RepairResponse)
    } else if (eventName === 'error') {
      const errObj = parsed as { message?: string }
      throw new ApiError(errObj.message || 'Pipeline execution failed.', 502, parsed)
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const blocks = buffer.split(/\r?\n\r?\n/)
    buffer = blocks.pop() ?? ''

    for (const block of blocks) {
      if (block.trim()) {
        processBlock(block)
      }
    }
  }

  if (buffer.trim()) {
    processBlock(buffer)
  }

  if (!receivedResult) {
    throw new ApiError('Stream ended before a final repair report was received.', 502)
  }
}

export function loginAccount(email: string, password: string): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export function registerAccount(
  name: string,
  email: string,
  password: string,
  role: string,
): Promise<AuthResponse> {
  return requestJson<AuthResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password, role }),
  })
}

export function forgotPassword(email: string): Promise<ForgotPasswordResponse> {
  return requestJson<ForgotPasswordResponse>('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export function resetPassword(
  email: string,
  reset_code: string,
  new_password: string,
): Promise<{ message: string; email: string }> {
  return requestJson<{ message: string; email: string }>('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ email, reset_code, new_password }),
  })
}

export function updateUserPermissions(
  allowed_phases: PhaseId[],
  role?: string,
): Promise<AuthUserInfo> {
  return requestJson<AuthUserInfo>('/api/auth/permissions', {
    method: 'PATCH',
    body: JSON.stringify({ allowed_phases, role }),
  })
}

export function submitFeedback(payload: FeedbackPayload): Promise<FeedbackResponse> {
  return requestJson<FeedbackResponse>('/api/feedback', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchNotifications(): Promise<NotificationItem[]> {
  return requestJson<NotificationItem[]>('/api/notifications')
}

export function markNotificationRead(id: string): Promise<NotificationItem> {
  return requestJson<NotificationItem>(`/api/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
  })
}

export function markAllNotificationsRead(): Promise<NotificationItem[]> {
  return requestJson<NotificationItem[]>('/api/notifications/read-all', {
    method: 'POST',
  })
}

export function askAppAssistant(
  question: string,
  current_view?: string,
  language: string = 'en',
): Promise<AssistantHelpResponse> {
  return requestJson<AssistantHelpResponse>('/api/assistant/help', {
    method: 'POST',
    body: JSON.stringify({ question, current_view, language }),
  })
}
