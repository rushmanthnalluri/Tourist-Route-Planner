import React, { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png'
import iconUrl from 'leaflet/dist/images/marker-icon.png'
import shadowUrl from 'leaflet/dist/images/marker-shadow.png'
import { useApp } from '../context/AppContext'

delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({ iconRetinaUrl, iconUrl, shadowUrl })

function escapeHTML(str) {
  if (str === null || str === undefined) return ''
  return String(str).replace(/[&<>"']/g, (m) => {
    switch (m) { case '&': return '&amp;'; case '<': return '&lt;'; case '>': return '&gt;'; case '"': return '&quot;'; case "'": return '&#039;'; default: return m }
  })
}

function displayAttraction(id, attractions, startId, goalIds) {
  const direct = attractions.find(a => a.id === id)
  if (direct && !direct.isCustom) {
    const start = attractions.find(a => a.id === startId)
    if (start?.isCustom && start.snapToId === id) return start
    for (const gid of goalIds) {
      const g = attractions.find(a => a.id === gid)
      if (g?.isCustom && g.snapToId === id) return g
    }
  }
  return direct
}

function MapClickPicker({ active, onPick }) {
  useMapEvents({
    click(e) { if (active && onPick) onPick(e.latlng.lat, e.latlng.lng) }
  })
  return null
}

function makeNumberIcon(n, color = '#4f46e5', isStart = false, isGoal = false) {
  const bg = isStart ? '#f97316' : isGoal ? '#4f46e5' : color
  const sz = (typeof window !== 'undefined' && window.innerWidth < 480) ? 28 : 32
  return L.divIcon({
    html: `<div style="background:${bg};color:white;border-radius:50%;width:${sz}px;height:${sz}px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;font-family:Inter,sans-serif;border:2.5px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.25);">${escapeHTML(n)}</div>`,
    className: '', iconSize: [sz, sz], iconAnchor: [sz/2, sz/2], popupAnchor: [0, -sz/2],
  })
}

function makeLabelIcon(text, color = '#4f46e5') {
  return L.divIcon({
    html: `<div style="background:white;color:${color};border:2px solid ${color};border-radius:8px;padding:2px 8px;font-size:11px;font-weight:600;font-family:Inter,sans-serif;white-space:nowrap;box-shadow:0 1px 6px rgba(0,0,0,0.15);">${escapeHTML(text)}</div>`,
    className: '', iconAnchor: [0, -6], popupAnchor: [0, -10],
  })
}

function FitBounds({ positions }) {
  const map = useMap()
  const positionsKey = positions.map(p => `${p[0]},${p[1]}`).join(';')
  useEffect(() => {
    if (positions.length >= 2) {
      try { map.fitBounds(L.latLngBounds(positions), { padding: [40, 40], maxZoom: 14 }) } catch (_) {}
    } else if (positions.length === 1) {
      map.setView(positions[0], 14)
    }
  }, [positionsKey])
  return null
}

const DEFAULT_CENTRE = [17.385, 78.4867] // Hyderabad — fallback until city metadata loads

export default function MapView({
  attractions, routePath = [], startId, goalIds = [], mapPickActive = false, onMapPick,
}) {
  const { cities, selectedCity, tripPlan } = useApp()
  const cityList = Array.isArray(cities) ? cities : []
  const cityKey = selectedCity || 'hyderabad'
  const activeCity = cityList.find(c => c.key === cityKey)
  const centre = activeCity ? [activeCity.center_lat, activeCity.center_lng] : DEFAULT_CENTRE

  // Multi-city trip legs — dashed straight lines between the two city centres.
  const tripLegLines = (Array.isArray(tripPlan?.legs) ? tripPlan.legs : [])
    .map(leg => {
      const from = cityList.find(c => c.key === leg?.from_city)
      const to = cityList.find(c => c.key === leg?.to_city)
      if (!from || !to) return null
      const positions = [[from.center_lat, from.center_lng], [to.center_lat, to.center_lng]]
      if (positions.flat().some(v => !Number.isFinite(v))) return null
      return { key: `${leg.from_city}->${leg.to_city}`, positions }
    })
    .filter(Boolean)

  const routeAttrs = routePath.length > 0
    ? routePath.map(id => displayAttraction(id, attractions, startId, goalIds)).filter(Boolean)
    : attractions.filter(a => a.id === startId || goalIds.includes(a.id))

  const routeCoords = routeAttrs.map(a => [a.lat, a.lng])
  const routeCoordsKey = routeCoords.map(c => `${c[0]},${c[1]}`).join(';')
  const hasFullRoute = routePath.length >= 2
  const boundsPositions = routeCoords.length >= 1 ? routeCoords : []
  const [roadCoords, setRoadCoords] = useState([])

  useEffect(() => {
    let isMounted = true
    const controller = new AbortController()
    if (hasFullRoute && routeCoords.length >= 2) {
      const dedupedCoords = routeCoords.filter((c, i, arr) => i === 0 || c[0] !== arr[i - 1][0] || c[1] !== arr[i - 1][1])
      if (dedupedCoords.length < 2) { setRoadCoords(routeCoords); return }
      const coordString = dedupedCoords.map(c => `${c[1]},${c[0]}`).join(';')
      const osrmBase = import.meta.env.VITE_OSRM_BASE_URL || 'https://router.project-osrm.org'
      fetch(`${osrmBase}/route/v1/driving/${coordString}?overview=full&geometries=geojson`, { signal: controller.signal })
        .then(res => { if (!res.ok) throw new Error(`OSRM HTTP error: ${res.status}`); return res.json() })
        .then(data => {
          if (!isMounted) return
          if (data.code === 'Ok' && data.routes && data.routes.length > 0) {
            setRoadCoords(data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]))
          } else {
            console.warn('OSRM returned non-Ok code:', data)
            setRoadCoords(routeCoords)
          }
        })
        .catch(err => {
          if (err.name === 'AbortError') return
          console.error("OSRM Routing Error", err)
          if (isMounted) setRoadCoords(routeCoords)
        })
    } else {
      setRoadCoords([])
    }
    return () => { isMounted = false; controller.abort() }
  }, [routeCoordsKey, hasFullRoute])

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768

  return (
    <MapContainer
      key={cityKey}
      center={centre}
      zoom={12}
      style={{ width: '100%', height: '100%', borderRadius: isMobile ? '0' : '0.75rem', touchAction: 'pan-x pan-y' }}
      zoomControl={!isMobile}
      attributionControl={true}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />

      <MapClickPicker active={mapPickActive} onPick={mapPickActive ? onMapPick : undefined} />

      {mapPickActive && (
        <div className="leaflet-top leaflet-center" style={{ width: '100%', pointerEvents: 'none' }}>
          <div style={{ margin: '12px auto', width: 'fit-content', background: '#4f46e5', color: 'white', padding: '8px 16px', borderRadius: 10, fontSize: 12, fontWeight: 600, boxShadow: '0 4px 12px rgba(79,70,229,0.35)' }}>
            Click the map to set your custom place
          </div>
        </div>
      )}

      {boundsPositions.length >= 1 && <FitBounds positions={boundsPositions} />}

      {hasFullRoute && roadCoords.length >= 2 && (
        <Polyline positions={roadCoords} color="#4f46e5" weight={isMobile ? 4 : 5} opacity={0.9} className="animated-path" />
      )}

      {tripLegLines.map(l => (
        <Polyline key={l.key} positions={l.positions} color="#0ea5e9" weight={isMobile ? 3 : 4} opacity={0.85} dashArray="6 8" />
      ))}

      {routeAttrs.map((a, idx) => {
        const isStart = a.id === startId
        const isGoal = goalIds.includes(a.id) && !isStart
        const label = hasFullRoute ? idx + 1 : (isStart ? 'S' : 'G')
        const icon = makeNumberIcon(label, '#4f46e5', isStart, isGoal)
        return (
          <Marker key={a.id} position={[a.lat, a.lng]} icon={icon}>
            <Popup>
              <div style={{ fontFamily: 'Inter, sans-serif', minWidth: 140, fontSize: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>{hasFullRoute ? `${idx + 1}. ` : ''}{a.name}</div>
                {!a.isCustom && <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>{a.category} · ⭐ {a.rating}</div>}
                {a.isCustom && a.snapName && <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 3 }}>Routes via {a.snapName}</div>}
                <div style={{ fontSize: 11, color: '#64748b' }}>{a.entry_cost > 0 ? `INR${a.entry_cost}` : 'Free'} · {a.duration_min} min</div>
                {isStart && <div style={{ fontSize: 11, color: '#f97316', marginTop: 3, fontWeight: 600 }}>Start</div>}
                {isGoal && <div style={{ fontSize: 11, color: '#4f46e5', marginTop: 3, fontWeight: 600 }}>Goal</div>}
              </div>
            </Popup>
          </Marker>
        )
      })}
    </MapContainer>
  )
}