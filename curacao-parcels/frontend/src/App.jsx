import { useEffect, useState } from 'react'
import { api } from './api'
import ParcelMap from './components/ParcelMap'
import AddParcelForm from './components/AddParcelForm'
import AdminQueue from './components/AdminQueue'
import ParcelDetail from './components/ParcelDetail'

// Subtle nautical-chart contour motif for the login hero. One signature
// element, used once, kept quiet.
function ContourLines() {
  return (
    <svg className="auth-hero-contours" viewBox="0 0 500 500" preserveAspectRatio="xMidYMid slice">
      {[50, 95, 140, 190].map((r, i) => (
        <circle
          key={r}
          cx="90"
          cy="340"
          r={r}
          fill="none"
          stroke="#F6F3EA"
          strokeWidth="1"
          opacity={0.5 - i * 0.08}
        />
      ))}
    </svg>
  )
}

function LoginForm({ onAuthed }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [isRegister, setIsRegister] = useState(false)
  const [error, setError] = useState(null)

  async function submit(e) {
    e.preventDefault()
    setError(null)
    try {
      const result = isRegister
        ? await api.register(email, password, fullName)
        : await api.login(email, password)
      localStorage.setItem('token', result.access_token)
      onAuthed(result.user)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <ContourLines />
        <div className="auth-hero-brand">
          <span className="brand-mark" style={{ background: 'var(--sun)' }} />
          Curaçao Parcels
        </div>
        <div>
          <p className="auth-hero-tag">Land acquisition, mapped</p>
          <h1 className="auth-hero-headline">Every parcel, one shared record.</h1>
          <p className="auth-hero-sub">
            Track boundaries, ownership documents, and acquisition status across the team —
            with government and submitted parcels clearly told apart, and nothing reaching
            the shared map until it's been reviewed.
          </p>
        </div>
      </div>

      <div className="auth-form-side">
        <form onSubmit={submit} className="auth-card">
          <h2 style={{ fontSize: 22, marginBottom: 4 }}>{isRegister ? 'Create account' : 'Log in'}</h2>
          <p className="hint">{isRegister ? 'The first account on the team becomes admin.' : 'Welcome back.'}</p>

          {isRegister && (
            <>
              <label>Full name</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </>
          )}
          <label>Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <label>Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />

          {error && <p className="error">{error}</p>}

          <button type="submit" style={{ width: '100%' }}>
            {isRegister ? 'Create account' : 'Log in'}
          </button>
          <p className="auth-toggle" onClick={() => setIsRegister((v) => !v)}>
            {isRegister ? 'Already have an account? Log in' : "Don't have an account? Register"}
          </p>
        </form>
      </div>
    </div>
  )
}

const TAB_LABELS = { map: 'Map', add: 'Add parcel', queue: 'Review queue' }

export default function App() {
  const [user, setUser] = useState(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [tab, setTab] = useState('map')
  const [selectedParcelId, setSelectedParcelId] = useState(null)

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
      api.me().then(setUser).catch(() => localStorage.removeItem('token')).finally(() => setCheckingSession(false))
    } else {
      setCheckingSession(false)
    }
  }, [])

  function logout() {
    localStorage.removeItem('token')
    setUser(null)
  }

  function goTab(next) {
    setTab(next)
    setSelectedParcelId(null)
  }

  if (checkingSession) return null
  if (!user) return <LoginForm onAuthed={setUser} />

  const tabs = user.role === 'admin' ? ['map', 'add', 'queue'] : ['map', 'add']

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      <header className="site-header">
        <div className="site-header-inner">
          <div className="brand">
            <span className="brand-mark" />
            Curaçao Parcels
          </div>

          <nav className="nav-tabs">
            {tabs.map((t) => (
              <button key={t} className={tab === t ? 'active' : ''} onClick={() => goTab(t)}>
                {TAB_LABELS[t]}
              </button>
            ))}
          </nav>

          <div className="user-chip">
            <strong>{user.full_name}</strong> · {user.role}{' '}
            <span style={{ cursor: 'pointer', color: 'var(--lagoon-dark)' }} onClick={logout}>
              log out
            </span>
          </div>
        </div>
      </header>

      <main className="site-main" style={{ flex: 1, width: '100%' }}>
        {tab === 'map' && !selectedParcelId && (
          <>
            <h1 className="page-title">Parcel map</h1>
            <p className="page-subtitle">
              Teal parcels are government-sourced. Coral parcels are submitted listings that have passed review.
            </p>
            <ParcelMap mode="view" onParcelClick={setSelectedParcelId} includePending={user.role === 'admin'} />
          </>
        )}
        {tab === 'map' && selectedParcelId && (
          <ParcelDetail parcelId={selectedParcelId} onClose={() => setSelectedParcelId(null)} />
        )}
        {tab === 'add' && (
          <>
            <h1 className="page-title">Add parcel</h1>
            <p className="page-subtitle">Submissions go to the admin review queue before they're visible to the team.</p>
            <AddParcelForm onSubmitted={() => goTab('map')} />
          </>
        )}
        {tab === 'queue' && (
          <>
            <h1 className="page-title">Review queue</h1>
            <p className="page-subtitle">Check documents, then approve or reject each submission.</p>
            <AdminQueue />
          </>
        )}
      </main>

      <footer className="site-footer">Curaçao Parcels — internal team tool, Phase 1 MVP</footer>
    </div>
  )
}
