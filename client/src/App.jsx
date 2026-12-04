import { useEffect, useRef, useState } from 'react';
import './dashboard.css';
import pencilFlight from './assets/flying-pencil-kids-transparent.webp';
import pencilFlightLight from './assets/flying-pencil-kids-light.webp';
import olympiaBeeLogo from './assets/logo.png';


const API = import.meta.env.DEV ? '/api' : 'https://olympiabee.onrender.com/api';
const LETTERS = ['A', 'B', 'C', 'D'];
const CLASS_LOAD_MAX_ATTEMPTS = 3;
const HEADER_IDLE_REVEAL_MS = 2200;
const RAINBOW_HOVER_SELECTOR = '.auth-layout, .content, .landing-card, .guest-selection, .guest-page .question-card, .guest-page .result-card';
const CONFETTI_COLORS = ['#e85d4a', '#f4c542', '#4b9fe1', '#49b583', '#cf4e88', '#8e6bd1', '#f18b3b'];

function ConfettiCelebration() {
  return <div className="confetti-celebration" aria-hidden="true">
    {Array.from({ length: 64 }, (_, index) => <span key={index} className="confetti-piece" style={{
      left: `${(index * 37 + 7) % 100}%`,
      width: `${5 + (index * 3) % 6}px`,
      height: `${8 + (index * 7) % 7}px`,
      backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
      borderRadius: index % 4 === 0 ? '50%' : '2px',
      animationDelay: `${(index % 8) * 0.07}s`,
      animationDuration: `${3.2 + (index % 6) * 0.2}s`,
      '--confetti-drift': `${(index * 31) % 161 - 80}px`,
      '--confetti-spin': `${360 + (index * 71) % 720}deg`
    }} />)}
  </div>;
}

async function request(path, options = {}) {
  const token = localStorage.getItem('examly_token');
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Something went wrong.');
    error.status = response.status;
    throw error;
  }
  return data;
}

function ThemeToggle({ theme, onToggle }) {
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  return <button className="theme-toggle" type="button" onClick={onToggle} aria-label={`Switch to ${nextTheme} theme`} title={`Switch to ${nextTheme} theme`}>
    <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
    <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
  </button>;
}

function BrandLogo() {
  return <div className="logo brand-logo"><img src={olympiaBeeLogo} alt="" /><span>OlympiaBee</span></div>;
}

function useHeaderScrolled() {
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);
  const previousScrollY = useRef(0);

  useEffect(() => {
    let idleTimer;
    const revealWhenIdle = () => {
      clearTimeout(idleTimer);
      if (window.scrollY > 16) {
        idleTimer = setTimeout(() => setHeaderHidden(false), HEADER_IDLE_REVEAL_MS);
      }
    };
    const updateHeader = () => {
      const currentScrollY = Math.max(0, window.scrollY);
      const scrollDelta = currentScrollY - previousScrollY.current;
      setHeaderScrolled(current => currentScrollY > (current ? 4 : 16));
      if (currentScrollY <= 16) setHeaderHidden(false);
      else if (scrollDelta > 6) setHeaderHidden(true);
      else if (scrollDelta < -6) setHeaderHidden(false);
      revealWhenIdle();
      previousScrollY.current = currentScrollY;
    };
    previousScrollY.current = window.scrollY;
    updateHeader();
    window.addEventListener('scroll', updateHeader, { passive: true });
    window.addEventListener('pointermove', revealWhenIdle, { passive: true });
    window.addEventListener('pointerdown', revealWhenIdle, { passive: true });
    window.addEventListener('touchstart', revealWhenIdle, { passive: true });
    window.addEventListener('keydown', revealWhenIdle);
    return () => {
      clearTimeout(idleTimer);
      window.removeEventListener('scroll', updateHeader);
      window.removeEventListener('pointermove', revealWhenIdle);
      window.removeEventListener('pointerdown', revealWhenIdle);
      window.removeEventListener('touchstart', revealWhenIdle);
      window.removeEventListener('keydown', revealWhenIdle);
    };
  }, []);

  return { headerScrolled, headerHidden };
}

