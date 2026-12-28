const API_BASE_URL = (import.meta.env.VITE_PYTHON_API_URL || '').replace(/\/+$/, '')

export class PythonApiError extends Error {
  constructor(message, status = 0, details = null) {
    super(message)
    this.name = 'PythonApiError'
    this.status = status
    this.details = details
  }
}

function buildUrl(path) {
  if (!API_BASE_URL) {
    throw new PythonApiError('Python API is not configured. Set VITE_PYTHON_API_URL.')
  }
  const normalizedPath = String(path || '').replace(/^\/+/, '')
  return `${API_BASE_URL}/${normalizedPath}`
}

async function request(path, options = {}) {
  const { headers = {}, body, ...rest } = options
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  const response = await fetch(buildUrl(path), {
    ...rest,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: isFormData || typeof body === 'string' ? body : JSON.stringify(body) }),
  })

  const contentType = response.headers.get('content-type') || ''
  const payload = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : await response.text().catch(() => '')

  if (!response.ok) {
    const message = payload && typeof payload === 'object'
      ? payload.detail || payload.message || payload.error
      : payload
    throw new PythonApiError(message || `Python API request failed (${response.status})`, response.status, payload)
  }

  return payload
}

export const pythonApi = {
  baseUrl: API_BASE_URL,
  isConfigured: Boolean(API_BASE_URL),
  request,
  get: (path, options = {}) => request(path, { ...options, method: 'GET' }),
  post: (path, body, options = {}) => request(path, { ...options, method: 'POST', body }),
  put: (path, body, options = {}) => request(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options = {}) => request(path, { ...options, method: 'PATCH', body }),
  delete: (path, options = {}) => request(path, { ...options, method: 'DELETE' }),
  health: () => request('/health'),
}

export default pythonApi
\nexport const getPythonApiHealth = pythonApi.health\n