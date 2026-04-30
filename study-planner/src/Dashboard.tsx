import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabaseClient.ts'

interface Note  { id: string; topic_id: string; content: string; created_at: string }
interface Topic { id: string; title: string; is_completed: boolean; is_focus_today: boolean; created_at: string; notes: Note[] }
interface Goal  { id: string; text: string; is_completed: boolean; date: string }

interface Props { session: Session }

type Tab = 'goals' | 'topics' | 'ai'

export default function Dashboard({ session }: Props) {
  const [tab, setTab]           = useState<Tab>('goals')
  const [topics, setTopics]     = useState<Topic[]>([])
  const [goals, setGoals]       = useState<Goal[]>([])
  const [newTopic, setNewTopic] = useState('')
  const [newGoal, setNewGoal]   = useState('')
  const [expandedTopic, setExpandedTopic] = useState<string | null>(null)
  const [newNote, setNewNote]   = useState<Record<string, string>>({})
  const [aiQ, setAiQ]           = useState('')
  const [aiResp, setAiResp]     = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError]   = useState<string | null>(null)
  const [genLoading, setGenLoading] = useState<string | null>(null)
  const [apiKey]                = useState(() => import.meta.env.VITE_GROQ_API_KEY || localStorage.getItem('groq_api_key') || '')
  const [loading, setLoading]   = useState(true)
  const [error, setError]       = useState<string | null>(null)

  const today = new Date().toISOString().split('T')[0]

  useEffect(() => { fetchAll() }, [])

  async function fetchAll() {
    setLoading(true)
    const [{ data: t, error: te }, { data: g, error: ge }] = await Promise.all([
      supabase.from('topics').select('*, notes(*)').order('created_at', { ascending: true }),
      supabase.from('goals').select('*').eq('date', today).order('created_at', { ascending: true }),
    ])
    if (te) setError(te.message)
    else setTopics((t as Topic[]) ?? [])
    if (ge) setError(ge.message)
    else setGoals((g as Goal[]) ?? [])
    setLoading(false)
  }

  // ── Goals ──────────────────────────────────────
  async function addGoal() {
    if (!newGoal.trim()) return
    const { data, error } = await supabase.from('goals')
      .insert([{ text: newGoal.trim(), user_id: session.user.id, date: today, is_completed: false }])
      .select().single()
    if (error) { setError(error.message); return }
    setGoals(prev => [...prev, data as Goal])
    setNewGoal('')
  }

  async function toggleGoal(goal: Goal) {
    const { error } = await supabase.from('goals').update({ is_completed: !goal.is_completed }).eq('id', goal.id)
    if (error) { setError(error.message); return }
    setGoals(prev => prev.map(g => g.id === goal.id ? { ...g, is_completed: !g.is_completed } : g))
  }

  async function deleteGoal(id: string) {
    await supabase.from('goals').delete().eq('id', id)
    setGoals(prev => prev.filter(g => g.id !== id))
  }

  // ── Topics ─────────────────────────────────────
  async function addTopic() {
    if (!newTopic.trim()) return
    const { data, error } = await supabase.from('topics')
      .insert([{ title: newTopic.trim(), user_id: session.user.id, is_completed: false, is_focus_today: false }])
      .select('*, notes(*)').single()
    if (error) { setError(error.message); return }
    setTopics(prev => [...prev, data as Topic])
    setNewTopic('')
  }

  async function toggleComplete(topic: Topic) {
    const { error } = await supabase.from('topics').update({ is_completed: !topic.is_completed }).eq('id', topic.id)
    if (error) { setError(error.message); return }
    setTopics(prev => prev.map(t => t.id === topic.id ? { ...t, is_completed: !t.is_completed } : t))
  }

  async function toggleFocus(topic: Topic) {
    const { error } = await supabase.from('topics').update({ is_focus_today: !topic.is_focus_today }).eq('id', topic.id)
    if (error) { setError(error.message); return }
    setTopics(prev => prev.map(t => t.id === topic.id ? { ...t, is_focus_today: !t.is_focus_today } : t))
  }

  async function deleteTopic(id: string) {
    await supabase.from('topics').delete().eq('id', id)
    setTopics(prev => prev.filter(t => t.id !== id))
  }

  // ── Notes ──────────────────────────────────────
  async function addNote(topicId: string) {
    const content = newNote[topicId]?.trim()
    if (!content) return
    const { data, error } = await supabase.from('notes')
      .insert([{ topic_id: topicId, content, user_id: session.user.id }]).select().single()
    if (error) { setError(error.message); return }
    setTopics(prev => prev.map(t => t.id === topicId ? { ...t, notes: [...t.notes, data as Note] } : t))
    setNewNote(prev => ({ ...prev, [topicId]: '' }))
  }

  async function deleteNote(topicId: string, noteId: string) {
    await supabase.from('notes').delete().eq('id', noteId)
    setTopics(prev => prev.map(t => t.id === topicId ? { ...t, notes: t.notes.filter(n => n.id !== noteId) } : t))
  }

  async function generateNotes(topic: Topic) {
    if (!apiKey) return
    setGenLoading(topic.id)
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [
            { role: 'system', content: 'Generate exactly 5 concise study notes as a numbered list. Each note is one clear sentence. No extra text.' },
            { role: 'user', content: `Generate 5 key study notes for: "${topic.title}"` }
          ]
        })
      })
      const data = await res.json()
      if (!res.ok) { setError(data?.error?.message ?? 'AI failed'); return }
      const lines = (data?.choices?.[0]?.message?.content ?? '').split('\n')
        .map((l: string) => l.replace(/^\d+\.\s*/, '').trim()).filter((l: string) => l.length > 0)
      for (const content of lines) {
        const { data: nd, error: ne } = await supabase.from('notes')
          .insert([{ topic_id: topic.id, content, user_id: session.user.id }]).select().single()
        if (!ne && nd) setTopics(prev => prev.map(t => t.id === topic.id ? { ...t, notes: [...t.notes, nd as Note] } : t))
      }
    } catch { setError('Failed to generate notes.') }
    setGenLoading(null)
  }

  // ── Ask AI ─────────────────────────────────────
  async function askAI() {
    if (!aiQ.trim() || !apiKey) return
    setAiLoading(true); setAiResp(''); setAiError(null)
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [
            { role: 'system', content: 'You are a helpful study assistant. Give clear, concise explanations.' },
            { role: 'user', content: aiQ }
          ]
        })
      })
      const data = await res.json()
      if (!res.ok) setAiError(data?.error?.message ?? 'Request failed.')
      else setAiResp(data?.choices?.[0]?.message?.content ?? 'No response.')
    } catch { setAiError('Network error.') }
    setAiLoading(false)
  }

  const total     = topics.length
  const completed = topics.filter(t => t.is_completed).length
  const progress  = total === 0 ? 0 : Math.round((completed / total) * 100)
  const doneGoals = goals.filter(g => g.is_completed).length
  const totalNotes = topics.reduce((s, t) => s + t.notes.length, 0)
  const todayLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

  return (
    <div className="db">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sb-logo">📚 StudyAI</div>
        <nav className="sb-nav">
          {([['goals','🎯','Daily Goals'],['topics','📖','Study Topics'],['ai','🤖','Ask AI']] as [Tab,string,string][]).map(([t,icon,label]) => (
            <button key={t} className={`sb-item ${tab === t ? 'sb-active' : ''}`} onClick={() => setTab(t)}>
              <span>{icon}</span>{label}
            </button>
          ))}
        </nav>
        <div className="sb-footer">
          <div className="sb-user-email">{session.user.email}</div>
          <button className="sb-signout" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </aside>

      {/* Main */}
      <main className="db-main">
        {/* Top bar */}
        <div className="db-topbar">
          <div>
            <h1 className="db-page-title">
              {tab === 'goals' ? '🎯 Daily Goals' : tab === 'topics' ? '📖 Study Topics' : '🤖 Ask AI'}
            </h1>
            {tab === 'goals' && <p className="db-date">{todayLabel}</p>}
          </div>
          {/* Stats pills */}
          <div className="db-stats">
            <div className="stat-pill"><span className="sp-val">{doneGoals}/{goals.length}</span><span className="sp-lbl">Goals today</span></div>
            <div className="stat-pill"><span className="sp-val">{completed}/{total}</span><span className="sp-lbl">Topics done</span></div>
            <div className="stat-pill"><span className="sp-val">{totalNotes}</span><span className="sp-lbl">Notes saved</span></div>
          </div>
        </div>

        {error && (
          <div className="db-error">{error}<button onClick={() => setError(null)}>×</button></div>
        )}

        {loading ? <div className="db-loading"><div className="db-spinner" /></div> : (
          <>
            {/* ── GOALS TAB ── */}
            {tab === 'goals' && (
              <div className="tab-content">
                {/* Progress bar */}
                <div className="prog-card">
                  <div className="prog-row">
                    <span className="prog-label">Topic Progress</span>
                    <span className="prog-pct">{progress}%</span>
                  </div>
                  <div className="prog-track"><div className="prog-fill" style={{ width: `${progress}%` }} /></div>
                </div>

                {/* Focus chips */}
                {topics.filter(t => t.is_focus_today && !t.is_completed).length > 0 && (
                  <div className="focus-box">
                    <p className="focus-heading">Today's focus</p>
                    <div className="focus-chips">
                      {topics.filter(t => t.is_focus_today && !t.is_completed).map(t => (
                        <span key={t.id} className="focus-chip">📌 {t.title}</span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Add goal */}
                <div className="add-row">
                  <input className="db-input" placeholder="Add a goal for today..." value={newGoal}
                    onChange={e => setNewGoal(e.target.value)} onKeyDown={e => e.key === 'Enter' && addGoal()} />
                  <button className="db-btn-primary" onClick={addGoal} disabled={!newGoal.trim()}>+ Add</button>
                </div>

                {/* Goals list */}
                {goals.length === 0 ? (
                  <div className="empty-box">No goals yet. Add what you want to achieve today!</div>
                ) : (
                  <ul className="goal-list">
                    {goals.map(goal => (
                      <li key={goal.id} className={`goal-item ${goal.is_completed ? 'goal-done' : ''}`}>
                        <button className={`goal-check ${goal.is_completed ? 'goal-check-done' : ''}`} onClick={() => toggleGoal(goal)}>
                          {goal.is_completed ? '✓' : ''}
                        </button>
                        <span className="goal-text">{goal.text}</span>
                        <button className="goal-del" onClick={() => deleteGoal(goal.id)}>✕</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* ── TOPICS TAB ── */}
            {tab === 'topics' && (
              <div className="tab-content">
                <div className="add-row">
                  <input className="db-input" placeholder="Add a new topic or subject..." value={newTopic}
                    onChange={e => setNewTopic(e.target.value)} onKeyDown={e => e.key === 'Enter' && addTopic()} />
                  <button className="db-btn-primary" onClick={addTopic} disabled={!newTopic.trim()}>+ Add Topic</button>
                </div>

                {topics.length === 0 ? (
                  <div className="empty-box">No topics yet. Add your first study subject above!</div>
                ) : (
                  <div className="topic-list">
                    {topics.map(topic => (
                      <div key={topic.id} className={`topic-card ${topic.is_completed ? 'topic-done' : ''}`}>
                        <div className="topic-row">
                          <div className="topic-left">
                            <button className={`t-check ${topic.is_completed ? 't-check-done' : ''}`}
                              onClick={() => toggleComplete(topic)}>{topic.is_completed ? '✓' : ''}</button>
                            <span className="topic-title">{topic.title}</span>
                            {topic.notes.length > 0 && <span className="note-badge">{topic.notes.length}</span>}
                          </div>
                          <div className="topic-btns">
                            <button className={`t-btn ${topic.is_focus_today ? 't-btn-focus' : ''}`} onClick={() => toggleFocus(topic)}>
                              {topic.is_focus_today ? '📌 Focused' : '📌 Focus'}
                            </button>
                            <button className="t-btn" onClick={() => setExpandedTopic(expandedTopic === topic.id ? null : topic.id)}>
                              📝 Notes
                            </button>
                            <button className="t-btn t-btn-del" onClick={() => deleteTopic(topic.id)}>✕</button>
                          </div>
                        </div>

                        {expandedTopic === topic.id && (
                          <div className="notes-panel">
                            <div className="notes-panel-top">
                              {apiKey && (
                                <button className="ai-gen-btn" onClick={() => generateNotes(topic)}
                                  disabled={genLoading === topic.id}>
                                  {genLoading === topic.id ? '✨ Generating...' : '✨ Generate with AI'}
                                </button>
                              )}
                            </div>
                            {topic.notes.length === 0
                              ? <p className="notes-empty">No notes yet. Write one or generate with AI.</p>
                              : <ul className="notes-list">
                                  {topic.notes.map(note => (
                                    <li key={note.id} className="note-item">
                                      <span>{note.content}</span>
                                      <button className="note-del" onClick={() => deleteNote(topic.id, note.id)}>✕</button>
                                    </li>
                                  ))}
                                </ul>
                            }
                            <div className="add-row add-note-row">
                              <input className="db-input" placeholder="Write a note..."
                                value={newNote[topic.id] ?? ''}
                                onChange={e => setNewNote(prev => ({ ...prev, [topic.id]: e.target.value }))}
                                onKeyDown={e => e.key === 'Enter' && addNote(topic.id)} />
                              <button className="db-btn-secondary" onClick={() => addNote(topic.id)}
                                disabled={!newNote[topic.id]?.trim()}>Add</button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── AI TAB ── */}
            {tab === 'ai' && (
              <div className="tab-content">
                <div className="ai-card">
                  <p className="ai-hint">Ask any study question and get an instant AI-powered answer.</p>
                  <div className="add-row">
                    <input className="db-input" placeholder="e.g. Explain Newton's laws of motion..."
                      value={aiQ} onChange={e => setAiQ(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && askAI()} />
                    <button className="db-btn-ai" onClick={askAI} disabled={aiLoading || !aiQ.trim()}>
                      {aiLoading ? 'Thinking...' : 'Ask →'}
                    </button>
                  </div>
                  {aiLoading && <div className="ai-dots"><span /><span /><span /></div>}
                  {aiError && <div className="db-error" style={{marginTop:12}}>{aiError}<button onClick={() => setAiError(null)}>×</button></div>}
                  {aiResp && !aiLoading && (
                    <div className="ai-resp">
                      <div className="ai-resp-icon">🤖</div>
                      <p>{aiResp}</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}
