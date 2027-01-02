const DEFAULT_API_URL = 'https://chuka-comrades-python-api.vercel.app'
const API_BASE_URL = (
  import.meta.env.VITE_CHUKA_PYTHON_API_URL ||
  import.meta.env.VITE_PYTHON_API_URL ||
  DEFAULT_API_URL
).replace(/\/+$/, '')

export class PythonApiError extends Error {
  constructor(message, status = 0, details = null) {
    super(message)
    this.name = 'PythonApiError'
    this.status = status
    this.details = details
  }
}

function buildUrl(path) {
  const normalizedPath = String(path || '').replace(/^\/+/, '')
  return API_BASE_URL + '/' + normalizedPath
}

async function request(path, options = {}) {
  const { headers = {}, body, signal, timeoutMs = 10000, ...rest } = options
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  const abortFromCaller = () => controller.abort()
  signal?.addEventListener('abort', abortFromCaller, { once: true })

  try {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
    const response = await fetch(buildUrl(path), {
      ...rest,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      ...(body === undefined ? {} : {
        body: isFormData || typeof body === 'string' ? body : JSON.stringify(body),
      }),
    })

    const contentType = response.headers.get('content-type') || ''
    const payload = contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : await response.text().catch(() => '')

    if (!response.ok) {
      const message = payload && typeof payload === 'object'
        ? payload.detail || payload.message || payload.error
        : payload
      throw new PythonApiError(
        message || ('Python API request failed (' + response.status + ')'),
        response.status,
        payload,
      )
    }

    return payload
  } catch (error) {
    if (error instanceof PythonApiError) throw error
    if (error?.name === 'AbortError') {
      throw new PythonApiError('Python API request timed out or was cancelled.')
    }
    throw new PythonApiError(error?.message || 'Could not reach the Python API.')
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', abortFromCaller)
  }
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
  root: () => request('/'),
  health: () => request('/api/v1/health'),
  info: () => request('/api/v1/info'),
  academic: {
    programmes: (params = {}) => {
      const query = new URLSearchParams()
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && String(value).trim() !== '') query.set(key, String(value))
      })
      const suffix = query.toString()
      return request('/api/v1/academic/programmes' + (suffix ? '?' + suffix : ''))
    },
  },
  repository: {
    search: (params = {}, options = {}) => {
      const query = new URLSearchParams()
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && String(value).trim() !== '') query.set(key, String(value))
      })
      const suffix = query.toString()
      return request('/api/v1/repository/search' + (suffix ? '?' + suffix : ''), {
        ...options,
        cache: 'no-store',
        headers: { ...(options.headers || {}) },
      })
    },
  },
  study: {
    ask: (payload, token, options = {}) => request('/api/v1/study/ask', { ...options, method: 'POST', headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` }, body: payload, timeoutMs: 90000 }),
    generateUnit: (payload, token, options = {}) => request('/api/v1/study/generate-unit', { ...options, method: 'POST', headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` }, body: payload, timeoutMs: 58000 }),
  },
  discovery: {
    googleSearch: (query, maxResults = 8, options = {}) => request('/api/v1/discovery/google-search', { ...options, method: 'POST', body: { query, max_results: maxResults } }),\n    webSearch: (query, maxResults = 8, options = {}) => request('/api/v1/discovery/web-search', {
      ...options,
      method: 'POST',
      body: { query, max_results: maxResults },
    }),
    chukaLibraryPages: (query = '', limit = 20, options = {}) => request('/api/v1/discovery/chuka-library/pages', {
      ...options, method: 'POST', body: { query, limit },
    }),
    chukaPastPapers: (query = '', limit = 20, options = {}) => request('/api/v1/discovery/chuka-repository/papers', {
      ...options, method: 'POST', body: { query, limit },
    }),
    chukaResearch: (query, limit = 20, options = {}) => request('/api/v1/discovery/chuka-repository/research', {
      ...options, method: 'POST', body: { query, limit },
    }),
    chukaUnits: (query = '', limit = 50, options = {}) => request('/api/v1/discovery/chuka-repository/units', {
      ...options, method: 'POST', body: { query, limit },
    }),
  },
}

export const getPythonApiHealth = pythonApi.health
export default pythonApi
