import { type FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowDownRight, ArrowLeftRight, ArrowRight, ArrowUpRight, Camera, Check, ChevronDown, CircleHelp, ClipboardList, Clock3, FileText, LocateFixed, MapPin, Menu, Pause, Play, Plus, Upload, X } from 'lucide-react';
import WardMap from './Map';
import { asset, categories, classify, departments, nearby, newCase, priority, readCases, sampleDescription, samplePin, updateCase, writeCases, type Category, type CivicCase } from './cases';

type View = 'Resident tracker' | 'Ward dashboard' | 'Public spending';
const views: View[] = ['Resident tracker', 'Ward dashboard', 'Public spending'];
const caseId = (index: number) => `WRD-42-${String(index + 1).padStart(3, '0')}`;

export default function App() {
  const [cases, setCases] = useState(readCases);
  const [index, setIndex] = useState(0);
  const [view, setView] = useState<View>('Resident tracker');
  const [description, setDescription] = useState('');
  const [pin, setPin] = useState(samplePin);
  const [categoryOverride, setCategoryOverride] = useState<Category>();
  const [hazard, setHazard] = useState(false);
  const [photo, setPhoto] = useState<File>();
  const [repairPhoto, setRepairPhoto] = useState<File>();
  const [confirmationPhoto, setConfirmationPhoto] = useState<File>();
  const [confirmationHazard, setConfirmationHazard] = useState(false);
  const [details, setDetails] = useState('');
  const [notice, setNotice] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [filters, setFilters] = useState('Project');
  const reportDialog = useRef<HTMLDialogElement>(null);
  const reportFile = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const issue = cases[index];
  const ranking = issue && priority(issue);
  const category = categoryOverride ?? classify(description);
  const duplicate = description.trim() ? cases.findIndex((item) => (
    item.status !== 'Resolved' && item.category === category && nearby(item.pin, pin) &&
    (category !== 'Other' || item.description.toLowerCase() === description.trim().toLowerCase())
  )) : -1;
  const hasSuggestedRecord = issue?.category === 'Roads' && nearby(issue.pin, samplePin);
  const queue = cases.map((item, caseIndex) => ({ item, caseIndex, rank: priority(item) }))
    .sort((a, b) => Number(a.item.status === 'Resolved') - Number(b.item.status === 'Resolved') || b.rank.score - a.rank.score);

  useEffect(() => writeCases(cases), [cases]);
  useEffect(() => {
    if (playing) void video.current?.play().catch(() => setPlaying(false));
    else video.current?.pause();
  }, [playing]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function changeIssue(changes: Partial<CivicCase>, event: string) {
    setCases((current) => current.map((item, itemIndex) => itemIndex === index ? updateCase(item, changes, event) : item));
    setNotice(event);
  }

  function openReport() {
    setShowMenu(false);
    reportDialog.current?.showModal();
  }

  function openWorkspace(next: View = 'Resident tracker') {
    setView(next);
    setShowMenu(false);
    document.getElementById('workspace')?.scrollIntoView({ behavior: 'instant' });
  }

  function publishReport(event: FormEvent) {
    event.preventDefault();
    if (!description.trim()) return;
    const created = newCase(description.trim(), category, pin, hazard);
    if (photo) created.reportPhoto = URL.createObjectURL(photo);
    setIndex(cases.length);
    setCases((current) => [...current, created]);
    setDescription('');
    clearReportPhoto();
    setCategoryOverride(undefined);
    setHazard(false);
    reportDialog.current?.close();
    setNotice('Report submitted');
    openWorkspace();
  }

  function loadSample() {
    setDescription(sampleDescription);
    setPin(samplePin);
    setCategoryOverride(undefined);
    setHazard(false);
    clearReportPhoto();
    openReport();
  }

  function clearReportPhoto() {
    setPhoto(undefined);
    if (reportFile.current) reportFile.current.value = '';
  }

  function confirmIssue() {
    if (!issue || issue.confirmations >= 2 || issue.status === 'Resolved') return;
    changeIssue({
      confirmations: issue.confirmations + 1,
      subscribed: true,
      hazard: issue.hazard || confirmationHazard,
      ...(confirmationPhoto ? { confirmationPhoto: URL.createObjectURL(confirmationPhoto) } : {}),
    }, `Resident ${issue.confirmations + 2} confirmed the issue`);
    setConfirmationPhoto(undefined);
    setConfirmationHazard(false);
  }

  function showDuplicate() {
    chooseCase(duplicate);
    if (photo) setConfirmationPhoto(photo);
    setConfirmationHazard(hazard);
    clearReportPhoto();
    setDescription('');
    setHazard(false);
    setCategoryOverride(undefined);
    reportDialog.current?.close();
    openWorkspace();
    setNotice('Opened the matching case');
  }

  function chooseCase(caseIndex: number) {
    setIndex(caseIndex);
    setRepairPhoto(undefined);
    setConfirmationPhoto(undefined);
    setConfirmationHazard(false);
    setDetails('');
  }

  function resolveIssue(useSample: boolean) {
    const image = useSample ? asset('repair.webp') : repairPhoto && URL.createObjectURL(repairPhoto);
    if (!image) return;
    changeIssue({ status: 'Resolved', repairPhoto: image }, 'Crew posted completion evidence and resolved the case');
    setRepairPhoto(undefined);
  }

  return (
    <main>
      <section className="hero" aria-label="CIVICORE reporting">
        <div className="hero-media" aria-hidden="true">
          <video ref={video} src={asset('ward-road.mp4')} poster={asset('ward-road.webp')} muted playsInline autoPlay={playing} loop />
        </div>
        <div className="hero-wash" aria-hidden="true" />
        <div className="hero-frame">
          <header className="site-nav">
            <a className="wordmark" href="#" aria-label="CIVICORE home">civicore<span>.</span></a>
            <nav className={`nav-links ${showMenu ? 'is-open' : ''}`} aria-label="Main navigation">
              <a href="#how-it-works" onClick={() => setShowMenu(false)}>How it works</a>
              <button type="button" onClick={() => openWorkspace('Ward dashboard')}>Ward dashboard</button>
              <button type="button" onClick={() => openWorkspace('Public spending')}>Public spending</button>
            </nav>
            <div className="nav-actions">
              <button className="dark-button nav-cta" type="button" onClick={openReport}>Report an issue <ArrowDownRight size={15} /></button>
              <button className="nav-menu" aria-label={showMenu ? 'Close navigation' : 'Open navigation'} aria-expanded={showMenu} onClick={() => setShowMenu(!showMenu)}>{showMenu ? <X size={20} /> : <Menu size={20} />}</button>
            </div>
          </header>

          <div className="hero-body">
            <p className="eyebrow"><MapPin size={14} /> Civic reporting &amp; public spending</p>
            <h1>Report it. Track it.</h1>
            <p className="hero-subtitle">Flag a problem in your neighbourhood, follow the repair, and see what the work cost.</p>
            <form className="prompt-card" onSubmit={(event) => { event.preventDefault(); openReport(); }}>
              <label className="sr-only" htmlFor="hero-report">Describe the civic issue</label>
              <textarea id="hero-report" className="hero-prompt" value={description} maxLength={500} placeholder={sampleDescription} onChange={(event) => { setDescription(event.target.value); setCategoryOverride(undefined); }} />
              <div className="prompt-actions">
                <div className="prompt-tools">
                  <button type="button" className="glass-icon" aria-label="Add a location" title="Add a location" onClick={openReport}><MapPin size={18} /></button>
                  <button type="button" className="glass-icon" aria-label="Add a photo" title="Add a photo" onClick={openReport}><Camera size={18} /></button>
                </div>
                <button type="submit" className="dark-button main-cta">Report an issue <ArrowRight size={17} /></button>
              </div>
            </form>
          </div>

          <div className="hero-footer">
            <div><span className="hero-location"><MapPin size={13} /> Ward 42 · Delhi</span><p>Market Road</p></div>
            <div className="hero-controls">
              <button className="film-button" type="button" aria-label={playing ? 'Pause background video' : 'Play background video'} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={15} /> : <Play size={15} />}</button>
              <button className="film-button demo-link" type="button" onClick={() => openWorkspace()}>Explore the demo <ArrowDown size={15} /></button>
            </div>
          </div>
        </div>
      </section>

      <section className="workspace container" id="workspace" aria-labelledby="workspace-title">
        <div className="workspace-header">
          <div>
            <p className="eyebrow"><LocateFixed size={15} /> Interactive demo · Ward 42</p>
            <h2 id="workspace-title">One case, start to finish.</h2>
            <p>Report a pothole, confirm it as two residents, then assign and close the repair as a ward officer.</p>
          </div>
          <button className="outline-button" type="button" onClick={loadSample}><Plus size={17} /> Load sample report</button>
        </div>
        <div className="view-nav" aria-label="Case views">
          {views.map((item, tabIndex) => {
            const Icon = [MapPin, ClipboardList, FileText][tabIndex];
            return <button type="button" key={item} aria-pressed={view === item} onClick={() => setView(item)}><Icon size={17} /> {item}</button>;
          })}
        </div>

        {view === 'Public spending' ? <div className="surface spending">
          <div className="case-header"><div><p className="eyebrow">Illustrative financial record</p><h3>Public works spending</h3></div>
            <label className="filter">View <select value={filters} onChange={(event) => setFilters(event.target.value)}><option>Project</option><option>Roads</option><option>Citywide</option></select><ChevronDown size={15} /></label>
          </div>
          {filters === 'Citywide' ? <p>Citywide totals require comparable payment records. This demo contains one sample project.</p> : <>
            <p>{filters === 'Roads' ? 'Roads category · 1 sample project' : 'Market Road rehabilitation · Tender DEMO-42-RD'}</p>
            <div className="figures">
              <div><span>Contract award</span><strong>₹100 crore</strong></div>
              <div><span>Paid to date</span><strong>₹80 crore</strong></div>
              <div><span>Recorded toll receipts</span><strong>₹12 crore</strong></div>
            </div>
            <p>Receipts equal <strong>15% of payments to date</strong>. Calculating financial ROI requires attributable returns and costs over a defined period.</p>
            <a className="inline-link" href="https://govtprocurement.delhi.gov.in/" target="_blank" rel="noreferrer">Delhi eProcurement portal <ArrowUpRight size={15} /></a>
          </>}
        </div> : !issue ? <div className="surface empty">
          <MapPin size={25} />
          <h3>{view === 'Ward dashboard' ? 'The ward queue is empty' : 'No case to track yet'}</h3>
          <p>Start with the sample pothole on Market Road or report an issue of your own.</p>
          <button className="dark-button" type="button" onClick={loadSample}>Load sample report <ArrowRight size={16} /></button>
        </div> : <>
          {view === 'Ward dashboard' && <section className="surface queue" aria-label="Prioritized ward queue">
            <div className="case-header"><h3>Ward queue</h3><span className="status">{queue.filter(({ item }) => item.status !== 'Resolved').length} open</span></div>
            <div className="queue-list">{queue.map(({ item, caseIndex, rank }) => <button type="button" key={caseId(caseIndex)} aria-current={caseIndex === index ? 'true' : undefined} onClick={() => chooseCase(caseIndex)}><span><strong>{caseId(caseIndex)} · {item.category}</strong><small>{item.status} · {rank.reason}</small></span><span className={`status ${rank.level === 'High' ? 'status-high' : ''}`}>{rank.level}</span></button>)}</div>
          </section>}
          <div className="case-grid">
          <article className="surface">
            {cases.length > 1 && view !== 'Ward dashboard' && <label className="filter case-picker">Case <select aria-label="Choose a case" value={index} onChange={(event) => chooseCase(Number(event.target.value))}>
              {cases.map((item, itemIndex) => <option key={caseId(itemIndex)} value={itemIndex}>{caseId(itemIndex)} · {item.category}</option>)}
            </select><ChevronDown size={15} /></label>}
            <div className="case-header"><div><p className="eyebrow">{caseId(index)} · {issue.category}</p><h3>{issue.category === 'Roads' && nearby(issue.pin, samplePin) ? 'Market Road' : 'Ward 42 case'}</h3></div><span className="status">{issue.status}</span></div>
            <p className="case-description">{issue.description}</p>
            <WardMap pin={issue.pin} />
            <dl className="case-metadata">
              <div><dt>Responsible team</dt><dd>{issue.department}</dd></div>
              <div><dt>Resident confirmations</dt><dd>{issue.confirmations}</dd></div>
            </dl>
            {issue.reportPhoto && <figure className="evidence"><img src={issue.reportPhoto} alt="Evidence submitted by the reporting resident" /><figcaption>Report photo</figcaption></figure>}
            {issue.confirmationPhoto && <figure className="evidence"><img src={issue.confirmationPhoto} alt="Evidence submitted by a confirming resident" /><figcaption>Confirmation photo</figcaption></figure>}
            {issue.status === 'Resolved' && issue.repairPhoto && <figure className="evidence"><img src={issue.repairPhoto} alt="Completion evidence for the road repair" /><figcaption>Completion photo</figcaption></figure>}
          </article>

          <div className="case-aside">
            {view === 'Ward dashboard' ? <article className="surface">
              <div className="case-header"><h3>Ward actions</h3><span className={`status ${ranking.level === 'High' ? 'status-high' : ''}`}>{ranking.level} priority</span></div>
              <p>{ranking.reason}.</p>
              <label className="field">Route to department <select value={issue.department} onChange={(event) => changeIssue({ department: event.target.value }, `Case routed to ${event.target.value}`)}>{departments.map((item) => <option key={item}>{item}</option>)}</select></label>
              {issue.status !== 'Resolved' && <div className="action-row">
                {issue.status !== 'Assigned' && <button className="dark-button" onClick={() => changeIssue({ status: 'Assigned' }, `Officer assigned the case to ${issue.department}`)}>Assign case <ArrowRight size={16} /></button>}
                {issue.status !== 'Awaiting details' && <button className="outline-button" onClick={() => changeIssue({ status: 'Awaiting details' }, 'Officer requested more information')}>Request details</button>}
                {!issue.escalated && <button className="outline-button" onClick={() => changeIssue({ escalated: true }, 'Officer escalated the case')}>Escalate</button>}
              </div>}
              {hasSuggestedRecord && !issue.recordVerified && <div className="action-row"><button className="outline-button" onClick={() => changeIssue({ recordVerified: true }, 'Officer verified the sample public works record')}><FileText size={16} /> Verify work record</button></div>}
              {issue.status === 'Assigned' && <div className="repair-actions">
                <label className="field">Completion photo <input type="file" accept="image/*" onChange={(event) => setRepairPhoto(event.target.files?.[0])} /></label>
                <div className="action-row">
                  <button className="dark-button" disabled={!repairPhoto} onClick={() => resolveIssue(false)}>Resolve case <Check size={16} /></button>
                  <button className="outline-button" onClick={() => resolveIssue(true)}>Use sample photo</button>
                </div>
              </div>}
            </article> : <article className="surface">
              <div className="case-header"><h3>Resident actions</h3><span className="status">{issue.confirmations + 1} affected</span></div>
              {issue.status === 'Resolved' ? <><p>Still experiencing the issue at this location?</p><button className="outline-button section-action" onClick={() => changeIssue({ status: 'Reopened', repairPhoto: undefined, reopened: issue.reopened + 1 }, 'Resident requested that the case be reopened')}><ArrowLeftRight size={16} /> Reopen case</button></> : <>
                <p>{issue.confirmations < 2 ? `Confirm the issue as resident ${issue.confirmations + 2} in the demo.` : 'Both additional demo residents have confirmed this issue.'}</p>
                {issue.confirmations < 2 && <details className="confirmation-evidence"><summary>Add evidence</summary><label className="field">Confirmation photo <input type="file" accept="image/*" onChange={(event) => setConfirmationPhoto(event.target.files?.[0])} /></label></details>}
                <button className="dark-button section-action" disabled={issue.confirmations >= 2} onClick={confirmIssue}>I’m affected too <Plus size={16} /></button>
              </>}
              {issue.status === 'Awaiting details' && <form className="repair-actions" onSubmit={(event) => {
                event.preventDefault();
                if (!details.trim()) return;
                changeIssue({ status: 'Submitted' }, `Resident added details: ${details.trim()}`);
                setDetails('');
              }}><label className="field">Additional details <textarea required maxLength={400} value={details} onChange={(event) => setDetails(event.target.value)} /></label><button className="outline-button section-action" type="submit">Send details</button></form>}
              <label className="check-line"><input type="checkbox" checked={issue.subscribed} onChange={(event) => changeIssue({ subscribed: event.target.checked }, event.target.checked ? 'Resident opted in to demo updates' : 'Resident opted out of demo updates')} /> Follow this case in the demo</label>
            </article>}

            {issue.recordVerified && <article className="surface record">
              <p className="eyebrow"><FileText size={15} /> Verified match · sample data</p>
              <h3>Market Road rehabilitation</h3>
              <dl className="case-metadata"><div><dt>Agency</dt><dd>Sample Ward Works Division</dd></div><div><dt>Contractor</dt><dd>Sample Roadworks Ltd.</dd></div><div><dt>Tender</dt><dd>DEMO-42-RD</dd></div><div><dt>Paid to date</dt><dd>₹80 crore</dd></div></dl>
              <button className="inline-link" onClick={() => setView('Public spending')}>See all figures <ArrowRight size={15} /></button>
            </article>}

            <article className="surface">
              <div className="case-header"><h3>Case timeline</h3><Clock3 size={19} /></div>
              <ol className="timeline">{issue.timeline.map((event, eventIndex) => <li key={eventIndex}>{event}</li>)}</ol>
              {issue.reopened > 0 && <p>Reopened {issue.reopened} {issue.reopened === 1 ? 'time' : 'times'}.</p>}
            </article>
          </div>
        </div></>}
      </section>

      <section className="workflow" id="how-it-works" aria-labelledby="workflow-title">
        <div className="container"><p className="eyebrow"><CircleHelp size={15} /> How it works</p><h2 id="workflow-title">From first report to repair.</h2>
          <div className="steps">
            <article><MapPin size={23} /><h3>Drop a pin</h3><p>Describe the problem and add a photo. Join a nearby open case if it matches.</p></article>
            <article><ClipboardList size={23} /><h3>Follow the case</h3><p>Staff review priority, route the report, and publish the repair evidence.</p></article>
            <article><FileText size={23} /><h3>See the record</h3><p>A reviewed match connects a case to the agency, contractor, tender, and spending figures.</p></article>
          </div>
        </div>
      </section>
      <footer className="footer container">
        <span className="wordmark">civicore<span>.</span></span>
        <p>A hackathon prototype by Team Epstein.</p>
        <div><a href="https://environment.delhi.gov.in/sites/default/files/environment/circulars-orders/1_gda_conf_compressed_0.pdf" target="_blank" rel="noreferrer">MCD 311 <ArrowUpRight size={14} /></a><a href="https://govtprocurement.delhi.gov.in/" target="_blank" rel="noreferrer">Delhi eProcurement <ArrowUpRight size={14} /></a></div>
      </footer>

      <dialog ref={reportDialog} className="report-dialog" aria-labelledby="report-title" onClick={(event) => { if (event.target === event.currentTarget) reportDialog.current?.close(); }}>
        <form className="report-form" onSubmit={publishReport}>
          <button className="dialog-close" type="button" aria-label="Close report form" onClick={() => reportDialog.current?.close()}><X size={21} /></button>
          <p className="eyebrow"><MapPin size={14} /> Ward 42 · Demo report</p>
          <h2 id="report-title">Report a civic issue</h2>
          <div className="report-grid">
            <WardMap pin={pin} onChange={setPin} />
            <div>
              <label className="field">What happened? <textarea autoFocus required value={description} placeholder={sampleDescription} maxLength={500} onChange={(event) => { setDescription(event.target.value); setCategoryOverride(undefined); }} /></label>
              <label className="field">Suggested category <select value={category} onChange={(event) => setCategoryOverride(event.target.value as Category)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label className="check-line"><input type="checkbox" checked={hazard} onChange={(event) => setHazard(event.target.checked)} /> Immediate safety hazard</label>
              <label className="upload-label"><Upload size={17} /> <span>{photo ? photo.name : 'Attach a photo (optional)'}</span><input ref={reportFile} className="sr-only" type="file" accept="image/*" onChange={(event) => setPhoto(event.target.files?.[0])} /></label>
            </div>
          </div>
          {duplicate >= 0 && <div className="duplicate-note"><p>Similar open case nearby · {caseId(duplicate)}</p><button className="inline-link" type="button" onClick={showDuplicate}>Open matching case <ArrowRight size={15} /></button></div>}
          <div className="report-footer"><p>Demo reports stay in this browser.</p><button className="dark-button" type="submit">Submit report <ArrowRight size={16} /></button></div>
        </form>
      </dialog>
      <div className={`toast ${notice ? 'visible' : ''}`} role="status">{notice && <><Check size={17} /> {notice}</>}</div>
    </main>
  );
}
