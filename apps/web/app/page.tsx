'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';

type Role = 'LEARNER' | 'INSTRUCTOR' | 'AUTHOR' | 'ASSESSOR' | 'ADMIN';
type User = { id: string; name: string; email: string; role: Role };
type Lesson = { id: string; title: string; content: string; position: number; durationMinutes?: number; videoUrl?: string | null; fileUrl?: string | null };
type Topic = { id: string; title: string; position: number; lessons: Lesson[] };
type Course = { id: string; title: string; description: string; category: string; status?: string; topics?: Topic[]; author?: { id: string; name: string } };
type Enrollment = { id: string; status: string; course: Course; progress: { lessonId: string; completed: boolean }[] };
type Assessment = { id: string; title: string; description: string; passMark: number; maxAttempts: number; questions: { id: string; prompt: string; options: string[]; points: number }[] };

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4003/api/v1';
const staffRoles: Role[] = ['INSTRUCTOR', 'AUTHOR', 'ADMIN'];
const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();

export default function Home() {
  const [token, setToken] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [courses, setCourses] = useState<Course[]>([]);
  const [authorCourses, setAuthorCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [selected, setSelected] = useState<Course | null>(null);
  const [tab, setTab] = useState<'explore' | 'learning' | 'studio' | 'assistant' | 'overview'>('explore');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [activeTopic, setActiveTopic] = useState('');
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [assessmentAnswers, setAssessmentAnswers] = useState<Record<string, string>>({});
  const [attemptId, setAttemptId] = useState('');
  const [activeAssessmentId, setActiveAssessmentId] = useState('');
  const [assessmentMessage, setAssessmentMessage] = useState('');

  const [courseTitle, setCourseTitle] = useState('');
  const [courseDescription, setCourseDescription] = useState('');
  const [courseCategory, setCourseCategory] = useState('');
  const [topicTitle, setTopicTitle] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonContent, setLessonContent] = useState('');
  const [lessonDuration, setLessonDuration] = useState('10');
  const [lessonTopic, setLessonTopic] = useState('');
  const [assessmentTitle, setAssessmentTitle] = useState('');
  const [assessmentPrompt, setAssessmentPrompt] = useState('');
  const [assessmentOptions, setAssessmentOptions] = useState('Option A\nOption B\nOption C\nOption D');
  const [correctAnswer, setCorrectAnswer] = useState('Option A');
  const [passMark, setPassMark] = useState('60');

  const headers = useMemo(() => ({
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }), [token]);

  const api = useCallback(async <T,>(path: string, options: RequestInit = {}, authToken = token): Promise<T> => {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(options.headers as Record<string, string> || {}),
      },
    });
    const raw = response.status === 204 ? null : await response.text();
    let data: any = null;
    if (raw) {
      try { data = JSON.parse(raw); } catch { data = { error: raw }; }
    }
    if (!response.ok) throw new Error(data?.error || `Request failed (${response.status})`);
    return data as T;
  }, [token]);

  const refreshData = useCallback(async (authToken = token, currentUser = user) => {
    const catalog = await api<{ data: Course[] }>('/courses?limit=50', {}, authToken);
    setCourses(catalog.data || []);
    if (authToken && currentUser) {
      const mine = await api<Enrollment[]>('/my/enrollments', {}, authToken);
      setEnrollments(mine || []);
      if (staffRoles.includes(currentUser.role)) {
        const owned = await api<Course[]>('/author/courses', {}, authToken);
        setAuthorCourses(owned || []);
        if (currentUser.role === 'ADMIN' || currentUser.role === 'INSTRUCTOR' || currentUser.role === 'AUTHOR') {
          const analytics = await api<Record<string, number>>('/admin/analytics', {}, authToken).catch(() => null);
          setStats(analytics);
        }
      }
    } else {
      setEnrollments([]);
      setAuthorCourses([]);
    }
  }, [api, token, user]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const saved = sessionStorage.getItem('edusphere_token') || '';
        if (saved) {
          const restored = await api<User>('/me', {}, saved);
          if (!alive) return;
          setToken(saved);
          setUser(restored);
          await refreshData(saved, restored);
        } else {
          const catalog = await api<{ data: Course[] }>('/courses?limit=50', {}, '');
          if (alive) setCourses(catalog.data || []);
        }
      } catch {
        sessionStorage.removeItem('edusphere_token');
        if (alive) {
          setToken('');
          setUser(null);
          setNotice({ text: 'Your session expired. Please sign in again.', type: 'info' });
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []); // restore once on initial client render

  const notify = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setNotice({ text, type });
    window.setTimeout(() => setNotice((current) => current?.text === text ? null : current), 5500);
  };

  async function submitAuth(event: FormEvent) {
    event.preventDefault(); setBusy(true);
    try {
      const result = await api<{ token: string; user: User }>(`/auth/${mode === 'register' ? 'register' : 'login'}`, {
        method: 'POST', body: JSON.stringify({ name, email, password }),
      }, '');
      sessionStorage.setItem('edusphere_token', result.token);
      setToken(result.token); setUser(result.user); setPassword('');
      setTab(result.user.role === 'LEARNER' ? 'explore' : 'studio');
      await refreshData(result.token, result.user);
      notify(`Welcome, ${result.user.name}`);
    } catch (error) { notify((error as Error).message, 'error'); }
    finally { setBusy(false); }
  }

  async function logout() {
    try { if (token) await api('/auth/logout', { method: 'POST' }); } catch { /* local sign-out still proceeds */ }
    sessionStorage.removeItem('edusphere_token'); setToken(''); setUser(null); setEnrollments([]); setAuthorCourses([]); setStats(null); setSelected(null); setTab('explore');
    notify('You have signed out.', 'info');
  }

  async function createCourse(event: FormEvent) {
    event.preventDefault(); setBusy(true);
    try {
      const created = await api<Course>('/courses', { method: 'POST', body: JSON.stringify({ title: courseTitle, description: courseDescription, category: courseCategory }) });
      setCourseTitle(''); setCourseDescription(''); setCourseCategory('');
      await refreshData(); setSelected(created); setNotice(null);
      notify('Draft created. Add at least one topic and lesson before publishing.');
    } catch (error) { notify((error as Error).message, 'error'); }
    finally { setBusy(false); }
  }

  async function addTopic(event: FormEvent) {
    event.preventDefault(); if (!selected) return; setBusy(true);
    try {
      const nextPosition = (selected.topics?.length || 0) + 1;
      await api(`/courses/${selected.id}/topics`, { method: 'POST', body: JSON.stringify({ title: topicTitle, position: nextPosition }) });
      setTopicTitle(''); await refreshData();
      const updated = await api<Course>(`/author/courses/${selected.id}`);
      setSelected(updated); notify('Topic added.');
    } catch (error) { notify((error as Error).message, 'error'); }
    finally { setBusy(false); }
  }

  async function addLesson(event: FormEvent) {
    event.preventDefault(); if (!lessonTopic) { notify('Choose a topic first.', 'error'); return; }
    const topic = selected?.topics?.find((item) => item.id === lessonTopic);
    if (!topic) return;
    setBusy(true);
    try {
      await api(`/topics/${topic.id}/lessons`, { method: 'POST', body: JSON.stringify({ title: lessonTitle, content: lessonContent, position: topic.lessons.length + 1, durationMinutes: Number(lessonDuration) || 0 }) });
      setLessonTitle(''); setLessonContent(''); await refreshData();
      const updated = await api<Course>(`/author/courses/${selected!.id}`);
      setSelected(updated); notify('Lesson added.');
    } catch (error) { notify((error as Error).message, 'error'); }
    finally { setBusy(false); }
  }

  async function publishCourse(course: Course) {
    if (!course.topics?.length || !course.topics.some((item) => item.lessons?.length)) {
      notify('Add at least one topic and one lesson before publishing.', 'error'); return;
    }
    try {
      await api(`/courses/${course.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'PUBLISHED' }) });
      await refreshData();
      const updated = await api<Course>(`/author/courses/${course.id}`);
      setSelected(updated); notify('Course published and visible in Explore.');
    } catch (error) { notify((error as Error).message, 'error'); }
  }

  async function enroll(course: Course) {
    if (!user) { setSelected(null); document.getElementById('account')?.scrollIntoView({ behavior: 'smooth' }); notify('Sign in with a learner account to enroll.', 'info'); return; }
    if (user.role !== 'LEARNER') { notify('Enrollment is available to learner accounts. Sign in with a learner account.', 'error'); return; }
    setBusy(true);
    try { await api(`/courses/${course.id}/enroll`, { method: 'POST' }); await refreshData(); notify(`You are enrolled in ${course.title}.`); setSelected(null); setTab('learning'); }
    catch (error) { notify((error as Error).message, 'error'); }
    finally { setBusy(false); }
  }

  async function completeLesson(lesson: Lesson) {
    try { await api(`/lessons/${lesson.id}/complete`, { method: 'POST' }); await refreshData(); notify(`Completed: ${lesson.title}`); }
    catch (error) { notify((error as Error).message, 'error'); }
  }

  async function loadAssessments(course: Course) {
    if (!token) return;
    try { const data = await api<Assessment[]>(`/courses/${course.id}/assessments`); setAssessments(data || []); setAssessmentAnswers({}); setAttemptId(''); setActiveAssessmentId(''); setAssessmentMessage(''); }
    catch (error) { notify((error as Error).message, 'error'); }
  }

  async function createAssessment(event: FormEvent) {
    event.preventDefault(); if (!selected) return;
    const options = assessmentOptions.split('\n').map((s) => s.trim()).filter(Boolean);
    if (options.length < 2 || !options.includes(correctAnswer.trim())) { notify('Correct answer must match one of the listed options.', 'error'); return; }
    try {
      await api(`/courses/${selected.id}/assessments`, { method: 'POST', body: JSON.stringify({ title: assessmentTitle, description: 'Course knowledge check', maxAttempts: 3, passMark: Number(passMark), questions: [{ prompt: assessmentPrompt, options, correctAnswer: correctAnswer.trim(), points: 1 }] }) });
      setAssessmentTitle(''); setAssessmentPrompt(''); notify('Assessment created.');
    } catch (error) { notify((error as Error).message, 'error'); }
  }

  async function startAssessment(assessment: Assessment) {
    try { const attempt = await api<{ id: string }>(`/assessments/${assessment.id}/attempts`, { method: 'POST' }); setAttemptId(attempt.id); setActiveAssessmentId(assessment.id); setAssessmentAnswers({}); setAssessmentMessage('Attempt started. Answer every question and submit when ready.'); }
    catch (error) { notify((error as Error).message, 'error'); }
  }

  async function submitAssessment() {
    try { const result = await api<{ score: number; passed: boolean; passMark: number }>(`/attempts/${attemptId}/submit`, { method: 'POST', body: JSON.stringify({ answers: assessmentAnswers }) }); setAssessmentMessage(`Score: ${result.score ?? 'recorded'}%. ${result.passed ? 'You passed!' : `Pass mark: ${result.passMark}%.`}`); setAttemptId(''); setActiveAssessmentId(''); }
    catch (error) { notify((error as Error).message, 'error'); }
  }

  async function askAssistant(event: FormEvent) {
    event.preventDefault(); setBusy(true); setAnswer('');
    try { const result = await api<{ answer: string; evidence: { title: string }[] }>('/ai/assistant', { method: 'POST', body: JSON.stringify({ question, ...(selected ? { courseId: selected.id } : {}) }) }); setAnswer(`${result.answer}${result.evidence?.length ? `\n\nSources: ${result.evidence.map((item) => item.title).join(', ')}` : ''}`); }
    catch (error) { setAnswer((error as Error).message); }
    finally { setBusy(false); }
  }

  const visible = courses.filter((course) => {
    const matches = `${course.title} ${course.description} ${course.category} ${course.author?.name || ''}`.toLowerCase().includes(query.toLowerCase());
    return matches && (category === 'All' || course.category === category);
  });
  const categories = ['All', ...Array.from(new Set(courses.map((course) => course.category))).sort()];
  const isStaff = !!user && staffRoles.includes(user.role);
  const completedCount = (enrollment: Enrollment) => enrollment.progress?.filter((item) => item.completed).length || 0;
  const lessonCount = (course: Course) => course.topics?.reduce((sum, topic) => sum + topic.lessons.length, 0) || 0;
  const selectedIsEnrolled = enrollments.some((item) => item.course.id === selected?.id);
  const canManageSelected = !!user && !!selected && (user.role === 'ADMIN' || (isStaff && selected.author?.id === user.id));

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" onClick={() => setTab('explore')} aria-label="EduSphere home"><span className="brand-mark">E</span><span>Edu<span className="brand-accent">Sphere</span></span></a>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={tab === 'explore' ? 'nav-link active' : 'nav-link'} onClick={() => setTab('explore')}>Explore</button>
          {user && <button className={tab === 'learning' ? 'nav-link active' : 'nav-link'} onClick={() => setTab('learning')}>My learning</button>}
          {user && <button className={tab === 'assistant' ? 'nav-link active' : 'nav-link'} onClick={() => setTab('assistant')}>AI assistant</button>}
          {isStaff && <button className={tab === 'studio' ? 'nav-link active' : 'nav-link'} onClick={() => setTab('studio')}>Author studio</button>}
          {isStaff && <button className={tab === 'overview' ? 'nav-link active' : 'nav-link'} onClick={() => setTab('overview')}>Insights</button>}
        </nav>
        <div className="topbar-actions">
          {user ? <><div className="user-chip"><span className="avatar">{initials(user.name)}</span><span className="user-meta"><b>{user.name}</b><small>{user.role}</small></span></div><button className="btn btn-quiet btn-small" onClick={logout}>Sign out</button></> : <a className="btn btn-primary btn-small" href="#account">Sign in</a>}
        </div>
      </header>

      {notice && <div className={`toast toast-${notice.type}`} role="status"><span>{notice.type === 'success' ? '✓' : notice.type === 'error' ? '!' : 'i'}</span>{notice.text}<button onClick={() => setNotice(null)} aria-label="Dismiss notification">×</button></div>}

      {tab === 'explore' && <>
        <section className="hero">
          <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-dot" /> YOUR NEXT SKILL STARTS HERE</div><h1>Learn with intent.<br /><em>Grow with confidence.</em></h1><p>Discover expert-led learning paths, build practical skills and track every milestone in one focused learning space.</p><div className="hero-actions"><a href="#catalog" className="btn btn-primary">Explore courses <span>↗</span></a><a href="#account" className="btn btn-outline">{user ? 'Your account' : 'Create free account'}</a></div><div className="hero-proof"><span>✦ Curated learning</span><span>◷ Learn at your pace</span><span>✓ Progress tracking</span></div></div>
          <div className="hero-art" aria-hidden="true"><div className="art-glow"/><div className="art-card art-main"><div className="art-card-top"><span className="art-icon">✳</span><span className="art-pill">LEARNING PATH</span></div><div className="art-line wide"/><div className="art-line medium"/><div className="art-line short"/><div className="art-progress"><span/><span/><span/><span/><span/></div><div className="art-card-bottom"><b>Keep moving forward</b><small>One lesson at a time</small></div></div><div className="art-float float-one">✦ <span>New skills, new possibilities</span></div><div className="art-float float-two"><b>↗</b><span>Progress that adds up</span></div></div>
        </section>
        {!user && <section id="account" className="auth-wrap"><div className="auth-intro"><div className="eyebrow">YOUR LEARNING ACCOUNT</div><h2>{mode === 'login' ? 'Welcome back.' : 'Start your learning journey.'}</h2><p>Sign in or create a learner account to enroll, learn and track your progress.</p></div><form className="auth-card" onSubmit={submitAuth}><div className="auth-switch"><button type="button" className={mode === 'login' ? 'selected' : ''} onClick={() => setMode('login')}>Sign in</button><button type="button" className={mode === 'register' ? 'selected' : ''} onClick={() => setMode('register')}>Create account</button></div>{mode === 'register' && <label>Full name<input autoComplete="name" required minLength={2} value={name} onChange={(event) => setName(event.target.value)} placeholder="Your full name" /></label>}<label>Email address<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label><label>Password<input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 12 : 1} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={mode === 'register' ? 'At least 12 characters' : 'Enter your password'} /></label><button className="btn btn-primary btn-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in to EduSphere →' : 'Create learner account →'}</button><p className="form-foot">{mode === 'login' ? 'New to EduSphere?' : 'Already have an account?'} <button type="button" className="text-button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p><small className="form-hint">Passwords must contain at least 12 characters when registering.</small></form></section>}
        <section id="catalog" className="content-section"><div className="section-heading"><div><div className="eyebrow">COURSE CATALOG</div><h2>Explore learning paths</h2><p>Find the right course for your next step.</p></div><span className="count-pill">{visible.length} {visible.length === 1 ? 'course' : 'courses'}</span></div><div className="filter-row"><div className="search-box"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search courses, skills or topics…" aria-label="Search courses" />{query && <button onClick={() => setQuery('')} aria-label="Clear search">×</button>}</div><select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category">{categories.map((item) => <option key={item}>{item}</option>)}</select></div>{loading ? <div className="loading-grid">{[1, 2, 3].map((item) => <div className="skeleton" key={item}/>)}</div> : visible.length ? <div className="course-grid">{visible.map((course, index) => <article className="course-card" key={course.id}><div className={`course-banner banner-${index % 4}`}><span className="course-category">{course.category}</span><span className="course-symbol">{['✳', '◈', '⌘', '✦'][index % 4]}</span><span className="banner-caption">EDUSPHERE / LEARN</span></div><div className="course-card-body"><div className="course-author"><span className="mini-avatar">{initials(course.author?.name || 'ES')}</span><span>{course.author?.name || 'EduSphere educator'}</span></div><h3>{course.title}</h3><p>{course.description}</p><div className="course-card-meta"><span>▤ {course.topics?.length || 0} modules</span><span>◷ {lessonCount(course)} lessons</span></div><div className="course-card-footer"><button className="btn btn-outline btn-small" onClick={() => setSelected(course)}>View course</button>{user?.role === 'LEARNER' && <button className="btn btn-primary btn-small" disabled={busy || enrollments.some((entry) => entry.course.id === course.id)} onClick={() => enroll(course)}>{enrollments.some((entry) => entry.course.id === course.id) ? 'Enrolled ✓' : 'Enroll →'}</button>}</div></div></article>)}</div> : <div className="empty-state"><div className="empty-icon">✧</div><h3>{query || category !== 'All' ? 'No matching courses' : 'Your catalog is ready for its first course'}</h3><p>{query || category !== 'All' ? 'Try another search or category filter.' : 'Published courses created by your educators will appear here.'}</p>{(query || category !== 'All') && <button className="btn btn-outline" onClick={() => { setQuery(''); setCategory('All'); }}>Clear filters</button>}{!query && category === 'All' && isStaff && <button className="btn btn-primary" onClick={() => setTab('studio')}>Create a course →</button>}</div>}</section>
      </>}

      {tab === 'learning' && <section className="dashboard-section"><div className="page-title"><div className="eyebrow">LEARNER SPACE</div><h1>My learning</h1><p>Your courses, milestones and progress in one place.</p></div><div className="stat-row"><div className="stat-card"><small>Enrolled courses</small><b>{enrollments.length}</b><span>Learning paths started</span></div><div className="stat-card"><small>Lessons completed</small><b>{enrollments.reduce((sum, item) => sum + completedCount(item), 0)}</b><span>Milestones achieved</span></div><div className="stat-card"><small>Certificates</small><b>—</b><span>Check course completion</span></div></div>{enrollments.length ? <div className="learning-list">{enrollments.map((enrollment) => { const total = lessonCount(enrollment.course); const done = completedCount(enrollment); const percent = total ? Math.round(done / total * 100) : 0; return <article className="learning-card" key={enrollment.id}><div className="learning-card-main"><div className="learning-icon">✳</div><div><span className="eyebrow">{enrollment.course.category}</span><h3>{enrollment.course.title}</h3><p>{done} of {total} lessons completed · {enrollment.status}</p><div className="progress-track"><span style={{ width: `${percent}%` }}/></div></div></div><button className="btn btn-primary btn-small" onClick={() => setSelected(enrollment.course)}>Continue learning →</button></article>; })}</div> : <div className="empty-state"><div className="empty-icon">⌑</div><h3>No courses yet</h3><p>Explore the catalog and enroll in a published course to get started.</p><button className="btn btn-primary" onClick={() => setTab('explore')}>Explore courses →</button></div>}</section>}

      {tab === 'studio' && isStaff && <section className="dashboard-section"><div className="page-title page-title-row"><div><div className="eyebrow">EDUCATOR WORKSPACE</div><h1>Author studio</h1><p>Create, structure and publish learning experiences.</p></div><span className="role-pill">{user?.role}</span></div><div className="studio-layout"><form className="studio-create panel-card" onSubmit={createCourse}><div className="panel-heading"><div className="panel-icon">＋</div><div><h3>Create a course</h3><p>Start with a clear title and learning outcome.</p></div></div><label>Course title<input required minLength={3} maxLength={160} value={courseTitle} onChange={(event) => setCourseTitle(event.target.value)} placeholder="e.g. Applied AI Foundations" /></label><label>Description<textarea required minLength={10} value={courseDescription} onChange={(event) => setCourseDescription(event.target.value)} placeholder="What will learners be able to do after this course?" /></label><label>Category<input required minLength={2} value={courseCategory} onChange={(event) => setCourseCategory(event.target.value)} placeholder="e.g. Artificial Intelligence" /></label><button className="btn btn-primary btn-full" disabled={busy}>{busy ? 'Creating…' : 'Create draft course →'}</button></form><div className="studio-courses panel-card"><div className="panel-heading"><div className="panel-icon">▤</div><div><h3>Your courses</h3><p>Manage course content and publication.</p></div><span className="count-pill">{authorCourses.length}</span></div>{authorCourses.length ? authorCourses.map((course) => <div className="owned-course" key={course.id}><div><b>{course.title}</b><small>{course.category} · {course.status || 'DRAFT'}</small><small>{course.topics?.length || 0} topics · {lessonCount(course)} lessons</small></div><button className="btn btn-outline btn-small" onClick={async () => { try { const fresh = await api<Course>(`/author/courses/${course.id}`); setSelected(fresh); } catch (error) { notify((error as Error).message, 'error'); } }}>Manage</button></div>) : <div className="empty-inline">No authored courses yet. Create your first draft to begin.</div>}</div></div></section>}

      {tab === 'overview' && isStaff && <section className="dashboard-section"><div className="page-title"><div className="eyebrow">PLATFORM OVERVIEW</div><h1>Learning insights</h1><p>High-level activity from your EduSphere workspace.</p></div>{stats ? <div className="stat-grid">{[['Courses', stats.courses], ['Learners', stats.learners], ['Enrollments', stats.enrollments], ['Completions', stats.completedEnrollments], ['Assessments', stats.attempts], ['Submissions', stats.submissions]].map(([label, value]) => <div className="stat-card" key={label as string}><small>{label}</small><b>{value}</b><span>Current platform records</span></div>)}</div> : <div className="empty-state"><h3>Insights unavailable</h3><p>Check your account permissions and API connection.</p><button className="btn btn-outline" onClick={() => refreshData()}>Refresh insights</button></div>}</section>}

      {tab === 'assistant' && user && <section className="dashboard-section"><div className="page-title"><div className="eyebrow">AI LEARNING COMPANION</div><h1>Ask better questions.</h1><p>Use the assistant to reflect on a topic and plan your next learning step.</p></div><div className="assistant-panel panel-card"><div className="assistant-orb">✳</div><div className="assistant-content"><h2>How can I help you learn?</h2><p>Ask for a study plan, a concept explanation or a recap. When a course is selected, accessible lesson content can be used as context.</p><form onSubmit={askAssistant}><textarea value={question} onChange={(event) => setQuestion(event.target.value)} required minLength={3} maxLength={2000} placeholder="e.g. Help me make a 5-day study plan for the fundamentals…"/><button className="btn btn-primary" disabled={busy}>{busy ? 'Thinking…' : 'Ask assistant →'}</button></form>{answer && <div className="assistant-answer"><div className="eyebrow">RESPONSE</div><p>{answer}</p><small>Local deterministic assistant. Verify important information against course materials.</small></div>}</div></div></section>}

      {selected && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><section className="course-modal" role="dialog" aria-modal="true" aria-labelledby="course-modal-title"><button className="modal-close" onClick={() => setSelected(null)} aria-label="Close course">×</button><div className="modal-hero"><span className="course-category">{selected.category}</span><div className="modal-symbol">✳</div><span className="modal-status">{selected.status || 'PUBLISHED'}</span></div><div className="modal-body"><div className="eyebrow">COURSE OVERVIEW</div><h2 id="course-modal-title">{selected.title}</h2><p className="modal-description">{selected.description}</p><div className="modal-meta"><span>▤ {selected.topics?.length || 0} modules</span><span>◷ {lessonCount(selected)} lessons</span><span>By {selected.author?.name || 'EduSphere educator'}</span></div>
          {selected.topics?.length ? <div className="curriculum"><h3>Course curriculum</h3>{selected.topics.map((topic) => <div className="curriculum-topic" key={topic.id}><button className="topic-toggle" onClick={() => setActiveTopic(activeTopic === topic.id ? '' : topic.id)}><span><b>{String(topic.position).padStart(2, '0')}</b>{topic.title}</span><span>{topic.lessons.length} lessons　{activeTopic === topic.id ? '−' : '+'}</span></button>{activeTopic === topic.id && topic.lessons.map((lesson) => { const complete = enrollments.find((item) => item.course.id === selected.id)?.progress?.some((progress) => progress.lessonId === lesson.id && progress.completed); return <div className="lesson-row" key={lesson.id}><div><span className="lesson-dot">{complete ? '✓' : '▶'}</span><span><b>{lesson.title}</b><small>{lesson.durationMinutes || 0} min</small></span></div>{user?.role === 'LEARNER' && selectedIsEnrolled && <button className="btn btn-quiet btn-small" onClick={() => completeLesson(lesson)}>{complete ? 'Completed' : 'Mark complete'}</button>}</div>; })}</div>)}</div> : <div className="curriculum-empty">Course content is being prepared by the educator.</div>}
          {canManageSelected ? <div className="builder"><div className="eyebrow">COURSE BUILDER</div><h3>Build your curriculum</h3><form className="builder-form" onSubmit={addTopic}><label>Add topic<input required minLength={2} value={topicTitle} onChange={(event) => setTopicTitle(event.target.value)} placeholder="Module title" /></label><button className="btn btn-outline" disabled={busy}>Add topic</button></form><form className="builder-form lesson-builder" onSubmit={addLesson}><label>Topic<select required value={lessonTopic} onChange={(event) => setLessonTopic(event.target.value)}><option value="">Select a topic</option>{selected.topics?.map((topic) => <option value={topic.id} key={topic.id}>{topic.title}</option>)}</select></label><label>Lesson title<input required minLength={2} value={lessonTitle} onChange={(event) => setLessonTitle(event.target.value)} placeholder="Lesson title" /></label><label>Lesson content<textarea required value={lessonContent} onChange={(event) => setLessonContent(event.target.value)} placeholder="Write the lesson content…" /></label><label>Duration (minutes)<input type="number" min="0" value={lessonDuration} onChange={(event) => setLessonDuration(event.target.value)} /></label><button className="btn btn-primary" disabled={busy || !selected.topics?.length}>Add lesson</button></form><form className="assessment-builder" onSubmit={createAssessment}><h4>Create a one-question assessment</h4><label>Assessment title<input required minLength={2} value={assessmentTitle} onChange={(event) => setAssessmentTitle(event.target.value)} /></label><label>Question<input required minLength={2} value={assessmentPrompt} onChange={(event) => setAssessmentPrompt(event.target.value)} /></label><label>Options (one per line)<textarea value={assessmentOptions} onChange={(event) => setAssessmentOptions(event.target.value)} /></label><label>Correct answer<input required value={correctAnswer} onChange={(event) => setCorrectAnswer(event.target.value)} /></label><label>Pass mark (%)<input type="number" min="0" max="100" value={passMark} onChange={(event) => setPassMark(event.target.value)} /></label><button className="btn btn-outline" disabled={busy}>Save assessment</button></form>{selected.status !== 'PUBLISHED' && <button className="btn btn-primary btn-full publish-button" onClick={() => publishCourse(selected)}>Publish course →</button>}</div> : null}
          {user?.role === 'LEARNER' && <div className="modal-actions">{selectedIsEnrolled ? <span className="enrolled-label">✓ You are enrolled</span> : <button className="btn btn-primary" disabled={busy || selected.status !== 'PUBLISHED'} onClick={() => enroll(selected)}>{busy ? 'Please wait…' : selected.status === 'PUBLISHED' ? 'Enroll in this course →' : 'Not published yet'}</button>}{selectedIsEnrolled && <button className="btn btn-outline" onClick={() => loadAssessments(selected)}>View assessments</button>}</div>}
          {assessments.length > 0 && <div className="assessment-list"><h3>Course assessments</h3>{assessments.map((assessment) => <div className="assessment-item" key={assessment.id}><b>{assessment.title}</b><p>{assessment.description} · Pass mark {assessment.passMark}%</p>{attemptId && activeAssessmentId === assessment.id ? assessment.questions.map((q) => <fieldset key={q.id}><legend>{q.prompt}</legend>{q.options.map((option) => <label className="radio-option" key={option}><input type="radio" name={q.id} checked={assessmentAnswers[q.id] === option} onChange={() => setAssessmentAnswers((current) => ({ ...current, [q.id]: option }))} />{option}</label>)}</fieldset>) : <button className="btn btn-outline btn-small" onClick={() => startAssessment(assessment)}>Start attempt</button>}</div>)}{attemptId && <button className="btn btn-primary" onClick={submitAssessment} disabled={!assessments.find((item) => item.id === activeAssessmentId)?.questions.every((q) => assessmentAnswers[q.id])}>Submit answers</button>}{assessmentMessage && <p className="assessment-result">{assessmentMessage}</p>}</div>}
        </div></section></div>}

      <footer className="footer"><div className="footer-brand"><span className="brand-mark">E</span><b>EduSphere</b></div><span>Learning, made measurable.</span><small>© {new Date().getFullYear()} EduSphere</small></footer>
    </main>
  );
}
