import { lazy, Suspense, type FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, ClipboardList, FileText, MapPin, Menu, Pause, Play, Plus, Sparkles, Upload, X } from 'lucide-react';
import { caseId, categories, department, departments, priority, type Action, type Category, type CivicCase } from './cases';
import { distanceMeters, findWard, wardLabel, type Point, type Wards } from './geo';
import { changeCase, createCase, getCases, uploadPhoto } from './api';
import { suggestPhoto, suggestText } from './assist';

const WardMap = lazy(() => import('./Map'));

type View = 'Resident tracker' | 'Ward dashboard' | 'Public records';
type Screen = 'home' | 'location' | 'review' | View;
const links = [
  { screen:'Resident tracker', label:'My reports', icon:MapPin, hash:'#my-reports' },
  { screen:'Ward dashboard', label:'Ward dashboard', icon:ClipboardList, hash:'#ward-dashboard' },
  { screen:'Public records', label:'Public records', icon:FileText, hash:'#public-records' },
] as const;
const hashes: Record<Screen, string> = {
  home:'', location:'#report-location', review:'#report-review',
  'Resident tracker':'#my-reports', 'Ward dashboard':'#ward-dashboard', 'Public records':'#public-records',
};
function browserScreen(hasDraft = false, hasPin = false): Screen {
  if (location.hash === hashes.review && hasDraft && hasPin) return 'review';
  if ((location.hash === hashes.location || location.hash === hashes.review) && hasDraft) return 'location';
  return links.find(({hash}) => hash === location.hash)?.screen ?? 'home';
}
const asset = (file: string) => `${import.meta.env.BASE_URL}${file}`;
const example = 'There’s a pothole near the junction on 100 Feet Road in Indiranagar.';
const showDate = new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const citySources = {
  boundaries: 'https://www.bbmp.gov.in/maps/',
  government: 'https://gba.karnataka.gov.in/',
  procurement: 'https://kppp.karnataka.gov.in/',
  tender: 'https://gba.karnataka.gov.in/csr/TENDER%20DOCUMENT_TOWNPLANNING.pdf',
  budget: 'https://updates.bbmpgov.in/v1/api/file/232239177681-BUDGET%20SPEECH%202025-26%20Final%20Copy%20-%20English.pdf',
};

