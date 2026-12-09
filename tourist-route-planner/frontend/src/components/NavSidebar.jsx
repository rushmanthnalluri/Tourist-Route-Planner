import React, { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  Home, Cpu, Calendar, GitMerge, Brain, Zap, MapPin,
  CheckCircle, Circle, AlertCircle, X, CloudSun, Radio, Users, ChevronDown
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { api } from '../utils/api'
import { BRAND_NAME, BRAND_TAGLINE, MODULES } from '../utils/brand'

const NAV = [
  { to: '/', icon: Home, label: 'Home', sub: 'Overview' },
  { to: MODULES.co1.path, icon: MapPin, label: MODULES.co1.label, sub: MODULES.co1.tech },
  { to: MODULES.co2.path, icon: Cpu, label: MODULES.co2.label, sub: MODULES.co2.tech },
  { to: MODULES.co3.path, icon: Calendar, label: MODULES.co3.label, sub: MODULES.co3.tech },
  { to: MODULES.co4.path, icon: GitMerge, label: MODULES.co4.label, sub: MODULES.co4.tech },
  { to: MODULES.co5.path, icon: Brain, label: MODULES.co5.label, sub: MODULES.co5.tech },
  { to: MODULES.co6.path, icon: Zap, label: MODULES.co6.label, sub: MODULES.co6.tech },
]

const CO_COLORS = {
  '/co1': 'text-slate-600',
  '/co2': 'text-blue-600',
  '/co3': 'text-emerald-600',
  '/co4': 'text-amber-600',
  '/co5': 'text-violet-600',
  '/co6': 'text-orange-600',
}

export default function NavSidebar({ isOpen = false, onClose = () => {} }) {
  const { startId, goalIds, routePath, backendOk, statusMsg, getAttraction, setStatus, setLoading, setLiveEnv } = useApp()
  const location = useLocation()
  const [selectionsOpen, setSelectionsOpen] = useState(false)

  const startAttr = getAttraction(startId)

  async function handleLiveWeather() {
    setLoading(true); setStatus('Fetching live weather...')
    try {
      const data = await api.getLiveWeather()
      setLiveEnv(prev => ({ ...prev, weather: data.weather, prob_rain: data.prob_rain }))
      setStatus(`Live weather: ${data.weather} (Rain prob: ${(data.prob_rain * 100).toFixed(0)}%)`)
    } catch (e) { setStatus('Failed to fetch live weather') }
    setLoading(false)
  }

  async function handleLiveTraffic() {
    setLoading(true); setStatus('Fetching Live Traffic from OSRM...')
    try {
      const data = await api.fetchLiveTraffic()
      setStatus(data.message)
    } catch (e) { setStatus('Failed to fetch live traffic') }
    setLoading(false)
  }

  async function handleLiveCrowds() {
    setLoading(true); setStatus('Simulating Live Crowds...')
    try {
      const data = await api.getLiveCrowds()
      setLiveEnv(prev => ({ ...prev, weather: data.weather, time_slot: data.time_slot, day_type: data.day_type }))
      setStatus(data.message)
    } catch (e) { setStatus('Failed to fetch live crowds') }
    setLoading(false)
  }

  const backendStatus = backendOk === true
    ? { text: 'Backend connected', icon: CheckCircle, cls: 'bg-emerald-50 text-emerald-700' }
    : backendOk === false
      ? { text: 'Backend offline', icon: AlertCircle, cls: 'bg-red-50 text-red-600' }
      : { text: 'Connecting...', icon: Circle, cls: 'bg-gray-50 text-gray-500' }
  const StatusIcon = backendStatus.icon

  return (
    <>
      {isOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={onClose}
          aria-label="Close navigation menu"
        />
      )}

      <aside
        id="mobile-sidebar"
        className={`
          fixed md:relative inset-y-0 left-0 z-50
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}
          md:translate-x-0
          ${isOpen ? 'flex' : 'hidden md:flex'}
          w-[min(22rem,100vw)] md:w-72 flex-col bg-white md:border-r border-gray-200 h-dvh shrink-0 overflow-hidden
          transition-transform duration-300 ease-in-out
        `}
        role="navigation"
        aria-label="Main navigation"
      >
        <div className="md:hidden shrink-0 p-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-primary-600 rounded-xl flex items-center justify-center shrink-0">
              <MapPin size={20} className="text-white" />
            </div>
            <div>
              <p className="text-lg font-bold text-gray-900 leading-none">{BRAND_NAME}</p>
              <p className="text-xs text-gray-400 mt-0.5">{BRAND_TAGLINE}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl p-3 text-gray-600 hover:bg-gray-100"
            aria-label="Close navigation menu"
          >
            <X size={22} />
          </button>
        </div>

        <div className="hidden md:block px-4 py-3 border-b border-gray-100 shrink-0">
          <div className={`px-3 py-1.5 rounded-lg text-xs flex items-center gap-2 ${backendStatus.cls}`}>
            <StatusIcon size={11} />
            <span className="truncate">{backendStatus.text}</span>
          </div>
          {statusMsg && statusMsg !== 'Ready' && (
            <p className="px-3 py-1 rounded-lg text-xs text-gray-600 leading-snug border border-gray-100 line-clamp-2 mt-1">
              {statusMsg}
            </p>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto py-4">
          <p className="hidden md:block px-5 pb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">
            Modules
          </p>
          <div className="flex flex-col gap-1 px-3">
            {NAV.map(({ to, icon: Icon, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-3 md:py-2.5 rounded-xl text-base md:text-sm font-medium transition-all min-h-[52px]
                  ${isActive ? 'bg-primary-50 text-primary-700' : 'text-gray-600 hover:bg-gray-50'}`
                }
              >
                <Icon
                  size={22}
                  className={
                    location.pathname === to ? CO_COLORS[to] || 'text-primary-600' : 'text-gray-400'
                  }
                />
                <span className="truncate">{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="shrink-0 p-4 border-t border-gray-100 space-y-2">
          <p className="hidden md:block text-xs font-semibold uppercase tracking-wider text-gray-400">
            Live Environment Data
          </p>
          <div className="md:hidden flex items-center gap-2 px-2">
            <StatusIcon size={14} className={backendStatus.cls.split(' ')[1]} />
            <span className={`text-xs font-medium ${backendStatus.cls.split(' ')[1]}`}>{backendStatus.text}</span>
          </div>
          {statusMsg && statusMsg !== 'Ready' && (
            <p className="md:hidden px-2 text-xs text-gray-600 line-clamp-1">{statusMsg}</p>
          )}
          <div className="grid grid-cols-3 gap-2 md:grid-cols-1">
            <button type="button" onClick={handleLiveWeather} className="flex min-h-[48px] items-center justify-center gap-1 rounded-xl bg-blue-50 px-2 py-3 text-sm font-medium text-blue-600 transition-colors hover:bg-blue-100" aria-label="Fetch live weather">
              <CloudSun size={16} aria-hidden="true" />Weather
            </button>
            <button type="button" onClick={handleLiveTraffic} className="flex min-h-[48px] items-center justify-center gap-1 rounded-xl bg-teal-50 px-2 py-3 text-sm font-medium text-teal-600 transition-colors hover:bg-teal-100" aria-label="Fetch live traffic">
              <Radio size={16} aria-hidden="true" />Traffic
            </button>
            <button type="button" onClick={handleLiveCrowds} className="flex min-h-[48px] items-center justify-center gap-1 rounded-xl bg-orange-50 px-2 py-3 text-sm font-medium text-orange-600 transition-colors hover:bg-orange-100" aria-label="Fetch live crowds">
              <Users size={16} aria-hidden="true" />Crowds
            </button>
          </div>
        </div>

        <div className="shrink-0 border-t border-gray-100">
          <button
            type="button"
            onClick={() => setSelectionsOpen(v => !v)}
            className="flex min-h-[48px] w-full items-center justify-between px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-400 transition-colors hover:bg-gray-50"
            aria-controls="selection-summary"
            aria-expanded={selectionsOpen}
          >
            Selection
            <ChevronDown size={16} className={`transition-transform ${selectionsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          {selectionsOpen && (
            <div id="selection-summary" className="px-4 pb-4 space-y-2">
              <div className="bg-gray-50 rounded-xl p-3 space-y-2 text-sm">
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-5 bg-orange-500 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0">S</span>
                  <span className="text-gray-700 truncate text-xs md:text-sm">{startAttr?.name || 'Not set'}</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 bg-indigo-500 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 mt-0.5">G</span>
                  <span className="text-gray-700 leading-relaxed text-xs md:text-sm">
                    {goalIds.length
                      ? goalIds.map(id => getAttraction(id)?.name).filter(Boolean).join(', ')
                      : 'No goals'}
                  </span>
                </div>
                {routePath.length > 0 && (
                  <div className="flex items-center gap-2 text-emerald-700 text-xs">
                    <CheckCircle size={14} />
                    <span>{routePath.length}-stop route</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
