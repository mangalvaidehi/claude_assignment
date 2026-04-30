import { useState } from 'react'
import { supabase } from './supabaseClient.ts'

type Mode = 'login' | 'signup' | 'forgot'

interface Props {
  initialMode?: Mode
  onBack: () => void
}

export default function Auth({ initialMode = 'login', onBack }: Props) {
  const [mode, setMode] = useState<Mode>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  function reset(next: Mode) { setMode(next); setError(null); setMessage(null) }

  async function handleSubmit() {
    setLoading(true); setError(null); setMessage(null)
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setError(error.message)
    } else if (mode === 'signup') {
      const { error } = await supabase.auth.signUp({ email, password })
      if (error) setError(error.message)
      else setMessage('Account created! You can now sign in.')
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
      if (error) setError(error.message)
      else setMessage('Password reset email sent! Check your inbox.')
    }
    setLoading(false)
  }

  const isForgot = mode === 'forgot'
  const isLogin  = mode === 'login'

  return (
    <div className="auth-page">
      <button className="auth-back" onClick={onBack}>← Back to home</button>
      <div className="auth-card">
        <div className="auth-logo">📚</div>
        <h1 className="auth-title">StudyAI</h1>
        <p className="auth-subtitle">
          {isLogin ? 'Welcome back' : isForgot ? 'Reset your password' : 'Create your account'}
        </p>

        <div className="auth-form">
          <input type="email" className="auth-input" placeholder="Email address"
            value={email} onChange={e => setEmail(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !isForgot && handleSubmit()} />
          {!isForgot && (
            <input type="password" className="auth-input" placeholder="Password"
              value={password} onChange={e => setPassword(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSubmit()} />
          )}
          {isLogin && (
            <button className="auth-forgot" onClick={() => reset('forgot')}>Forgot password?</button>
          )}
          <button className="auth-submit" onClick={handleSubmit}
            disabled={loading || !email || (!isForgot && !password)}>
            {loading ? 'Please wait...' : isLogin ? 'Sign In' : isForgot ? 'Send Reset Email' : 'Create Account'}
          </button>
        </div>

        {error   && <div className="auth-error">{error}</div>}
        {message && <div className="auth-message">{message}</div>}

        <p className="auth-switch">
          {isForgot ? <>Remembered it? <button className="auth-link" onClick={() => reset('login')}>Sign in</button></>
          : isLogin  ? <>No account? <button className="auth-link" onClick={() => reset('signup')}>Sign up free</button></>
          :             <>Have an account? <button className="auth-link" onClick={() => reset('login')}>Sign in</button></>}
        </p>
      </div>
    </div>
  )
}
