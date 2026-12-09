import React from 'react'
import MapView from './MapView'
import { useApp } from '../context/AppContext'

export default function PageLayout({ children, title, subtitle, accentClass = 'text-primary-600' }) {
  const { routePath, attractions, startId, goalIds, statusMsg, loading, mapPickActive, handleMapPick } = useApp()

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <header className="shrink-0 bg-white border-b border-gray-200 px-4 py-3 md:px-6 md:py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className={`text-base md:text-lg font-bold leading-tight ${accentClass} truncate`}>{title}</h1>
          {subtitle && <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{subtitle}</p>}
        </div>
        {(loading || (statusMsg && statusMsg !== 'Ready')) && (
          <p className={`text-xs shrink-0 max-w-[120px] md:max-w-xs text-right truncate ${loading ? 'text-primary-600' : 'text-gray-500'}`}>
            {loading ? 'Working…' : statusMsg}
          </p>
        )}
      </header>

      <div className="flex flex-col md:flex-row flex-1 min-h-0">
        <div className="flex-none md:flex-[55] min-w-0 relative h-[35vh] md:h-auto md:min-h-0 border-b md:border-b-0 border-gray-200 shrink-0">
          <MapView
            attractions={attractions}
            routePath={routePath}
            startId={startId}
            goalIds={goalIds}
            mapPickActive={mapPickActive}
            onMapPick={handleMapPick}
          />
        </div>

        <div className="hidden md:block w-px bg-gray-200 shrink-0" />

        <div className="flex-1 md:flex-[45] min-w-0 md:overflow-y-auto bg-gray-50">
          <div className="hidden md:block h-3 bg-gray-50 shrink-0" />
          <div className="p-4 md:p-5 space-y-4 md:space-y-5 pb-8">
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}