function Auth({ onLogin, onBack, theme, onToggleTheme }) {
  const [mode, setMode] = useState('register');
  const [loginMethod, setLoginMethod] = useState('password');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtp, setDemoOtp] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('auth-screen');
    return () => root.classList.remove('auth-screen');
  }, []);

  async function submit(e) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      let data;
      if (mode === 'login' && loginMethod === 'otp') {
        data = await request('/auth/otp/verify', { method: 'POST', body: JSON.stringify({ mobile, otp }) });
      } else {
        data = await request(`/auth/${mode}`, { method: 'POST', body: JSON.stringify({ name, email, mobile, password }) });
      }
      localStorage.setItem('examly_token', data.token);
      onLogin(data.student);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function sendOtp() {
    setError(''); setBusy(true);
    try {
      const data = await request('/auth/otp/send', { method: 'POST', body: JSON.stringify({ mobile }) });
      setOtpSent(true);
      setDemoOtp(data.demoOtp || '');
      setError('');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <div className="auth-page">
    <div className="auth-layout">
      <div className="auth-card">
        <div className="auth-actions">
          <button className="back" onClick={onBack}>← Back to exam selection</button>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
        <BrandLogo />
        <div className="eyebrow">STUDENT PORTAL</div>
        <h1>{mode === 'register' ? 'Create your account.' : 'Welcome back.'}</h1>
        <p className="muted">Sign in to access your examinations and results.</p>
        {mode === 'login' && <div className="auth-tabs">
          <button type="button" className={loginMethod === 'password' ? 'active' : ''} onClick={() => { setLoginMethod('password'); setError(''); }}>Password</button>
          <button type="button" className={loginMethod === 'otp' ? 'active' : ''} onClick={() => { setLoginMethod('otp'); setError(''); }}>Mobile OTP</button>
        </div>}
        <form onSubmit={submit}>
          {mode === 'register' && <label>Full name<input required value={name} onChange={e => setName(e.target.value)} placeholder="Your name" /></label>}
          {(mode === 'register' || loginMethod === 'password') && <label>Email address<input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>}
          {(mode === 'register' || loginMethod === 'otp') && <label>Mobile number<input required type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength="10" value={mobile} onChange={e => { setMobile(e.target.value.replace(/\D/g, '')); setOtpSent(false); setDemoOtp(''); }} placeholder="10-digit mobile number" /></label>}
          {mode === 'register' && <label>Password<input required minLength="6" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" /></label>}
          {mode === 'login' && loginMethod === 'password' && <label>Password<input required type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Your password" /></label>}
          {mode === 'login' && loginMethod === 'otp' && <>
            <button type="button" className="secondary full" disabled={busy || mobile.length !== 10} onClick={sendOtp}>{otpSent ? 'Resend OTP' : 'Send OTP'}</button>
            {demoOtp && <div className="otp-demo">Development OTP: <strong>{demoOtp}</strong></div>}
            {otpSent && <label>Enter OTP<input required type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength="6" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ''))} placeholder="6-digit OTP" /></label>}
          </>}
          {error && <div className="error">{error}</div>}
          {!(mode === 'login' && loginMethod === 'otp') && <button className="primary full" disabled={busy}>{busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Login'}</button>}
          {mode === 'login' && loginMethod === 'otp' && <button className="primary full" disabled={busy || !otpSent} onClick={submit}>{busy ? 'Please wait…' : 'Verify & Login'}</button>}
        </form>
        <p className="switch">{mode === 'register' ? 'Already registered?' : 'New student?'} <button onClick={() => { setMode(mode === 'register' ? 'login' : 'register'); setError(''); setOtpSent(false); setDemoOtp(''); }}>{mode === 'register' ? 'Login' : 'Register'}</button></p>
      </div>
      <div className="auth-illustration">
        <div className="illustration-frame">
          <img src={theme === 'light' ? pencilFlightLight : pencilFlight} alt="A boy and a girl flying together on a pencil" />
        </div>
      </div>
    </div>
    <footer><span style={{ fontWeight: 'bold' }}>OlympiaBee</span> · STUDENT EXAMINATION PORTAL</footer>
  </div>;
}

function GuestExam({ classes, subjects, theme, onToggleTheme, onBack }) {
  const { headerScrolled, headerHidden } = useHeaderScrolled();
  const [selectedClass, setSelectedClass] = useState(String(classes[0] || ''));
  const [selectedSubject, setSelectedSubject] = useState('');
  const [availableSubjects, setAvailableSubjects] = useState([]);
  const [exam, setExam] = useState([]);
  const [answers, setAnswers] = useState({});
  const [index, setIndex] = useState(0);
  const [view, setView] = useState('selection');
  const [result, setResult] = useState(null);
  const [review, setReview] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!selectedClass) { setAvailableSubjects([]); setSelectedSubject(''); return; }
    setLoading(true); setError('');
    fetch(`${API}/subjects?class=${selectedClass}`)
      .then(response => response.json())
      .then(data => {
        if (data.error) throw new Error(data.error);
        setAvailableSubjects(data.subjects || []);
        setSelectedSubject(current => data.subjects?.some(item => item.subject === current) ? current : '');
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [selectedClass]);

  async function startExam() {
    if (!selectedClass || !selectedSubject) return;
    setLoading(true); setError('');
    try {
      const data = await request(`/public/exam/${encodeURIComponent(selectedSubject)}?class=${selectedClass}`);
      if (!data.questions.length) throw new Error('No questions are available.');
      setExam(data.questions); setAnswers({}); setIndex(0); setResult(null); setReview([]); setView('exam');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function submitExam() {
    setLoading(true); setError('');
    try {
      const data = await request('/public/exam/submit', {
        method: 'POST',
        body: JSON.stringify({
          subject: selectedSubject,
          class: Number(selectedClass),
          answers: exam.map((question, questionIndex) => ({ questionId: question.id, selected: answers[questionIndex] || '' }))
        })
      });
      setResult(data.result); setReview(data.review || []); setView('result');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return <main className="guest-page">
    <header className={`landing-header${headerScrolled ? ' landing-header-scrolled' : ''}${headerHidden ? ' header-hidden' : ''}`}>
      <button type="button" className="guest-back guest-brand" onClick={onBack}><span className="guest-brand-arrow">←</span><img src={olympiaBeeLogo} alt="" /><span>OlympiaBee</span></button>
      <div className="landing-header-actions"><ThemeToggle theme={theme} onToggle={onToggleTheme} /></div>
    </header>
    <section className="guest-content">
      {view === 'selection' && <>
        <div className="eyebrow">NO LOGIN REQUIRED</div>
        <h1>Start a guest exam</h1>
        <p className="muted">Choose a class and subject. You will see the result immediately after submission.</p>
        <div className="guest-selection">
          <label>Class
            <span className="select-control">
              <select value={selectedClass} onChange={event => { setSelectedClass(event.target.value); setSelectedSubject(''); }}>
                <option value="">Select class</option>
                {classes.map(classNumber => <option key={classNumber} value={classNumber}>Class {classNumber}</option>)}
              </select>
              <span className="select-control-arrow" aria-hidden="true" />
            </span>
          </label>
          <label>Subject
            <span className="select-control">
              <select value={selectedSubject} onChange={event => setSelectedSubject(event.target.value)} disabled={loading || !selectedClass}>
                <option value="">Select subject</option>
                {availableSubjects.map(item => <option key={item.subject} value={item.subject}>{item.subject}</option>)}
              </select>
              <span className="select-control-arrow" aria-hidden="true" />
            </span>
          </label>
          {error && <div className="error">{error}</div>}
          <button className="primary full" disabled={!selectedClass || !selectedSubject || loading} onClick={startExam}>
            {loading ? 'Loading…' : 'Start guest exam'}
          </button>
        </div>
      </>}

      {view === 'exam' && exam[index] && <>
        <div className="exam-header">
          <div><div className="eyebrow">{selectedSubject.toUpperCase()} · CLASS {selectedClass}</div><h1>Question {index + 1}<span className="muted"> / {exam.length}</span></h1></div>
        </div>
        <div className="progress"><span style={{ width: `${((index + 1) / exam.length) * 100}%` }} /></div>
        <div className="question-card">
          <div className="question-meta"><span>QUESTION {index + 1}</span><span>{exam[index].marks || 1} mark(s)</span></div>
          <h2>{exam[index].question}</h2>
          <div className="options">{LETTERS.map(letter => <button type="button" key={letter} className={`option ${answers[index] === letter ? 'selected' : ''}`} onClick={() => setAnswers(previous => ({ ...previous, [index]: letter }))}>
            <span className="letter">{letter}</span><span>{exam[index].options[letter]}</span>{answers[index] === letter && <b>✓</b>}
          </button>)}</div>
        </div>
        {error && <div className="error">{error}</div>}
        <div className="exam-controls">
          <button className="secondary" disabled={index === 0} onClick={() => setIndex(value => value - 1)}>← Previous</button>
          <span>{Object.keys(answers).length} of {exam.length} answered</span>
          {index < exam.length - 1
            ? <button className="primary" onClick={() => setIndex(value => value + 1)}>Next →</button>
            : <button className="primary" disabled={loading} onClick={submitExam}>{loading ? 'Checking…' : 'Submit & see result'}</button>}
        </div>
        <div className="question-dots">{exam.map((_, dotIndex) => <button type="button" key={dotIndex} className={`${index === dotIndex ? 'active' : ''} ${answers[dotIndex] ? 'done' : ''}`} onClick={() => setIndex(dotIndex)}>{dotIndex + 1}</button>)}</div>
      </>}

      {view === 'result' && result && <div className="guest-result">
        {result.percentage >= 80 && result.percentage <= 100 && <ConfettiCelebration />}
        <div className="result-icon">✓</div>
        <div className="eyebrow">GUEST EXAM COMPLETE</div>
        <h1>{result.percentage >= 60 ? 'Nice work!' : 'Keep practicing!'}</h1>
        <div className="result-card">
          <div className="grade">{result.grade}</div>
          <div className="score">{result.marksObtained}<span> / {result.totalMarks}</span></div>
          <p className="muted">Marks obtained</p>
          <div className="result-stats"><div><strong>{result.percentage}%</strong><span>Percentage</span></div><div><strong>{result.correct}</strong><span>Correct</span></div><div><strong>{result.attempted}</strong><span>Attempted</span></div></div>
        </div>
        {review.length > 0 && <section className="answer-review">
          <h2>Review incorrect answers</h2>
          {review.map((item, reviewIndex) => <article className="answer-review-item" key={`${reviewIndex}-${item.question}`}>
            <h3>{reviewIndex + 1}. {item.question}</h3>
            <p className="review-your-answer">Your answer: {item.yourAnswer}</p>
            <p className="review-correct-answer">Correct answer: {item.correctAnswer}</p>
          </article>)}
        </section>}
        <div className="guest-result-actions">
          <button className="secondary" onClick={() => { setView('selection'); setExam([]); setAnswers({}); setResult(null); setReview([]); }}>Try another exam</button>
          <button className="primary" onClick={onBack}>Back to portal</button>
        </div>
      </div>}
    </section>
    <footer><span style={{ fontWeight: 'bold' }}>OlympiaBee</span> · STUDENT EXAMINATION PORTAL</footer>
  </main>;
}

function Landing({ classes, selectedClass, onClassChange, subjects, selectedSubject, onSubjectChange, loading, error, classesError, onRetryClasses, onContinue, onGuest, theme, onToggleTheme }) {
  const selectedSubjectInfo = subjects.find(item => item.subject === selectedSubject);
  const { headerScrolled, headerHidden } = useHeaderScrolled();

  return <main className="landing-page">
    <header className={`landing-header${headerScrolled ? ' landing-header-scrolled' : ''}${headerHidden ? ' header-hidden' : ''}`}>
      <BrandLogo />
      <div className="landing-header-actions"><button type="button" className="guest-entry" onClick={onGuest}>Guest exam</button><ThemeToggle theme={theme} onToggle={onToggleTheme} /></div>
    </header>
    <section className="landing-content">
      <div className="landing-copy">
        <div className="eyebrow">LEARN · PRACTICE · EXCEL</div>
        <h1>Your next achievement starts here.</h1>
        <p className="muted">Choose your class and subject to get started with your examination.</p>
        <div className="landing-image-float"><img src={theme === 'light' ? pencilFlightLight : pencilFlight} alt="Students flying together on a pencil" /></div>
      </div>
      <div className="landing-card">
        <div className="eyebrow">START AN EXAM</div>
        <h2>Select your exam</h2>
        <p className="muted">Choose a class and subject. You’ll sign in before entering the exam.</p>
        <label>Class
          <span className="select-control">
            <select value={selectedClass} onChange={e => onClassChange(e.target.value)} disabled={loading || classes.length === 0}>
              <option value="">Select class</option>
              {classes.map(classNumber => <option key={classNumber} value={classNumber}>Class {classNumber}</option>)}
            </select>
            <span className="select-control-arrow" aria-hidden="true" />
          </span>
        </label>
        <label>Subject
          <span className="select-control">
            <select value={selectedSubject} onChange={e => onSubjectChange(e.target.value)} disabled={!selectedClass || subjects.length === 0}>
              <option value="">Select subject</option>
              {subjects.map(item => <option key={item.subject} value={item.subject}>{item.subject}</option>)}
            </select>
            <span className="select-control-arrow" aria-hidden="true" />
          </span>
        </label>
        {error && <div className="error">{error}</div>}
        {classesError && <div className="error" role="alert">{classesError}<button className="secondary retry-button" type="button" onClick={onRetryClasses}>Retry</button></div>}
        {!loading && !classesError && classes.length === 0 && <p className="landing-help">Add a Class column to questions.xlsx and enter a class number (1–10) for each question.</p>}
        {selectedClass && subjects.length === 0 && !loading && !classesError && <p className="landing-help">No subjects are available for this class yet.</p>}
        <button className="primary full" disabled={!selectedClass || !selectedSubject} onClick={onContinue}>Continue to login →</button>
        <button type="button" className="guest-practice-link" onClick={onGuest}>Take a guest exam without login →</button>
        <div className="landing-summary">
          <div className="landing-summary-heading"><span>✓</span><div><strong>{selectedSubject ? 'Exam selected' : 'Exam overview'}</strong><small>Check your selection before continuing</small></div></div>
          <div className="landing-summary-details">
            <div><span>Class</span><strong>{selectedClass ? `Class ${selectedClass}` : 'Choose a class'}</strong></div>
            <div><span>Subject</span><strong>{selectedSubject || 'Choose a subject'}</strong></div>
            <div><span>Questions</span><strong>{selectedSubjectInfo ? `${selectedSubjectInfo.count} MCQs` : 'Based on subject'}</strong></div>
          </div>
          <p>Your exam timer starts only after you sign in and press Start Exam.</p>
        </div>
      </div>
    </section>
    <footer><span style={{ fontWeight: 'bold' }}>OlympiaBee</span> · STUDENT EXAMINATION PORTAL</footer>
  </main>;
}

function App() {
  const { headerScrolled, headerHidden } = useHeaderScrolled();
  const [theme, setTheme] = useState(() => localStorage.getItem('examly_theme') === 'dark' ? 'dark' : 'light');
  const [student, setStudent] = useState(null);
  const [showAuth, setShowAuth] = useState(false);
  const [showGuest, setShowGuest] = useState(false);
  const [classes, setClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedLandingSubject, setSelectedLandingSubject] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [subjectPoints, setSubjectPoints] = useState([]);
  const [view, setView] = useState('subjects');
  const [subject, setSubject] = useState('');
  const [exam, setExam] = useState([]);
  const [answers, setAnswers] = useState({});
  const [index, setIndex] = useState(0);
  const [minutes, setMinutes] = useState(15);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState(null);
  const [review, setReview] = useState([]);
  const [loading, setLoading] = useState(true);
  const [classesLoading, setClassesLoading] = useState(true);
  const [classesAttempt, setClassesAttempt] = useState(1);
  const [classesError, setClassesError] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submissionStarted = useRef(false);
  const deadline = useRef(null);
  const deadlineAlertShown = useRef(false);

  const remaining = minutes * 60 + seconds;
  const current = exam[index];
  const answered = Object.keys(answers).length;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('examly_theme', theme);
  }, [theme]);

  useEffect(() => {
    const updateRainbowBorder = event => {
      if (!(event.target instanceof Element)) return;
      let element = event.target;
      while (element) {
        if (element.matches(RAINBOW_HOVER_SELECTOR)) {
          const rect = element.getBoundingClientRect();
          if (rect.width && rect.height) {
            const x = Math.max(0, Math.min(event.clientX - rect.left, rect.width));
            const y = Math.max(0, Math.min(event.clientY - rect.top, rect.height));
            const distances = [x, rect.width - x, y, rect.height - y];
            let edgeX = x;
            let edgeY = y;
            const nearestEdge = Math.min(...distances);
            if (nearestEdge === distances[0]) edgeX = 0;
            else if (nearestEdge === distances[1]) edgeX = rect.width;
            else if (nearestEdge === distances[2]) edgeY = 0;
            else edgeY = rect.height;
            const angle = (Math.atan2(edgeY - rect.height / 2, edgeX - rect.width / 2) * 180 / Math.PI + 450) % 360;
            element.style.setProperty('--pointer-angle', `${angle}deg`);
          }
        }
        element = element.parentElement;
      }
    };

    document.addEventListener('pointermove', updateRainbowBorder, { passive: true });
    return () => document.removeEventListener('pointermove', updateRainbowBorder);
  }, []);

  function toggleTheme() {
    setTheme(current => current === 'dark' ? 'light' : 'dark');
  }

  async function loadSubjects() {
    if (!selectedClass) return;
    setLoading(true); setError('');
    try {
      const [subjectData, dashboardData] = await Promise.all([
        request(`/subjects?class=${selectedClass}`),
        student ? request(`/dashboard?class=${selectedClass}`) : Promise.resolve({ subjects: [] })
      ]);
      setSubjects(subjectData.subjects);
      setSubjectPoints(dashboardData.subjects || []);
      setSelectedLandingSubject(current => subjectData.subjects.some(item => item.subject === current) ? current : '');
    }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  async function loadClasses() {
    setClassesLoading(true);
    setClassesError('');
    for (let attempt = 1; attempt <= CLASS_LOAD_MAX_ATTEMPTS; attempt += 1) {
      setClassesAttempt(attempt);
      try {
        const data = await request('/classes');
        setClasses(data.classes);
        setSelectedClass(current => data.classes.some(value => String(value) === current)
          ? current
          : String(data.classes[0] || ''));
        setClassesLoading(false);
        return;
      } catch (err) {
        const retryable = !err.status || err.status === 429 || err.status >= 500;
        if (!retryable || attempt === CLASS_LOAD_MAX_ATTEMPTS) {
          setClassesError(err.message);
          setClassesLoading(false);
          return;
        }
        await new Promise(resolve => setTimeout(resolve, attempt * 2000));
      }
    }
  }

  useEffect(() => {
    const token = localStorage.getItem('examly_token');
    if (!token) { setLoading(false); return; }
    request('/me').then(data => setStudent(data.student)).catch(() => localStorage.removeItem('examly_token')).finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadClasses(); }, []);
  useEffect(() => { if (selectedClass) loadSubjects(); }, [student, selectedClass]);

  async function beginExam(name) {
    setError('');
    try {
      const data = await request(`/exam/${encodeURIComponent(name)}?class=${selectedClass}`);
      if (!data.questions.length) throw new Error('There are no questions for this subject yet.');
      submissionStarted.current = false;
      deadline.current = null;
      deadlineAlertShown.current = false;
      setSubject(name); setExam(data.questions); setAnswers({}); setIndex(0); setResult(null); setReview([]);
      setMinutes(data.durationMinutes || 5); setSeconds(0); setView('instructions');
    } catch (err) { setError(err.message); }
  }

  async function submitExam() {
    if (submissionStarted.current || submitting || !exam.length) return;
    submissionStarted.current = true;
    setSubmitting(true); setError('');
    try {
      const data = await request('/exam/submit', {
        method: 'POST', body: JSON.stringify({
          subject, class: Number(selectedClass), answers: exam.map((q, i) => ({ questionId: q.id, selected: answers[i] || '' }))
        })
      });
      setResult(data.result);
      setReview(data.review || []);
      setView('result');
    } catch (err) {
      submissionStarted.current = false;
      setError(err.message);
    }
    finally { setSubmitting(false); }
  }

  useEffect(() => {
    if (view !== 'exam') return;
    if (deadline.current === null) deadline.current = Date.now() + remaining * 1000;
    if (Date.now() >= deadline.current) {
      if (!deadlineAlertShown.current) {
        deadlineAlertShown.current = true;
        alert('Time has ended. Your exam is being submitted automatically.');
      }
      submitExam();
      return;
    }
    const timer = setTimeout(() => {
      const remainingSeconds = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setMinutes(Math.floor(remainingSeconds / 60));
      setSeconds(remainingSeconds % 60);
    }, 1000);
    return () => clearTimeout(timer);
  }, [view, minutes, seconds]);

  function logout() {
    localStorage.removeItem('examly_token');
    setStudent(null); setShowAuth(false); setView('subjects'); setExam([]); setAnswers({}); setResult(null); setReview([]);
  }

  if (classesLoading || (!student && loading)) return <div className="loading-screen" role="status" aria-live="polite">
    <span className="loading-spinner" aria-hidden="true" />
    <strong>{classesAttempt === 1 ? 'Connecting to the exam server…' : `Waking up the server… retry ${classesAttempt} of ${CLASS_LOAD_MAX_ATTEMPTS}`}</strong>
    <span>This can take a little longer if the server has been idle.</span>
  </div>;

  if (!student) return showGuest
    ? <GuestExam classes={classes} subjects={subjects} theme={theme} onToggleTheme={toggleTheme} onBack={() => setShowGuest(false)} />
    : showAuth
      ? <Auth onLogin={studentData => { setStudent(studentData); setShowAuth(false); beginExam(selectedLandingSubject); }} onBack={() => setShowAuth(false)} theme={theme} onToggleTheme={toggleTheme} />
      : <Landing
        classes={classes}
        selectedClass={selectedClass}
        onClassChange={value => { setSelectedClass(value); setSelectedLandingSubject(''); setSubjects([]); }}
        subjects={subjects}
        selectedSubject={selectedLandingSubject}
        onSubjectChange={setSelectedLandingSubject}
        loading={loading}
        error={error}
        classesError={classesError}
        onRetryClasses={loadClasses}
        onContinue={() => setShowAuth(true)}
        onGuest={() => setShowGuest(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
      />;

  return <main className="app-shell">
    <header className={`topbar${headerScrolled ? ' topbar-scrolled' : ''}${headerHidden ? ' header-hidden' : ''}`}>
      <BrandLogo />
      <div className="user-area"><span className="avatar">{student.name?.[0]?.toUpperCase()}</span><span className="student-name">{student.name}</span><ThemeToggle theme={theme} onToggle={toggleTheme} /><button className="logout" onClick={logout}>Logout ↗</button></div>
    </header>

    {error && <div className="global-error">{error}<button onClick={() => setError('')}>×</button></div>}
    {classesError && <div className="global-error" role="alert">{classesError}<button type="button" onClick={loadClasses}>Retry</button></div>}

    {view === 'subjects' && <section className="content">
      <div className="eyebrow">YOUR DASHBOARD</div>
      <h1>Hello, {student.name.split(' ')[0]}.</h1>
      <p className="muted">Choose a class to see its available subjects.</p>
      {classes.length > 0 && <label className="class-picker">Class
        <span className="select-control">
          <select value={selectedClass} onChange={e => setSelectedClass(e.target.value)}>
            {classes.map(classNumber => <option key={classNumber} value={classNumber}>Class {classNumber}</option>)}
          </select>
          <span className="select-control-arrow" aria-hidden="true" />
        </span>
      </label>}
      <div className="section-head"><h2>Your points by subject</h2><span>Cumulative points</span></div>
      {subjects.length > 0 && <div className="points-grid">{subjects.map(s => {
        const score = subjectPoints.find(item => item.subject === s.subject);
        return <div className="points-card" key={s.subject}>
          <span className="points-subject">{s.subject}</span>
          <strong>{score?.points ?? 0}<small> / {score?.totalPoints ?? 0} pts</small></strong>
          <span className="points-attempts">{score?.exams ?? 0} submissions</span>
        </div>;
      })}</div>}
      <div className="section-head"><h2>Available subjects</h2><span>{subjects.length} subjects</span></div>
      {loading ? <div className="empty">Loading subjects…</div> : classesError ? <div className="empty">Could not load classes. Use Retry above.</div> : classes.length === 0 ? <div className="empty">Add a Class column to questions.xlsx and enter a class number (1–10) for each question. Classes and subjects will appear here automatically.</div> : subjects.length === 0 ? <div className="empty">No subjects found for Class {selectedClass}. Add questions for this class in questions.xlsx.</div> :
        <div className="subject-grid">{subjects.map((s, i) => <button className="subject-card" key={s.subject} onClick={() => beginExam(s.subject)}>
          <span className={`subject-icon c${i % 4}`}>{['◈', '⌬', '✳', '∑'][i % 4]}</span><strong>{s.subject}</strong><span>{s.count} MCQ questions <b>→</b></span>
        </button>)}</div>}
      <div className="note">Your exam results are recorded with your student account.</div>
    </section>}

    {view === 'instructions' && <section className="content narrow">
      <button className="back" onClick={() => setView('subjects')}>← All subjects</button>
      <div className="eyebrow">EXAM INSTRUCTIONS</div><h1>{subject}</h1>
      <div className="instruction-card">
        <div className="instruction-line"><span>Questions</span><strong>{exam.length} MCQs</strong></div>
        <div className="instruction-line"><span>Duration</span><strong>{minutes} minutes</strong></div>
        <div className="instruction-line"><span>Question type</span><strong>Multiple choice</strong></div>
        <div className="instruction-line"><span>Marking</span><strong>As specified per question</strong></div>
      </div>
      <p className="muted small">The timer starts only after you press Start Exam. Your answers will be submitted automatically when the timer reaches zero.</p>
      <button className="primary full" onClick={() => setView('exam')}>Start Exam →</button>
    </section>}

    {view === 'exam' && current && <section className="content narrow exam-content">
      <div className="exam-header"><div><div className="eyebrow">{subject.toUpperCase()}</div><h1>Question {index + 1}<span className="muted"> / {exam.length}</span></h1></div>
        <div className={`timer ${remaining <= 60 ? 'urgent' : ''}`}>◷ {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}</div>
      </div>
      <div className="progress"><span style={{ width: `${((index + 1) / exam.length) * 100}%` }} /></div>
      <div className="question-card">
        <div className="question-meta"><span>QUESTION {index + 1}</span><span>{current.marks} mark(s)</span></div>
        <h2>{current.question}</h2>
        <div className="options">{LETTERS.map(letter => <button key={letter} className={`option ${answers[index] === letter ? 'selected' : ''}`} onClick={() => setAnswers(prev => ({ ...prev, [index]: letter }))}><span className="letter">{letter}</span><span>{current.options[letter]}</span>{answers[index] === letter && <b>✓</b>}</button>)}</div>
      </div>
      <div className="exam-controls"><button className="secondary" disabled={index === 0} onClick={() => setIndex(i => i - 1)}>← Previous</button><span>{answered} of {exam.length} answered</span>{index < exam.length - 1 ? <button className="primary" onClick={() => setIndex(i => i + 1)}>Next →</button> : <button className="primary" disabled={submitting} onClick={() => { if (confirm('Submit your exam?')) submitExam() }}>Submit exam</button>}</div>
      <div className="question-dots">{exam.map((_, i) => <button key={i} className={`${index === i ? 'active' : ''} ${answers[i] ? 'done' : ''}`} onClick={() => setIndex(i)}>{i + 1}</button>)}</div>
    </section>}

    {view === 'result' && result && <section className="content narrow result-content">
      {result.percentage >= 80 && result.percentage <= 100 && <ConfettiCelebration />}
      <div className="result-icon">✓</div><div className="eyebrow">EXAM SUBMITTED</div><h1>Well done, {student.name.split(' ')[0]}.</h1>
      <div className="result-card"><div className="grade">{result.grade}</div><div className="score">{result.marksObtained}<span> / {result.totalMarks}</span></div><p className="muted">Marks obtained</p>
        <div className="result-stats"><div><strong>{result.percentage}%</strong><span>Percentage</span></div><div><strong>{result.correct}</strong><span>Correct</span></div><div><strong>{result.attempted}</strong><span>Attempted</span></div></div>
      </div>
      {review.length > 0 && <section className="answer-review">
        <h2>Review incorrect answers</h2>
        {review.map((item, i) => <article className="answer-review-item" key={`${i}-${item.question}`}>
          <h3>{i + 1}. {item.question}</h3>
          <p className="review-your-answer">Your answer: {item.yourAnswer}</p>
          <p className="review-correct-answer">Correct answer: {item.correctAnswer}</p>
        </article>)}
      </section>}
      <p className="muted small">Your result has been saved to the administrator's results Excel file.</p>
      <button className="primary full" onClick={() => { setView('subjects'); setExam([]); setAnswers({}); setResult(null); setReview([]); loadSubjects(); }}>Back to dashboard</button>
    </section>}
    <footer><span style={{ fontWeight: 'bold' }}>OlympiaBee</span> · STUDENT EXAMINATION PORTAL</footer>
  </main>;
}

export default App;