export default function App() {
  const [cases, setCases] = useState<CivicCase[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [screen, setScreen] = useState<Screen>(() => browserScreen());
  const [description, setDescription] = useState('');
  const [title, setTitle] = useState<string>();
  const [pin, setPin] = useState<Point>();
  const [categoryOverride, setCategoryOverride] = useState<Category>();
  const [hazardOverride, setHazardOverride] = useState<boolean>();
  const [photo, setPhoto] = useState<File>();
  const [repairPhoto, setRepairPhoto] = useState<File>();
  const [wards, setWards] = useState<Wards>();
  const [boundaryError, setBoundaryError] = useState(false);
  const [loadingCases, setLoadingCases] = useState(true);
  const [caseError, setCaseError] = useState('');
  const [reportError, setReportError] = useState('');
  const [notice, setNotice] = useState('');
  const [details, setDetails] = useState('');
  const [pending, setPending] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [photoMessage, setPhotoMessage] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const heading = useRef<HTMLHeadingElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuArea = useRef<HTMLDivElement>(null);
  const heroPrompt = useRef<HTMLTextAreaElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const newestPhoto = useRef<File | undefined>(undefined);
  const draftState = useRef({hasDraft:false,hasPin:false});

  const issue = cases.find(({id}) => id === selectedId) ?? cases[0];
  const suggestion = suggestText(description);
  const category = categoryOverride ?? suggestion.category;
  const hazard = hazardOverride ?? false;
  const ward = findWard(wards,pin);
  const duplicate = pin && category !== 'Other' && cases.find((item) => item.status !== 'Resolved' && item.category === category && distanceMeters(item.pin,pin) < 75);
  const queue = [...cases].sort((a,b) => Number(a.status === 'Resolved') - Number(b.status === 'Resolved') || priority(b).score - priority(a).score);
  const view = screen === 'Ward dashboard' || screen === 'Public records' ? screen : 'Resident tracker';
  const inReport = screen === 'location' || screen === 'review';
  const isHome = screen === 'home';
  const menuLinks = isHome || inReport || !issue ? links.slice(0,1) : links;
  const loadWards = inReport && !wards;
  draftState.current = {hasDraft:Boolean(description.trim()),hasPin:Boolean(ward)};

  useEffect(() => {
    if (!loadWards) return;
    const controller = new AbortController();
    void fetch(asset('bengaluru-wards.geojson'),{signal:controller.signal}).then(async (response) => {
      if (!response.ok) throw new Error('Boundaries not available');
      setWards(await response.json() as Wards);
      setBoundaryError(false);
    }).catch(() => { if (!controller.signal.aborted) setBoundaryError(true); });
    return () => controller.abort();
  }, [loadWards]);

  useEffect(() => { void refreshCases(); }, []);
  useEffect(() => {
    const onPop = () => {
      setShowMenu(false);
      setScreen(browserScreen(draftState.current.hasDraft,draftState.current.hasPin));
    };
    addEventListener('popstate',onPop);
    return () => removeEventListener('popstate',onPop);
  }, []);
  useEffect(() => {
    window.scrollTo(0,0);
    if (screen !== 'home') heading.current?.focus({preventScroll:true});
  }, [screen]);
  useEffect(() => {
    if (!showMenu) return;
    const outside = (event: PointerEvent) => { if (!menuArea.current?.contains(event.target as Node)) setShowMenu(false); };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowMenu(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return () => {
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('keydown',escape);
    };
  }, [showMenu]);
  useEffect(() => {
    if (playing) void video.current?.play().catch(() => setPlaying(false));
    else video.current?.pause();
  }, [playing, isHome]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''),4500);
    return () => clearTimeout(timer);
  }, [notice]);

  async function refreshCases() {
    setLoadingCases(true);
    setCaseError('');
    try { setCases(await getCases()); }
    catch (error) { setCaseError((error as Error).message); }
    finally { setLoadingCases(false); }
  }

  function navigate(next: Screen) {
    setShowMenu(false);
    setScreen(next);
    const hash = hashes[next];
    const nextUrl = `${location.pathname}${location.search}${hash}`;
    if (location.hash !== hash) history.pushState(null,'',nextUrl);
  }

  function startDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!description.trim()) {
      heroPrompt.current?.focus();
      return;
    }
    setReportError('');
    navigate('location');
  }

  function selectIssue(id: string) {
    setSelectedId(id);
    setDetails('');
    setRepairPhoto(undefined);
    setCaseError('');
  }

  function choosePhoto(file: File | undefined) {
    newestPhoto.current = file;
    setPhoto(file);
    setPhotoMessage('');
  }

  async function analyzePhoto() {
    if (!photo || analyzing) return;
    const original = photo;
    setAnalyzing(true);
    setPhotoMessage('Loading the model and analyzing the image…');
    try {
      const result = await suggestPhoto(original);
      if (newestPhoto.current !== original) return;
      if (!result) { setPhotoMessage('No confident match. Describe the issue or select a category.'); return; }
      setCategoryOverride(result.category);
      setTitle(result.title);
      setDescription((current) => current.trim() ? current : result.description);
      setPhotoMessage('Photo suggestion added. Check the category and description before submitting.');
    } catch {
      if (newestPhoto.current === original) setPhotoMessage('Photo analysis is unavailable here. You can still submit the report.');
    } finally { setAnalyzing(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pin || !ward || pending) return;
    setPending(true);
    setReportError('');
    try {
      const photoUrl = photo ? await uploadPhoto(photo) : undefined;
      const issue = await createCase({title:(title ?? suggestion.title).trim(),description:description.trim(),category,pin,hazard,photo:photoUrl});
      setCases((current) => [issue,...current.filter(({id}) => id !== issue.id)]);
      selectIssue(issue.id);
      setDescription('');
      setTitle(undefined);
      setCategoryOverride(undefined);
      setHazardOverride(undefined);
      choosePhoto(undefined);
      if (fileInput.current) fileInput.current.value = '';
      setPin(undefined);
      navigate('Resident tracker');
      setNotice(`Report ${caseId(issue.id)} saved`);
    } catch (error) { setReportError((error as Error).message); }
    finally { setPending(false); }
  }

  async function apply(action: Action, image?: File) {
    if (!issue || pending) return;
    setPending(true);
    setCaseError('');
    try {
      const operation = image ? {type:'resolve' as const,value:await uploadPhoto(image)} : action;
      const updated = await changeCase(issue,operation);
      setCases((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNotice(updated.timeline.at(-1)?.message ?? 'Case updated');
      if (action.type === 'details') setDetails('');
      if (action.type === 'resolve') setRepairPhoto(undefined);
    } catch (error) { setCaseError((error as Error).message); }
    finally { setPending(false); }
  }

  const navigation = <header className={`site-nav ${isHome ? 'home-nav' : 'app-nav'}`}>
    <button className="wordmark" type="button" onClick={() => navigate('home')} aria-label="CIVICORE home">civicore<span>.</span></button>
    <div className="menu-area" ref={menuArea}>
      <button ref={menuButton} className="app-menu-button" type="button" aria-label={showMenu ? 'Close navigation' : 'Open navigation'} aria-controls="app-menu" aria-expanded={showMenu} onClick={() => setShowMenu(!showMenu)}>{showMenu ? <X size={22} /> : <Menu size={22} />}</button>
      {showMenu && <nav id="app-menu" className="app-menu" aria-label="Main navigation">
        {menuLinks.map(({screen:next,label,icon:Icon}) => <button key={next} type="button" onClick={() => navigate(next)} aria-current={screen === next ? 'page' : undefined}><Icon size={17} /> {label}</button>)}
      </nav>}
    </div>
  </header>;

  return <main className={isHome ? 'app-home' : 'app-inner'}>
    {isHome ? <section className="hero" aria-label="CIVICORE Bengaluru">
      <div className="hero-media" aria-hidden="true"><video ref={video} src={asset('civicore-hero.mp4')} poster={asset('civicore-hero.webp')} muted playsInline autoPlay={playing} loop /></div>
      <div className="hero-wash" aria-hidden="true" />
      <div className="hero-frame">
        {navigation}
        <div className="hero-body">
          <p className="eyebrow"><MapPin size={14} /> Bengaluru</p>
          <h1>Report it. Track it.</h1>
          <p className="hero-subtitle">Tell us what needs fixing in your neighbourhood.</p>
          <form className="prompt-card" onSubmit={startDraft}>
            <label className="sr-only" htmlFor="hero-report">Describe the civic issue</label>
            <textarea ref={heroPrompt} id="hero-report" className="hero-prompt" value={description} maxLength={700} required placeholder={example} onChange={(event) => { setDescription(event.target.value); setCategoryOverride(undefined); setTitle(undefined); }} />
            <div className="prompt-actions">
              <span className="hero-suggestion">{description.trim() && category !== 'Other' && <><Sparkles size={15} /> {category} suggested</>}</span>
              <button type="submit" className="dark-button main-cta">Continue <ArrowRight size={17} /></button>
            </div>
          </form>
        </div>
        <div className="hero-footer">
          <button className="film-button" type="button" aria-label={playing ? 'Pause background video' : 'Play background video'} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={15} /> : <Play size={15} />}</button>
        </div>
      </div>
    </section> : <>
      {navigation}
      {inReport ? <section className="flow-shell" aria-labelledby="flow-title">
        <button className="text-back" type="button" disabled={pending} onClick={() => navigate(screen === 'location' ? 'home' : 'location')}><ArrowLeft size={17} /> {screen === 'location' ? 'Edit complaint' : 'Back to location'}</button>
        <header className="flow-header">
          <p className="eyebrow">Step {screen === 'location' ? '1' : '2'} of 2</p>
          <h1 id="flow-title" tabIndex={-1} ref={heading}>{screen === 'location' ? 'Where is the issue?' : 'Review your report'}</h1>
          {screen === 'location' && <p>Search for a ward or tap the map to drop a pin.</p>}
        </header>
        {screen === 'location' ? <div className="surface flow-card">
          {boundaryError && <p className="form-error" role="alert">Ward data couldn’t load. Go back and open the report again to retry.</p>}
          <Suspense fallback={<p role="status">Loading Bengaluru map…</p>}><WardMap pin={pin} wards={wards} onChange={setPin} /></Suspense>
          {pin && <div className={`location-result ${ward ? '' : 'location-invalid'}`}>
            <MapPin size={17} /><span>{ward ? <strong>{wardLabel(ward)}</strong> : wards ? 'Move the pin inside a Bengaluru ward.' : 'Loading ward boundaries…'}</span>
          </div>}
          <div className="flow-actions"><button className="dark-button" type="button" disabled={!ward} onClick={() => navigate('review')}>Review report <ArrowRight size={17} /></button></div>
        </div> : <form className="surface flow-card" onSubmit={submit}>
          {ward && <div className="report-ward"><MapPin size={17} /><strong>{wardLabel(ward)}</strong><button className="inline-link" type="button" disabled={pending} onClick={() => navigate('location')}>Change</button></div>}
          <label className="field">Complaint <textarea value={description} placeholder={example} maxLength={700} required onChange={(event) => setDescription(event.target.value)} /></label>
          <label className="field">Report title <input value={title ?? (description.trim() ? suggestion.title : '')} required maxLength={100} placeholder="Enter a short title" onChange={(event) => setTitle(event.target.value)} /></label>
          <label className="field">Category <select value={category} onChange={(event) => setCategoryOverride(event.target.value as Category)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
          <details className="disclosure optional-fields">
            <summary>More options <ChevronDown size={17} /></summary>
            <div className="disclosure-body">
              <p className="assist-hint"><Sparkles size={14} /> Suggested team · {department[category]}</p>
              <label className="check-line"><input type="checkbox" checked={hazard} onChange={(event) => setHazardOverride(event.target.checked)} /> Immediate safety hazard</label>
              {suggestion.hazard && !hazard && <p className="assist-hint">Your description mentions a possible hazard. Check the box if it applies.</p>}
              <label className="upload-label"><Upload size={17} /><span>{photo?.name ?? 'Attach a photo (optional)'}</span><input ref={fileInput} className="sr-only" type="file" accept="image/*" onChange={(event) => choosePhoto(event.target.files?.[0])} /></label>
              {photo && <div className="photo-tools">
                <button type="button" className="outline-button" disabled={analyzing} onClick={analyzePhoto}><Sparkles size={15} /> Analyze photo</button>
                <button type="button" className="inline-link" onClick={() => { choosePhoto(undefined); if (fileInput.current) fileInput.current.value = ''; }}>Remove</button>
                <p>First use downloads about 170 MB. Photo analysis runs on this device.</p>
              </div>}
              {photoMessage && <p className="assist-hint" role="status">{photoMessage}</p>}
            </div>
          </details>
          {duplicate && <div className="duplicate-note"><p>Possible duplicate within 75 m</p><button className="inline-link" type="button" disabled={pending} onClick={() => { selectIssue(duplicate.id); navigate('Resident tracker'); }}>View nearby case <ArrowRight size={15} /></button></div>}
          {reportError && <p role="alert" className="form-error">{reportError}</p>}
          <div className="flow-actions"><p>Saved privately in CIVICORE.</p><button className="dark-button" type="submit" disabled={pending || !ward || !description.trim()}>{pending ? 'Saving…' : 'Submit report'} <ArrowRight size={17} /></button></div>
        </form>}
      </section> : <section className="workspace container app-workspace" aria-labelledby="workspace-title">
        <button className="text-back" type="button" onClick={() => navigate('home')}><ArrowLeft size={17} /> Home</button>
        <header className="flow-header workspace-header">
          <h1 id="workspace-title" ref={heading} tabIndex={-1}>{view === 'Resident tracker' ? 'My reports' : view}</h1>
          {view !== 'Public records' && <button className="outline-button" type="button" onClick={refreshCases}>Refresh</button>}
        </header>
      {caseError && view !== 'Public records' && <p className="form-error" role="alert">{caseError}</p>}

      {view === 'Public records' ? <article className="surface spending">
        <p className="eyebrow">Government source documents</p><h3>Bengaluru public works</h3>
        <p>These published BBMP budget figures are historical citywide estimates for 2025–26. Case-level spending requires a payment record tied to the work.</p>
        <div className="figures" aria-label="BBMP 2025–26 budget estimates">
          <div><span>Development works</span><strong>₹12,952.20 cr</strong></div>
          <div><span>Operations and maintenance</span><strong>₹1,968.70 cr</strong></div>
          <div><span>Solid waste management</span><strong>₹1,400 cr</strong></div>
        </div>
        <div className="public-links">
          <a href={citySources.budget} target="_blank" rel="noreferrer"><strong>BBMP budget 2025–26</strong><span>Published estimates · page 150 <ArrowUpRight size={15} /></span></a>
          <a href={citySources.procurement} target="_blank" rel="noreferrer"><strong>Karnataka Public Procurement Portal</strong><span>Official tender search <ArrowUpRight size={15} /></span></a>
          <a href={citySources.tender} target="_blank" rel="noreferrer"><strong>Greater Bengaluru GIS master plan</strong><span>Official tender · GBA/2025-26/SE0022 <ArrowUpRight size={15} /></span></a>
          <a href={citySources.boundaries} target="_blank" rel="noreferrer"><strong>Greater Bengaluru delimitation maps</strong><span>Official city corporation maps <ArrowUpRight size={15} /></span></a>
        </div>
      </article> : !issue ? <div className="surface empty">
        <MapPin size={25} /><h3>{loadingCases ? 'Loading saved reports…' : 'No reports to show yet'}</h3>
        <p>{loadingCases ? 'Checking the report database.' : 'Start by describing a Bengaluru civic issue and selecting the location.'}</p>
        {!loadingCases && <button className="dark-button" onClick={() => navigate('home')}>Report an issue <ArrowRight size={16} /></button>}
      </div> : <>
        {cases.length > 1 && view === 'Resident tracker' && <label className="field tracker-picker">Choose a report
          <select value={issue.id} onChange={(event) => selectIssue(event.target.value)}>
            {cases.map((item) => <option value={item.id} key={item.id}>{item.title} · {caseId(item.id)}</option>)}
          </select>
        </label>}
        {view === 'Ward dashboard' && <details className="surface disclosure queue">
          <summary>Ward queue <span className="status">{queue.filter(({status}) => status !== 'Resolved').length} open</span><ChevronDown size={17} /></summary>
          <div className="disclosure-body queue-list">{queue.map((item) => <button type="button" key={item.id} aria-current={item.id === issue.id ? 'true' : undefined} onClick={() => selectIssue(item.id)}>
            <span><strong>{item.title}</strong><small>{wardLabel(item.ward)} · {item.status}</small></span><span className={`status ${priority(item).level === 'High' ? 'status-high' : ''}`}>{priority(item).level}</span>
          </button>)}</div>
        </details>}
        <div className="tracker-stack" key={issue.id}>
          <article className="surface tracker-summary">
            <div className="case-header"><div><p className="eyebrow">{caseId(issue.id)} · {issue.category}</p><h2>{issue.title}</h2></div><span className="status">{issue.status}</span></div>
            <p className="tracker-ward"><MapPin size={16} /> {wardLabel(issue.ward)}</p>
            <p className="latest-update"><strong>Latest update</strong><span>{issue.timeline.at(-1)?.message}</span></p>
          </article>
          <details className="surface disclosure">
            <summary>Report details <ChevronDown size={17} /></summary>
            <div className="disclosure-body">
              <p className="case-description">{issue.description}</p>
              <dl className="case-metadata"><div><dt>Ward</dt><dd>{wardLabel(issue.ward)}</dd></div><div><dt>Suggested team</dt><dd>{issue.department}</dd></div></dl>
              {issue.photo && <figure className="evidence"><img src={issue.photo} alt="Resident’s submitted evidence" loading="lazy" /><figcaption>Report photo</figcaption></figure>}
              {issue.repairPhoto && <figure className="evidence"><img src={issue.repairPhoto} alt="Repair completion evidence" loading="lazy" /><figcaption>Most recent completion photo</figcaption></figure>}
            </div>
          </details>
          <details className="surface disclosure">
            <summary>Case timeline <ChevronDown size={17} /></summary>
            <div className="disclosure-body"><ol className="timeline">{issue.timeline.map(({date,message},index) => <li key={index}>{message}<time dateTime={date}>{showDate.format(new Date(date))} IST</time></li>)}</ol></div>
          </details>
          <div className="case-aside">
            {view === 'Ward dashboard' ? <article className="surface">
              <div className="case-header"><h3>Ward actions</h3><span className={`status ${priority(issue).level === 'High' ? 'status-high' : ''}`}>{priority(issue).level} priority</span></div>
              <p>{priority(issue).reason}. This queue is internal to CIVICORE.</p>
              <label className="field">Team <select value={issue.department} disabled={pending || issue.status === 'Resolved'} onChange={(event) => apply({type:'route',value:event.target.value})}>{departments.map((item) => <option key={item}>{item}</option>)}</select></label>
              {issue.status !== 'Resolved' && <div className="action-row">
                {['Submitted','Reopened'].includes(issue.status) && <button disabled={pending} className="dark-button" onClick={() => apply({type:'assign'})}>Assign case <ArrowRight size={16} /></button>}
                {issue.status !== 'Awaiting details' && <button disabled={pending} className="outline-button" onClick={() => apply({type:'request'})}>Request details</button>}
                {!issue.escalated && <button disabled={pending} className="outline-button" onClick={() => apply({type:'escalate'})}>Escalate</button>}
              </div>}
              {issue.status === 'Assigned' && <div className="repair-actions">
                <label className="field">Completion photo <input type="file" accept="image/*" onChange={(event) => setRepairPhoto(event.target.files?.[0])} /></label>
                <button className="dark-button section-action" disabled={pending || !repairPhoto} onClick={() => apply({type:'resolve',value:''},repairPhoto)}>Resolve case <Check size={16} /></button>
              </div>}
            </article> : <details className="surface disclosure" open={issue.status === 'Awaiting details' || undefined}>
              <summary>Resident actions <ChevronDown size={17} /></summary>
              <div className="disclosure-body">
              <p>{issue.confirmations} confirmations</p>
              {issue.status === 'Resolved' ? <button className="outline-button section-action" disabled={pending} onClick={() => apply({type:'reopen'})}>Reopen case</button> : <button className="dark-button section-action" disabled={pending || issue.confirmations >= 2} onClick={() => apply({type:'confirm'})}>Record a confirmation <Plus size={16} /></button>}
              {issue.status === 'Awaiting details' && <form className="repair-actions" onSubmit={(event) => { event.preventDefault(); void apply({type:'details',value:details}); }}>
                <label className="field">Additional details <textarea value={details} required maxLength={400} onChange={(event) => setDetails(event.target.value)} /></label>
                <button type="submit" disabled={pending} className="outline-button section-action">Send details</button>
              </form>}
              </div>
            </details>}
          </div>
        </div>
      </>}
      </section>}
    </>}
    <div className={`toast ${notice ? 'visible' : ''}`} role="status">{notice && <><Check size={17} /> {notice}</>}</div>
  </main>;
}
