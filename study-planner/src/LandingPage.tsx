interface Props {
  onGetStarted: () => void
  onLogin: () => void
}

export default function LandingPage({ onGetStarted, onLogin }: Props) {
  return (
    <div className="land">
      {/* Navbar */}
      <nav className="land-nav">
        <div className="land-logo">📚 StudyAI</div>
        <div className="land-nav-right">
          <button className="btn-ghost" onClick={onLogin}>Log in</button>
          <button className="btn-cta" onClick={onGetStarted}>Get started free →</button>
        </div>
      </nav>

      {/* Hero */}
      <section className="hero">
        <div className="hero-badge">✦ AI-Powered Study Assistant</div>
        <h1 className="hero-title">
          Study Smarter.<br />
          <span className="hero-gradient">Not Harder.</span>
        </h1>
        <p className="hero-sub">
          Set daily goals, organise notes by subject, and get instant AI explanations —
          all in one focused dashboard built for serious students.
        </p>
        <div className="hero-btns">
          <button className="btn-cta btn-cta-lg" onClick={onGetStarted}>Start for free →</button>
          <button className="btn-ghost btn-ghost-lg" onClick={onLogin}>Already have an account</button>
        </div>
        <div className="hero-stats">
          <div className="hero-stat"><span className="stat-num">100%</span><span className="stat-label">AI-personalised</span></div>
          <div className="hero-divider" />
          <div className="hero-stat"><span className="stat-num">Free</span><span className="stat-label">No credit card</span></div>
          <div className="hero-divider" />
          <div className="hero-stat"><span className="stat-num">∞</span><span className="stat-label">Topics & notes</span></div>
        </div>
      </section>

      {/* Features */}
      <section className="features">
        <p className="section-eyebrow">FEATURES</p>
        <h2 className="section-title">Everything you need to stay on track</h2>
        <div className="features-grid">
          {[
            { icon: '🎯', title: 'Daily Goals', desc: 'Set what you want to achieve today. Check them off as you go and build a study streak.' },
            { icon: '📖', title: 'Subject Notes', desc: 'Organise notes by topic. Expand any subject to read, add, or delete notes instantly.' },
            { icon: '🤖', title: 'Ask AI Anything', desc: 'Stuck on a concept? Ask the AI and get a clear explanation in seconds using Groq.' },
            { icon: '✨', title: 'AI-Generated Notes', desc: 'Let AI generate 5 key study notes for any topic with one click.' },
            { icon: '📊', title: 'Progress Tracking', desc: 'See your overall completion percentage and how many topics you have left.' },
            { icon: '🔒', title: 'Private & Secure', desc: 'Your notes are stored securely in Supabase. Only you can see your data.' },
          ].map(f => (
            <div className="feature-card" key={f.title}>
              <div className="feature-icon">{f.icon}</div>
              <h3 className="feature-title">{f.title}</h3>
              <p className="feature-desc">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="how">
        <p className="section-eyebrow">HOW IT WORKS</p>
        <h2 className="section-title">Three steps to better studying</h2>
        <div className="steps">
          {[
            { n: '01', title: 'Create your account', desc: 'Sign up free — no credit card needed. Your dashboard is ready instantly.' },
            { n: '02', title: 'Add topics & set goals', desc: 'Add your study subjects, write or generate notes, and set your goals for the day.' },
            { n: '03', title: 'Learn with AI', desc: 'Ask questions, get explanations, track your progress, and mark topics complete.' },
          ].map(s => (
            <div className="step" key={s.n}>
              <div className="step-num">{s.n}</div>
              <h3 className="step-title">{s.title}</h3>
              <p className="step-desc">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="cta-section">
        <div className="cta-card">
          <h2 className="cta-title">Ready to study smarter?</h2>
          <p className="cta-sub">Join students already using StudyAI to ace their exams.</p>
          <button className="btn-cta btn-cta-lg" onClick={onGetStarted}>Get started for free →</button>
        </div>
      </section>

      {/* Footer */}
      <footer className="land-footer">
        <span className="land-logo">📚 StudyAI</span>
        <span className="footer-copy">Built with React, Supabase & Groq AI</span>
      </footer>
    </div>
  )
}
