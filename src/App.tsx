import { type FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowDownRight, ArrowRight, ArrowUpRight, Camera, Check, ClipboardList, Clock3, FileText, Layers, MapPin, Menu, Pause, Play, Plus, Sparkles, Upload, X } from 'lucide-react';
import WardMap from './Map';
import { caseId, categories, department, departments, priority, type Action, type Category, type CivicCase } from './cases';
import { distanceMeters, findWard, wardLabel, wardSource, type Point, type Wards } from './geo';
import { changeCase, createCase, getCases, uploadPhoto } from './api';
import { suggestPhoto, suggestText } from './assist';

type View = 'Resident tracker' | 'Ward dashboard' | 'Public records';
const views: View[] = ['Resident tracker','Ward dashboard','Public records'];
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
  const [view, setView] = useState<View>('Resident tracker');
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
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const newestPhoto = useRef<File | undefined>(undefined);

  const issue = cases.find(({id}) => id === selectedId) ?? cases[0];
  const suggestion = suggestText(description);
  const category = categoryOverride ?? suggestion.category;
  const hazard = hazardOverride ?? false;
  const ward = findWard(wards,pin);
  const duplicate = pin && category !== 'Other' && cases.find((item) => item.status !== 'Resolved' && item.category === category && distanceMeters(item.pin,pin) < 75);
  const queue = [...cases].sort((a,b) => Number(a.status === 'Resolved') - Number(b.status === 'Resolved') || priority(b).score - priority(a).score);
  const corporations = ['Central','East','North','South','West'].map((name) => [name,wards?.features.filter(({properties}) => properties.corporation === name).length] as const);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(asset('bengaluru-wards.geojson'),{signal:controller.signal}).then(async (response) => {
      if (!response.ok) throw new Error('Boundaries not available');
      setWards(await response.json() as Wards);
    }).catch(() => { if (!controller.signal.aborted) setBoundaryError(true); });
    return () => controller.abort();
  }, []);

  useEffect(() => { void refreshCases(); }, []);
  useEffect(() => {
    if (playing) void video.current?.play().catch(() => setPlaying(false));
    else video.current?.pause();
  }, [playing]);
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

  function showReport(addPhoto = false) {
    setShowMenu(false);
    setReportError('');
    dialog.current?.showModal();
    if (addPhoto) fileInput.current?.click();
  }

  function openWorkspace(next: View) {
    setView(next);
    setShowMenu(false);
    document.getElementById('workspace')?.scrollIntoView({behavior:'instant'});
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
      dialog.current?.close();
      openWorkspace('Resident tracker');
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

  return <main>
    <section className="hero" aria-label="CIVICORE Bengaluru">
      <div className="hero-media" aria-hidden="true"><video ref={video} src={asset('bengaluru-road.mp4')} poster={asset('bengaluru-road.webp')} muted playsInline autoPlay={playing} loop /></div>
      <div className="hero-wash" aria-hidden="true" />
      <div className="hero-frame">
        <header className="site-nav">
          <a className="wordmark" href="#" aria-label="CIVICORE home">civicore<span>.</span></a>
          <nav className={`nav-links ${showMenu ? 'is-open' : ''}`} aria-label="Main navigation">
            <a href="#city-map" onClick={() => setShowMenu(false)}>Bengaluru map</a>
            <button type="button" onClick={() => openWorkspace('Ward dashboard')}>Ward dashboard</button>
            <button type="button" onClick={() => openWorkspace('Public records')}>Public records</button>
          </nav>
          <div className="nav-actions">
            <button className="dark-button nav-cta" type="button" onClick={() => showReport()}>Report an issue <ArrowDownRight size={15} /></button>
            <button className="nav-menu" aria-label={showMenu ? 'Close navigation' : 'Open navigation'} aria-expanded={showMenu} onClick={() => setShowMenu(!showMenu)}>{showMenu ? <X size={20} /> : <Menu size={20} />}</button>
          </div>
        </header>

        <div className="hero-body">
          <p className="eyebrow"><MapPin size={14} /> CIVICORE · Bengaluru</p>
          <h1>Report it. Track it.</h1>
          <p className="hero-subtitle">Tell us what’s wrong on your street. We’ll draft the report and find the ward from your map pin.</p>
          <form className="prompt-card" onSubmit={(event) => { event.preventDefault(); showReport(); }}>
            <label className="sr-only" htmlFor="hero-report">Describe the civic issue</label>
            <textarea id="hero-report" className="hero-prompt" value={description} maxLength={700} placeholder={example} onChange={(event) => { setDescription(event.target.value); setCategoryOverride(undefined); setTitle(undefined); }} />
            <div className="prompt-actions">
              <div className="prompt-tools">
                <button type="button" className="glass-icon" aria-label="Add a location" title="Add a location" onClick={() => showReport()}><MapPin size={18} /></button>
                <button type="button" className="glass-icon" aria-label="Add a photo" title="Add a photo" onClick={() => showReport(true)}><Camera size={18} /></button>
                {description.trim() && <span className="hero-suggestion"><Sparkles size={15} /> {category === 'Other' ? 'Draft ready to review' : `${category} suggested`}</span>}
              </div>
              <button type="submit" className="dark-button main-cta">Draft report <ArrowRight size={17} /></button>
            </div>
          </form>
        </div>

        <div className="hero-footer">
          <div><span className="hero-location"><MapPin size={13} /> Cubbon Park Road, Karnataka</span><p>Bengaluru</p></div>
          <div className="hero-controls">
            <button className="film-button" type="button" aria-label={playing ? 'Pause background video' : 'Play background video'} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={15} /> : <Play size={15} />}</button>
            <a className="film-button demo-link" href="#city-map">Explore the city <ArrowDown size={15} /></a>
          </div>
        </div>
      </div>
    </section>

    <section className="workspace container city-section" id="city-map" aria-labelledby="city-title">
      <div className="workspace-header">
        <div><p className="eyebrow"><Layers size={15} /> Greater Bengaluru</p><h2 id="city-title">Find your ward.</h2><p>Explore streets and neighbourhoods across Bengaluru’s five city corporations. Search for a ward or zoom in on the map.</p></div>
        <button className="outline-button" onClick={() => showReport()}><Plus size={17} /> New report</button>
      </div>
      {boundaryError && <p className="form-error">Ward boundaries could not load. Refresh the page to try again.</p>}
      <WardMap wards={wards} explorer />
      <div className="corporations" aria-label="Wards by city corporation">
        {corporations.map(([name,count]) => <div key={name}><span>{name}</span><strong>{count ?? '…'}</strong><small>wards</small></div>)}
      </div>
    </section>

    <section className="workspace container cases-section" id="workspace" aria-labelledby="workspace-title">
      <div className="workspace-header">
        <div><p className="eyebrow"><ClipboardList size={15} /> Bengaluru pilot</p><h2 id="workspace-title">Follow your report.</h2><p>See your reports, review priority, and document a repair as it moves through CIVICORE.</p></div>
        <button className="outline-button" onClick={refreshCases}>Refresh cases</button>
      </div>
      <div className="view-nav" aria-label="Case views">
        {views.map((item,index) => { const Icon = [MapPin,ClipboardList,FileText][index]; return <button type="button" key={item} aria-pressed={item === view} onClick={() => setView(item)}><Icon size={17} /> {item}</button>; })}
      </div>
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
        {!loadingCases && <button className="dark-button" onClick={() => showReport()}>Report an issue <ArrowRight size={16} /></button>}
      </div> : <>
        {(cases.length > 1 || view === 'Ward dashboard') && <section className="surface queue" aria-label={view === 'Ward dashboard' ? 'Prioritized ward queue' : 'Saved reports'}>
          <div className="case-header"><h3>{view === 'Ward dashboard' ? 'Ward queue' : 'Saved reports'}</h3><span className="status">{queue.filter(({status}) => status !== 'Resolved').length} open</span></div>
          <div className="queue-list">{(view === 'Ward dashboard' ? queue : cases).map((item) => <button type="button" key={item.id} aria-current={item.id === issue.id ? 'true' : undefined} onClick={() => selectIssue(item.id)}>
            <span><strong>{item.title}</strong><small>{wardLabel(item.ward)} · {item.status}</small></span><span className={`status ${priority(item).level === 'High' ? 'status-high' : ''}`}>{priority(item).level}</span>
          </button>)}</div>
        </section>}
        <div className="case-grid">
          <article className="surface">
            <div className="case-header"><div><p className="eyebrow">{caseId(issue.id)} · {issue.category}</p><h3>{issue.title}</h3></div><span className="status">{issue.status}</span></div>
            <p className="case-description">{issue.description}</p>
            <WardMap key={issue.id} pin={issue.pin} wards={wards} />
            <dl className="case-metadata">
              <div><dt>Ward</dt><dd>{wardLabel(issue.ward)}</dd></div>
              <div><dt>Suggested team</dt><dd>{issue.department}</dd></div>
            </dl>
            {issue.photo && <figure className="evidence"><img src={issue.photo} alt="Resident’s submitted evidence" loading="lazy" /><figcaption>Report photo</figcaption></figure>}
            {issue.repairPhoto && <figure className="evidence"><img src={issue.repairPhoto} alt="Repair completion evidence" loading="lazy" /><figcaption>Most recent completion photo</figcaption></figure>}
          </article>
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
            </article> : <article className="surface">
              <div className="case-header"><h3>Resident actions</h3><span className="status">{issue.confirmations} confirmations</span></div>
              {issue.status === 'Resolved' ? <button className="outline-button section-action" disabled={pending} onClick={() => apply({type:'reopen'})}>Reopen case</button> : <button className="dark-button section-action" disabled={pending || issue.confirmations >= 2} onClick={() => apply({type:'confirm'})}>Record a confirmation <Plus size={16} /></button>}
              {issue.status === 'Awaiting details' && <form className="repair-actions" onSubmit={(event) => { event.preventDefault(); void apply({type:'details',value:details}); }}>
                <label className="field">Additional details <textarea value={details} required maxLength={400} onChange={(event) => setDetails(event.target.value)} /></label>
                <button type="submit" disabled={pending} className="outline-button section-action">Send details</button>
              </form>}
            </article>}
            <article className="surface">
              <div className="case-header"><h3>Case timeline</h3><Clock3 size={19} /></div>
              <ol className="timeline">{issue.timeline.map(({date,message},index) => <li key={index}>{message}<time dateTime={date}>{showDate.format(new Date(date))} IST</time></li>)}</ol>
            </article>
          </div>
        </div>
      </>}
    </section>

    <footer className="footer container">
      <span className="wordmark">civicore<span>.</span></span>
      <p>A Bengaluru prototype by Team Epstein.</p>
      <div><a href={citySources.government} target="_blank" rel="noreferrer">Greater Bengaluru Authority <ArrowUpRight size={14} /></a><a href={wardSource} target="_blank" rel="noreferrer">Ward dataset <ArrowUpRight size={14} /></a></div>
    </footer>
    <p className="container media-credit"><a href="https://commons.wikimedia.org/wiki/File:Cubbon_Park_Road.jpg">Cubbon Park Road</a> by Augustus Binu / www.dreamsparrow.net · animated from the original · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a></p>

    <dialog ref={dialog} className="report-dialog bengaluru-dialog" aria-labelledby="report-title" onClick={(event) => { if (event.target === event.currentTarget && !pending) dialog.current?.close(); }} onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <form className="report-form" onSubmit={submit}>
        <button className="dialog-close" type="button" disabled={pending} aria-label="Close report form" onClick={() => dialog.current?.close()}><X size={21} /></button>
        <p className="eyebrow"><Sparkles size={14} /> Bengaluru · Assisted draft</p>
        <h2 id="report-title">Review your report</h2>
        <div className="report-grid">
          <div>
            <WardMap pin={pin} wards={wards} onChange={setPin} />
            <div className={`location-result ${pin && !ward ? 'location-invalid' : ''}`}>
              <MapPin size={17} />
              <span>{ward ? <><strong>{wardLabel(ward)}</strong><small>{ward.nameKn} · {ward.zone}</small></> : pin ? wards ? 'This pin is outside a mapped Bengaluru ward. Move it inside a ward.' : 'Loading ward boundaries…' : 'Select the issue location to fill its ward and corporation.'}</span>
            </div>
          </div>
          <div>
            <label className="field">What happened? <textarea autoFocus value={description} placeholder={example} maxLength={700} required onChange={(event) => setDescription(event.target.value)} /></label>
            <label className="field">Report title <input value={title ?? (description.trim() ? suggestion.title : '')} required maxLength={100} placeholder="Enter a short title" onChange={(event) => setTitle(event.target.value)} /></label>
            <label className="field">Issue category <select value={category} onChange={(event) => setCategoryOverride(event.target.value as Category)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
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
        </div>
        {duplicate && <div className="duplicate-note"><p>Possible duplicate within 75 m · {caseId(duplicate.id)}</p><button className="inline-link" type="button" disabled={pending} onClick={() => { selectIssue(duplicate.id); dialog.current?.close(); openWorkspace('Resident tracker'); }}>View nearby case <ArrowRight size={15} /></button></div>}
        {reportError && <p role="alert" className="form-error">{reportError}</p>}
        <div className="report-footer"><p>Reports are saved privately in CIVICORE. Use a public issue location and avoid personal details in photos.</p><button className="dark-button" type="submit" disabled={pending || !ward || !description.trim()}>{pending ? 'Saving…' : 'Submit report'} <ArrowRight size={16} /></button></div>
      </form>
    </dialog>
    <div className={`toast ${notice ? 'visible' : ''}`} role="status">{notice && <><Check size={17} /> {notice}</>}</div>
  </main>;
}
