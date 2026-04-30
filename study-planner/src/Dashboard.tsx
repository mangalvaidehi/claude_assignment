import { useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabaseClient.ts'

interface Note      { id: string; topic_id: string; content: string; created_at: string }
interface Topic     { id: string; title: string; is_completed: boolean; is_focus_today: boolean; created_at: string; notes: Note[] }
interface Goal      { id: string; text: string; is_completed: boolean; date: string }
interface Flashcard { question: string; answer: string }
interface QuizQ     { question: string; options: string[]; correct: number; picked?: number }

type Tab = 'goals' | 'topics' | 'ai' | 'timer' | 'flashcards' | 'stats'
interface Props { session: Session }

export default function Dashboard({ session }: Props) {
  const [tab, setTab]           = useState<Tab>('goals')
  const [topics, setTopics]     = useState<Topic[]>([])
  const [goals, setGoals]       = useState<Goal[]>([])
  const [newTopic, setNewTopic] = useState('')
  const [newGoal, setNewGoal]   = useState('')
  const [expandedTopic, setExpandedTopic] = useState<string | null>(null)
  const [newNote, setNewNote]   = useState<Record<string, string>>({})
  const [search, setSearch]     = useState('')
  const [loading, setLoading]   = useState(true)
  const [error, setError]       = useState<string | null>(null)
  const [apiKey]                = useState(() => import.meta.env.VITE_GROQ_API_KEY || localStorage.getItem('groq_api_key') || '')

  // AI chat
  const [aiQ, setAiQ]           = useState('')
  const [aiResp, setAiResp]     = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError]   = useState<string | null>(null)

  // AI generation
  const [genLoading, setGenLoading]   = useState<string | null>(null)
  const [quizData, setQuizData]       = useState<Record<string, QuizQ[]>>({})
  const [quizLoading, setQuizLoading] = useState<string | null>(null)

  // Timer
  const [timerMode, setTimerMode]     = useState<'work' | 'break'>('work')
  const [timeLeft, setTimeLeft]       = useState(25 * 60)
  const [timerRunning, setTimerRunning] = useState(false)
  const [workMins, setWorkMins]       = useState(25)
  const [breakMins, setBreakMins]     = useState(5)
  const [sessions, setSessions]       = useState(() => {
    const d = new Date().toISOString().split('T')[0]
    return localStorage.getItem('pomo_date') === d ? parseInt(localStorage.getItem('pomo_sessions') || '0') : 0
  })
  const timerRef = useRef({ mode: timerMode, workMins, breakMins })
  timerRef.current = { mode: timerMode, workMins, breakMins }

  // Flashcards
  const [flashSubject, setFlashSubject] = useState('')
  const [flashcards, setFlashcards]     = useState<Flashcard[]>([])
  const [flashIdx, setFlashIdx]         = useState(0)
  const [flashFlipped, setFlashFlipped] = useState(false)
  const [flashLoading, setFlashLoading] = useState(false)
  const [flashError, setFlashError]     = useState<string | null>(null)

  // Streak
  const [streak, setStreak] = useState(0)

  const today = new Date().toISOString().split('T')[0]

  useEffect(() => { fetchAll(); setStreak(getStreak()) }, [])

  useEffect(() => {
    if (!timerRunning) return
    const id = setInterval(() => setTimeLeft(t => t - 1), 1000)
    return () => clearInterval(id)
  }, [timerRunning])

  useEffect(() => {
    if (timeLeft > 0) return
    setTimerRunning(false)
    const { mode, workMins: wm, breakMins: bm } = timerRef.current
    if (mode === 'work') {
      setSessions(s => {
        const n = s + 1
        localStorage.setItem('pomo_date', today)
        localStorage.setItem('pomo_sessions', String(n))
        return n
      })
      setTimerMode('break')
      setTimeLeft(bm * 60)
    } else {
      setTimerMode('work')
      setTimeLeft(wm * 60)
    }
  }, [timeLeft])

  function getStreak(): number {
    const lastDate = localStorage.getItem('study_streak_date')
    const count    = parseInt(localStorage.getItem('study_streak_count') || '0')
    if (!lastDate) {
      localStorage.setItem('study_streak_date', today)
      localStorage.setItem('study_streak_count', '1')
      return 1
    }
    if (lastDate === today) return count || 1
    const prev = new Date(); prev.setDate(prev.getDate() - 1)
    if (lastDate === prev.toISOString().split('T')[0]) {
      const n = count + 1
      localStorage.setItem('study_streak_date', today)
      localStorage.setItem('study_streak_count', String(n))
      return n
    }
    localStorage.setItem('study_streak_date', today)
    localStorage.setItem('study_streak_count', '1')
    return 1
  }

  async function fetchAll() {
    setLoading(true)
    const [{ data: t, error: te }, { data: g, error: ge }] = await Promise.all([
      supabase.from('topics').select('*, notes(*)').order('created_at', { ascending: true }),
      supabase.from('goals').select('*').eq('date', today).order('created_at', { ascending: true }),
    ])
    if (te) setError(te.message); else setTopics((t as Topic[]) ?? [])
    if (ge) setError(ge.message); else setGoals((g as Goal[]) ?? [])
    setLoading(false)
  }

  async function addGoal() {
    if (!newGoal.trim()) return
    const { data, error } = await supabase.from('goals')
      .insert([{ text: newGoal.trim(), user_id: session.user.id, date: today, is_completed: false }])
      .select().single()
    if (error) { setError(error.message); return }
    setGoals(prev => [...prev, data as Goal]); setNewGoal('')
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

  async function addTopic() {
    if (!newTopic.trim()) return
    const { data, error } = await supabase.from('topics')
      .insert([{ title: newTopic.trim(), user_id: session.user.id, is_completed: false, is_focus_today: false }])
      .select('*, notes(*)').single()
    if (error) { setError(error.message); return }
    setTopics(prev => [...prev, data as Topic]); setNewTopic('')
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

  function exportNotes(topic: Topic) {
    const txt = `${topic.title}\n${'─'.repeat(40)}\n\n` +
      topic.notes.map((n, i) => `${i + 1}. ${n.content}`).join('\n\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' }))
    a.download = `${topic.title.replace(/\s+/g, '_')}_notes.txt`
    a.click()
  }

  async function callGroq(systemPrompt: string, userPrompt: string) {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }]
      })
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data?.error?.message ?? 'AI request failed')
    return data?.choices?.[0]?.message?.content ?? ''
  }

  async function generateNotes(topic: Topic) {
    if (!apiKey) return
    setGenLoading(topic.id)
    try {
      const text = await callGroq(
        'Generate exactly 5 concise study notes as a numbered list. Each note is one clear sentence. No extra text.',
        `Generate 5 key study notes for: "${topic.title}"`
      )
      const lines = text.split('\n').map((l: string) => l.replace(/^\d+\.\s*/, '').trim()).filter((l: string) => l.length > 0)
      for (const content of lines) {
        const { data: nd, error: ne } = await supabase.from('notes')
          .insert([{ topic_id: topic.id, content, user_id: session.user.id }]).select().single()
        if (!ne && nd) setTopics(prev => prev.map(t => t.id === topic.id ? { ...t, notes: [...t.notes, nd as Note] } : t))
      }
    } catch (e: unknown) { setError(e instanceof Error ? e.message : 'Failed to generate notes.') }
    setGenLoading(null)
  }

  async function generateQuiz(topic: Topic) {
    if (!apiKey) return
    setQuizLoading(topic.id)
    try {
      const notesCtx = topic.notes.map(n => n.content).join('. ')
      const text = await callGroq(
        'Generate 4 multiple choice questions as a JSON array: [{"question":"...","options":["A","B","C","D"],"correct":0}]. correct is the 0-based index of the right answer. Output only the JSON array.',
        `Create a quiz for "${topic.title}"${notesCtx ? `. Key points: ${notesCtx}` : ''}`
      )
      const match = text.match(/\[[\s\S]*\]/)
      if (match) setQuizData(prev => ({ ...prev, [topic.id]: JSON.parse(match[0]) }))
    } catch (e: unknown) { setError(e instanceof Error ? e.message : 'Failed to generate quiz.') }
    setQuizLoading(null)
  }

  async function askAI() {
    if (!aiQ.trim() || !apiKey) return
    setAiLoading(true); setAiResp(''); setAiError(null)
    try {
      const text = await callGroq('You are a helpful study assistant. Give clear, concise explanations.', aiQ)
      setAiResp(text)
    } catch (e: unknown) { setAiError(e instanceof Error ? e.message : 'Network error.') }
    setAiLoading(false)
  }

  async function generateFlashcards() {
    if (!flashSubject.trim() || !apiKey) return
    setFlashLoading(true); setFlashError(null); setFlashcards([]); setFlashIdx(0); setFlashFlipped(false)
    try {
      const text = await callGroq(
        'Generate 6 flashcards as a JSON array: [{"question":"...","answer":"..."}]. Each question is short; each answer is 1-2 sentences. Output only the JSON array.',
        `Create flashcards for: "${flashSubject}"`
      )
      const match = text.match(/\[[\s\S]*\]/)
      if (match) setFlashcards(JSON.parse(match[0]))
      else setFlashError('Could not parse flashcards. Try again.')
    } catch (e: unknown) { setFlashError(e instanceof Error ? e.message : 'Failed to generate flashcards.') }
    setFlashLoading(false)
  }

  const total      = topics.length
  const completed  = topics.filter(t => t.is_completed).length
  const progress   = total === 0 ? 0 : Math.round((completed / total) * 100)
  const doneGoals  = goals.filter(g => g.is_completed).length
  const totalNotes = topics.reduce((s, t) => s + t.notes.length, 0)
  const todayLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  const filteredTopics = topics.filter(t =>
    !search || t.title.toLowerCase().includes(search.toLowerCase()) ||
    t.notes.some(n => n.content.toLowerCase().includes(search.toLowerCase()))
  )

  const radius    = 80
  const circ      = 2 * Math.PI * radius
  const totalSecs = timerMode === 'work' ? workMins * 60 : breakMins * 60
  const timerPct  = timeLeft / totalSecs
  const mins      = String(Math.floor(timeLeft / 60)).padStart(2, '0')
  const secs      = String(timeLeft % 60).padStart(2, '0')

  function resetTimer() { setTimerRunning(false); setTimerMode('work'); setTimeLeft(workMins * 60) }

  const TABS: [Tab, string, string][] = [
    ['goals','🎯','Daily Goals'], ['topics','📖','Study Topics'], ['ai','🤖','Ask AI'],
    ['timer','⏱️','Pomodoro'], ['flashcards','🃏','Flashcards'], ['stats','📊','Stats'],
  ]

  const PAGE_TITLE: Record<Tab, string> = {
    goals: '🎯 Daily Goals', topics: '📖 Study Topics', ai: '🤖 Ask AI',
    timer: '⏱️ Pomodoro Timer', flashcards: '🃏 Flashcards', stats: '📊 Stats',
  }

  return (
    <div className="db">
      <aside className="sidebar">
        <div className="sb-logo">📚 StudyAI</div>
        <nav className="sb-nav">
          {TABS.map(([t, icon, label]) => (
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

      <main className="db-main">
        <div className="db-topbar">
          <div>
            <h1 className="db-page-title">{PAGE_TITLE[tab]}</h1>
            {tab === 'goals' && <p className="db-date">{todayLabel}</p>}
          </div>
          <div className="db-stats">
            <div className="stat-pill"><span className="sp-val">🔥 {streak}</span><span className="sp-lbl">Day streak</span></div>
            <div className="stat-pill"><span className="sp-val">{doneGoals}/{goals.length}</span><span className="sp-lbl">Goals today</span></div>
            <div className="stat-pill"><span className="sp-val">{completed}/{total}</span><span className="sp-lbl">Topics done</span></div>
            <div className="stat-pill"><span className="sp-val">{totalNotes}</span><span className="sp-lbl">Notes</span></div>
          </div>
        </div>

        {error && <div className="db-error">{error}<button onClick={() => setError(null)}>×</button></div>}

        {loading ? <div className="db-loading"><div className="db-spinner" /></div> : (<>

          {/* ── GOALS ── */}
          {tab === 'goals' && (
            <div className="tab-content">
              <div className="prog-card">
                <div className="prog-row"><span className="prog-label">Topic Progress</span><span className="prog-pct">{progress}%</span></div>
                <div className="prog-track"><div className="prog-fill" style={{ width: `${progress}%` }} /></div>
              </div>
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
              <div className="add-row">
                <input className="db-input" placeholder="Add a goal for today..." value={newGoal}
                  onChange={e => setNewGoal(e.target.value)} onKeyDown={e => e.key === 'Enter' && addGoal()} />
                <button className="db-btn-primary" onClick={addGoal} disabled={!newGoal.trim()}>+ Add</button>
              </div>
              {goals.length === 0 ? <div className="empty-box">No goals yet. Add what you want to achieve today!</div> : (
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

          {/* ── TOPICS ── */}
          {tab === 'topics' && (
            <div className="tab-content">
              <div className="add-row">
                <input className="db-input" placeholder="Add a new topic or subject..." value={newTopic}
                  onChange={e => setNewTopic(e.target.value)} onKeyDown={e => e.key === 'Enter' && addTopic()} />
                <button className="db-btn-primary" onClick={addTopic} disabled={!newTopic.trim()}>+ Add Topic</button>
              </div>
              <input className="db-input" placeholder="🔍 Search topics and notes..." value={search}
                onChange={e => setSearch(e.target.value)} />
              {filteredTopics.length === 0 ? (
                <div className="empty-box">{search ? 'No results found.' : 'No topics yet. Add your first study subject above!'}</div>
              ) : (
                <div className="topic-list">
                  {filteredTopics.map(topic => (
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
                            {apiKey && (<>
                              <button className="ai-gen-btn" onClick={() => generateNotes(topic)} disabled={genLoading === topic.id}>
                                {genLoading === topic.id ? '✨ Generating...' : '✨ AI Notes'}
                              </button>
                              <button className="ai-gen-btn" onClick={() => generateQuiz(topic)} disabled={quizLoading === topic.id}>
                                {quizLoading === topic.id ? '🧠 Generating...' : '🧠 Quiz Me'}
                              </button>
                            </>)}
                            {topic.notes.length > 0 && (
                              <button className="ai-gen-btn export-btn" onClick={() => exportNotes(topic)}>⬇️ Export</button>
                            )}
                          </div>

                          {quizData[topic.id]?.length > 0 && (
                            <div className="quiz-section">
                              <div className="quiz-header">
                                <p className="quiz-heading">Quiz — {topic.title}</p>
                                <button className="ai-gen-btn" onClick={() => setQuizData(prev => ({ ...prev, [topic.id]: [] }))}>Close</button>
                              </div>
                              {quizData[topic.id].map((q, qi) => (
                                <div key={qi} className="quiz-card">
                                  <p className="quiz-q">{qi + 1}. {q.question}</p>
                                  <div className="quiz-opts">
                                    {q.options.map((opt, oi) => {
                                      let cls = 'quiz-opt'
                                      if (q.picked !== undefined) {
                                        if (oi === q.correct) cls += ' quiz-opt-correct'
                                        else if (oi === q.picked) cls += ' quiz-opt-wrong'
                                      }
                                      return (
                                        <button key={oi} className={cls} disabled={q.picked !== undefined}
                                          onClick={() => setQuizData(prev => ({
                                            ...prev,
                                            [topic.id]: prev[topic.id].map((qq, ii) => ii === qi ? { ...qq, picked: oi } : qq)
                                          }))}>
                                          {String.fromCharCode(65 + oi)}. {opt}
                                        </button>
                                      )
                                    })}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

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

          {/* ── ASK AI ── */}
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
                  <div className="ai-resp"><div className="ai-resp-icon">🤖</div><p>{aiResp}</p></div>
                )}
              </div>
            </div>
          )}

          {/* ── TIMER ── */}
          {tab === 'timer' && (
            <div className="tab-content">
              <div className="timer-card">
                <div className={`timer-mode-badge ${timerMode === 'work' ? 'tm-work' : 'tm-break'}`}>
                  {timerMode === 'work' ? '🎯 Focus Time' : '☕ Break Time'}
                </div>
                <div className="timer-ring-wrap">
                  <svg width="220" height="220" viewBox="0 0 220 220">
                    <circle cx="110" cy="110" r={radius} fill="none" stroke="var(--border)" strokeWidth="10" />
                    <circle cx="110" cy="110" r={radius} fill="none"
                      stroke={timerMode === 'work' ? 'var(--accent)' : 'var(--cyan)'}
                      strokeWidth="10"
                      strokeDasharray={`${circ * timerPct} ${circ}`}
                      strokeLinecap="round"
                      transform="rotate(-90 110 110)"
                      style={{ transition: 'stroke-dasharray 1s linear' }} />
                  </svg>
                  <div className="timer-overlay">
                    <span className="timer-display">{mins}:{secs}</span>
                    <span className="timer-mode-label">{timerMode === 'work' ? 'Focus' : 'Break'}</span>
                  </div>
                </div>
                <div className="timer-btns">
                  <button className="t-btn" onClick={resetTimer}>↺ Reset</button>
                  <button className={timerRunning ? 'db-btn-pause timer-main-btn' : 'db-btn-primary timer-main-btn'}
                    onClick={() => setTimerRunning(prev => !prev)}>
                    {timerRunning ? '⏸ Pause' : '▶ Start'}
                  </button>
                  <button className="t-btn" onClick={() => {
                    const nextMode = timerMode === 'work' ? 'break' : 'work'
                    setTimerMode(nextMode); setTimerRunning(false)
                    setTimeLeft(nextMode === 'work' ? workMins * 60 : breakMins * 60)
                  }}>Skip →</button>
                </div>
                <div className="session-count">
                  {Array.from({ length: Math.max(sessions, 4) }).map((_, i) => (
                    <div key={i} className={`session-dot ${i < sessions ? 'session-dot-done' : ''}`} />
                  ))}
                  <span className="session-label">{sessions} session{sessions !== 1 ? 's' : ''} today</span>
                </div>
                <div className="timer-settings">
                  <label className="timer-setting">Focus:
                    <input type="number" min={1} max={60} value={workMins} className="timer-num-input"
                      onChange={e => { const v = +e.target.value; setWorkMins(v); if (!timerRunning && timerMode === 'work') setTimeLeft(v * 60) }} /> min
                  </label>
                  <label className="timer-setting">Break:
                    <input type="number" min={1} max={30} value={breakMins} className="timer-num-input"
                      onChange={e => { const v = +e.target.value; setBreakMins(v); if (!timerRunning && timerMode === 'break') setTimeLeft(v * 60) }} /> min
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* ── FLASHCARDS ── */}
          {tab === 'flashcards' && (
            <div className="tab-content">
              <div className="add-row">
                <input className="db-input" placeholder="Enter a topic e.g. Photosynthesis, World War 2..."
                  value={flashSubject} onChange={e => setFlashSubject(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && generateFlashcards()} />
                <button className="db-btn-ai" onClick={generateFlashcards} disabled={flashLoading || !flashSubject.trim()}>
                  {flashLoading ? '✨ Generating...' : '✨ Generate'}
                </button>
              </div>
              {flashError && <div className="db-error">{flashError}<button onClick={() => setFlashError(null)}>×</button></div>}
              {flashcards.length > 0 && (<>
                <p className="flash-progress">Card {flashIdx + 1} of {flashcards.length}</p>
                <div className={`flash-card ${flashFlipped ? 'flash-flipped' : ''}`} onClick={() => setFlashFlipped(f => !f)}>
                  <div className="flash-inner">
                    <div className="flash-front">
                      <span className="flash-label">Question</span>
                      <p className="flash-text">{flashcards[flashIdx].question}</p>
                      <span className="flash-hint">Tap to reveal answer</span>
                    </div>
                    <div className="flash-back">
                      <span className="flash-label">Answer</span>
                      <p className="flash-text">{flashcards[flashIdx].answer}</p>
                    </div>
                  </div>
                </div>
                <div className="flash-nav">
                  <button className="t-btn" disabled={flashIdx === 0}
                    onClick={() => { setFlashIdx(i => i - 1); setFlashFlipped(false) }}>← Prev</button>
                  <div className="flash-dots">
                    {flashcards.map((_, i) => (
                      <div key={i} className={`flash-dot ${i === flashIdx ? 'flash-dot-active' : ''}`}
                        onClick={() => { setFlashIdx(i); setFlashFlipped(false) }} />
                    ))}
                  </div>
                  <button className="t-btn" disabled={flashIdx === flashcards.length - 1}
                    onClick={() => { setFlashIdx(i => i + 1); setFlashFlipped(false) }}>Next →</button>
                </div>
              </>)}
              {!flashLoading && flashcards.length === 0 && !flashError && (
                <div className="empty-box">Enter any topic above and click Generate to create AI flashcards.</div>
              )}
            </div>
          )}

          {/* ── STATS ── */}
          {tab === 'stats' && (
            <div className="tab-content">
              <div className="stats-grid">
                {[
                  { icon: '🔥', val: streak, label: 'Day Streak', sub: streak > 1 ? `${streak} days in a row!` : 'Start your streak today' },
                  { icon: '🎯', val: `${doneGoals}/${goals.length}`, label: 'Goals Today', sub: goals.length === 0 ? 'No goals yet' : doneGoals === goals.length ? 'All done! 🎉' : `${goals.length - doneGoals} remaining` },
                  { icon: '📖', val: `${completed}/${total}`, label: 'Topics Completed', sub: `${progress}% complete` },
                  { icon: '📝', val: totalNotes, label: 'Notes Saved', sub: `Across ${total} topic${total !== 1 ? 's' : ''}` },
                  { icon: '⏱️', val: sessions, label: 'Pomodoro Sessions', sub: 'Today' },
                  { icon: '📌', val: topics.filter(t => t.is_focus_today).length, label: 'Focus Topics', sub: 'Marked for today' },
                ].map(s => (
                  <div key={s.label} className="stats-card">
                    <div className="sc-icon">{s.icon}</div>
                    <div className="sc-val">{s.val}</div>
                    <div className="sc-label">{s.label}</div>
                    <div className="sc-sub">{s.sub}</div>
                  </div>
                ))}
              </div>
              <div className="prog-card">
                <div className="prog-row"><span className="prog-label">Topic Progress</span><span className="prog-pct">{progress}%</span></div>
                <div className="prog-track"><div className="prog-fill" style={{ width: `${progress}%` }} /></div>
              </div>
              <div className="prog-card">
                <div className="prog-row">
                  <span className="prog-label">Today's Goals</span>
                  <span className="prog-pct">{goals.length === 0 ? '0' : Math.round((doneGoals / goals.length) * 100)}%</span>
                </div>
                <div className="prog-track">
                  <div className="prog-fill prog-fill-green" style={{ width: `${goals.length === 0 ? 0 : Math.round((doneGoals / goals.length) * 100)}%` }} />
                </div>
              </div>
            </div>
          )}

        </>)}
      </main>
    </div>
  )
}
