import React, { useState, useCallback, useEffect, Suspense, lazy } from 'react'
import { Routes, Route } from 'react-router-dom'
import { AppProvider } from './context/AppProvider'
import NavSidebar from './components/NavSidebar'
import { ErrorBoundary } from './components/ErrorBoundary'
import { BRAND_NAME } from './utils/brand'
import { MapPin } from 'lucide-react'

const HomePage = lazy(() => import('./pages/HomePage'))
const CO1Page = lazy(() => import('./pages/CO1Page'))
const CO2Page = lazy(() => import('./pages/CO2Page'))
const CO3Page = lazy(() => import('./pages/CO3Page'))
const CO4Page = lazy(() => import('./pages/CO4Page'))
const CO5Page = lazy(() => import('./pages/CO5Page'))
const CO6Page = lazy(() => import('./pages/CO6Page'))

function PageLoader() {
  return (
    <div className="flex flex-col items-center justify-center h-full p-8">
      <div className="w-12 h-12 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin mb-4" />
      <p className="text-sm text-gray-500">Loading module...</p>
    </div>
  )
}

export default function App() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const openMobileMenu = useCallback(() => setMobileMenuOpen(true), [])
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), [])

  useEffect(() => {
    if (!mobileMenuOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previousOverflow }
  }, [mobileMenuOpen])

  return (
    <AppProvider>
      <div className="flex h-dvh min-h-dvh flex-col overflow-hidden bg-gray-50 text-gray-950 md:flex-row">
        <NavSidebar isOpen={mobileMenuOpen} onClose={closeMobileMenu} />
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden md:overscroll-none">
          <div className="z-30 flex shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-4 py-3 md:hidden">
            <button
              type="button"
              onClick={openMobileMenu}
              className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl p-3 text-gray-600 hover:bg-gray-100"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-sidebar"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
            </button>
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-600">
                <MapPin size={18} className="text-white" aria-hidden="true" />
              </div>
              <span className="truncate text-base font-bold text-gray-900">{BRAND_NAME}</span>
            </div>
          </div>
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/co1" element={<CO1Page />} />
                <Route path="/co2" element={<CO2Page />} />
                <Route path="/co3" element={<CO3Page />} />
                <Route path="/co4" element={<CO4Page />} />
                <Route path="/co5" element={<CO5Page />} />
                <Route path="/co6" element={<CO6Page />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </AppProvider>
  )
}