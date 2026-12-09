import axios from 'axios'
import axiosRetry from 'axios-retry'

const BASE = import.meta.env.VITE_API_BASE ?? ''
const TIMEOUT = parseInt(import.meta.env.VITE_API_TIMEOUT || '900000', 10)

const apiClient = axios.create({
  baseURL: BASE,
  timeout: TIMEOUT,
  headers: {
    'Content-Type': 'application/json'
  }
})

axiosRetry(apiClient, { 
  retries: 3, 
  retryDelay: axiosRetry.exponentialDelay,
  retryCondition: (error) => {
    // Only retry GET requests (idempotent). Never retry POSTs —
    // they trigger expensive algorithm runs and retrying compounds server load.
    const method = error.config?.method?.toLowerCase()
    if (method !== 'get') return false
    return axiosRetry.isNetworkOrIdempotentRequestError(error) || error.response?.status === 429
  }
})

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error('API Request failed:', error)
    if (error.response) {
      
      // FastAPI uses 'detail' for validation errors, 'message' for custom errors
      const { data, status } = error.response
      const msg = data?.detail || data?.message || `API Error ${status}`
      throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg))
    } else if (error.request) {
      
      throw new Error('Network error or request timeout')
    } else {
      
      throw new Error(error.message)
    }
  }
)

// Module-level current city — every helper below scopes its request to this city.
let currentCity = 'hyderabad'

export function setCity(key) {
  if (key) currentCity = key
}

export function getCity() {
  return currentCity
}

const withCity = (url) => `${url}?city=${encodeURIComponent(getCity())}`
const withCityPayload = (payload = {}) => ({ ...payload, city: getCity() })

export const api = {
  setCity,
  getCity,

  getCities: () => apiClient.get(`/api/cities`).then(r => r.data),
  getStates: () => apiClient.get(`/api/states`).then(r => r.data),

  getAttractions: () => apiClient.get(withCity(`/api/attractions`)).then(r => r.data),
  getGraph:       () => apiClient.get(withCity(`/api/graph`)).then(r => r.data),

  runSearch:      (payload) => apiClient.post(`/api/search/run`, withCityPayload(payload)).then(r => r.data),
  compareSearch:  (payload) => apiClient.post(`/api/search/compare`, withCityPayload(payload)).then(r => r.data),
  fetchLiveTraffic: ()      => apiClient.get(withCity(`/api/search/live-traffic`)).then(r => r.data),

  scheduleCSP: (payload) => apiClient.post(`/api/csp/schedule`, withCityPayload(payload)).then(r => r.data),

  computeUtility: (payload)  => apiClient.post(`/api/decision/utility`, withCityPayload(payload)).then(r => r.data),
  runMinimax:     (payload)  => apiClient.post(`/api/decision/minimax`, withCityPayload(payload)).then(r => r.data),
  expectedUtility:(payload)  => apiClient.post(`/api/decision/expected-utility`, withCityPayload(payload)).then(r => r.data),
  negotiate:      (payload)  => apiClient.post(`/api/decision/negotiate`, withCityPayload(payload)).then(r => r.data),

  bayesUpdate:    (payload)  => apiClient.post(`/api/probabilistic/bayes-update`, withCityPayload(payload)).then(r => r.data),
  infer:          (payload)  => apiClient.post(`/api/probabilistic/infer`, withCityPayload(payload)).then(r => r.data),
  hmmTrack:       (payload)  => apiClient.post(`/api/probabilistic/hmm`, withCityPayload(payload)).then(r => r.data),
  getLiveWeather: ()         => apiClient.get(withCity(`/api/probabilistic/live-weather`)).then(r => r.data),
  getLiveCrowds:  ()         => apiClient.get(withCity(`/api/probabilistic/live-crowds`)).then(r => r.data),

  hybridPlan: (payload) => apiClient.post(`/api/hybrid/plan`, withCityPayload(payload)).then(r => r.data),

  planTrip: (payload) => apiClient.post(`/api/trip/plan`, withCityPayload(payload)).then(r => r.data),
}
