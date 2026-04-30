import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabaseClient.ts'
import LandingPage from './LandingPage.tsx'
import Auth from './Auth.tsx'
import Dashboard from './Dashboard.tsx'
import './App.css'

type View = 'landing' | 'login' | 'signup'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<View>('landing')

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      setSession(session)
    })
    return () => subscription.unsubscribe()
  }, [])

  if (loading) {
    return (
      <div className="splash">
        <div className="splash-logo">📚</div>
        <div className="splash-title">StudyAI</div>
        <div className="splash-dot" />
      </div>
    )
  }

  if (session) return <Dashboard session={session} />

  if (view === 'login' || view === 'signup') {
    return <Auth initialMode={view === 'signup' ? 'signup' : 'login'} onBack={() => setView('landing')} />
  }

  return (
    <LandingPage
      onGetStarted={() => setView('signup')}
      onLogin={() => setView('login')}
    />
  )
}
