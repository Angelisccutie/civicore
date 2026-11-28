import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { getTenderRecords, saveTenderRecord } from './api';
import { budgets, crore } from './budget';
import { outcomes, pointLabel, rank, sample, type Outcome, type Tender } from './tenders';

function Source({url,children}: {url:string;children:ReactNode}) {
  return <a className="inline-link" href={url} target="_blank" rel="noreferrer">{children} <ArrowUpRight size={14} /></a>;
}

function Breakdown({title,rows}: {title:string;rows:readonly (readonly [string,number])[]}) {
  return <details className="surface disclosure"><summary>{title}<ChevronDown size={17} /></summary>
    <dl className="disclosure-body ledger-lines">{rows.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{crore(value)}</dd></div>)}</dl>
  </details>;
}

function BudgetView() {
  const [year,setYear] = useState(budgets[0].year);
  const data = budgets.find((entry) => entry.year === year) ?? budgets[0];
  const spent = data.spent;
  const remaining = spent == null ? null : data.budget - spent;
  const rate = spent == null ? null : spent / data.budget * 100;
  const basis = spent == null ? 'estimates' : data.year === '2024–25' ? 'through Nov' : 'actuals';
  return <div className="ledger-stack">
    <article className="surface budget-summary">
      <div className="ledger-heading"><div><h2>Bengaluru · BBMP</h2><p>{data.period}</p></div>
        <label><span className="sr-only">Financial year</span><select className="ledger-select" value={year} onChange={(event) => setYear(event.target.value)}>{budgets.map(({year}) => <option key={year}>{year}</option>)}</select></label>
      </div>
      <dl className="ledger-totals">
        <div><dt>Approved budget</dt><dd>{crore(data.budget)}</dd></div>
        <div><dt>Actual spending</dt><dd>{spent == null ? 'Unavailable' : crore(spent)}</dd></div>
        <div><dt>{remaining != null && remaining < 0 ? 'Over budget' : 'Budget remaining'}</dt><dd>{remaining == null ? 'Unavailable' : crore(Math.abs(remaining))}</dd></div>
      </dl>
      {rate != null ? <><progress className="ledger-progress" value={Math.min(rate,100)} max={100} aria-label="Share of approved budget spent" /><p>{pointLabel(rate)}% of the approved budget spent.</p></> : <p>Comparable spending figures are unavailable for this year.</p>}
    </article>
    <Breakdown title={`Where the money came from · ${basis}`} rows={data.receipts} />
    <Breakdown title={`Spending by service · ${basis}`} rows={data.services} />
    <details className="surface disclosure"><summary>Sources and coverage <ChevronDown size={17} /></summary>
      <div className="disclosure-body ledger-links"><p>These records cover the former BBMP. Budget remaining is the gap against the approved amount. The 2024–25 figure is an interim snapshot through November.</p>
        {data.sources.map(([label,url]) => <Source key={url} url={url}>{label}</Source>)}
        <Source url="https://data.opencity.in/dataset/gba-corporation-budgets-2026-27">2026–27 budgets of the five city corporations</Source>
      </div>
    </details>
  </div>;
}

const blank: Tender = {reference:'',title:'',contractor:'',awardUrl:'',outcome:'pending'};

function TenderView() {
  const [records,setRecords] = useState<Tender[]>([]);
  const [demo,setDemo] = useState(false);
  const [lowest,setLowest] = useState(false);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [loadError,setLoadError] = useState('');
  const [error,setError] = useState('');
  const [status,setStatus] = useState('');
  const [draft,setDraft] = useState<Tender>(blank);
  const [editing,setEditing] = useState(false);
  const editor = useRef<HTMLDetailsElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void getTenderRecords().then((items) => {
      if (!active) return;
      setRecords(items);
      setDemo(items.length === 0);
    }).catch(() => {
      if (!active) return;
      setLoadError('Saved records could not load.');
      setDemo(true);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const firms = rank(demo ? sample : records,lowest);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setStatus('');
    try {
      const saved = await saveTenderRecord(draft);
      setRecords((items) => [saved,...items.filter(({reference}) => reference !== saved.reference)]);
      setDraft(blank);
      setEditing(false);
      setDemo(false);
      if (editor.current) editor.current.open = false;
      setStatus('Project saved. Scores updated.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save the record.');
    } finally { setSaving(false); }
  }

  function edit(project:Tender) {
    setDraft(project);
    setEditing(true);
    setError('');
    if (editor.current) editor.current.open = true;
    titleInput.current?.focus();
  }

  async function copy(firm: ReturnType<typeof rank>[number]) {
    if (firm.score == null) return;
    const summary = [
      `${firm.name} · ${pointLabel(firm.score)}/100 across ${firm.reviewed} reviewed projects in CIVICORE.`,
      'Please consider these documented outcomes when reviewing future tenders.',
      ...firm.projects.filter(({evidenceUrl}) => evidenceUrl).map((project) => `${project.reference}: ${outcomes[project.outcome].label}. Award: ${project.awardUrl} · Outcome: ${project.evidenceUrl}`),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setStatus('Evidence summary copied.');
    } catch { setStatus('Could not copy the summary. The source links are listed below each project.'); }
  }

  return <div className="ledger-stack">
    <article className="surface">
      <h2 className="ledger-title">Tenders and work orders</h2>
      <div className="ledger-links ledger-portal">
        <Source url="https://kppp.karnataka.gov.in/">Karnataka tender and award search</Source>
        <Source url="https://accounts.bbmp.gov.in/vssWB/">BBMP work orders and payments</Source>
      </div>
      <details className="disclosure ledger-nested"><summary>Published examples <ChevronDown size={17} /></summary><div className="disclosure-body ledger-links">
        <Source url="https://gba.karnataka.gov.in/csr/TENDER%20DOCUMENT_TOWNPLANNING.pdf">GIS master plan tender notice</Source>
        <Source url="https://site.bbmp.gov.in/swmnew.html">Historical ward-level waste work orders</Source>
      </div></details>
    </article>
    <article className="surface rankings">
      <div className="ledger-heading"><h2>Contractor rankings</h2>
        {!loading && <button className="outline-button" type="button" onClick={() => { setDemo(!demo); setStatus(''); }}>{demo ? 'Saved records' : 'Try sample'}</button>}
      </div>
      {loadError && <p role="alert" className="form-error">{loadError}</p>}
      {loading ? <p role="status">Loading project records…</p> : <>
        <p>{demo ? 'Fictional example showing how the scores work.' : 'Scores use your privately saved project records.'}</p>
        <div className="ledger-switch rank-switch" aria-label="Ranking order"><button type="button" aria-pressed={!lowest} onClick={() => setLowest(false)}>Best scores</button><button type="button" aria-pressed={lowest} onClick={() => setLowest(true)}>Lowest scores</button></div>
        {!firms.length && <p>Add a documented award to start.</p>}
        <div className="firm-list">{firms.map((firm,index) => <details className="disclosure firm" key={firm.name}>
          <summary><span>{firm.score == null ? '—' : index + 1}</span><span><strong>{firm.name}</strong><small>{firm.reviewed} of {firm.projects.length} projects reviewed · {firm.findings} with findings</small></span><strong className="firm-score">{firm.score == null ? 'Unscored' : `${pointLabel(firm.score)}/100`}</strong><ChevronDown size={16} /></summary>
          <div className="disclosure-body">
            <ul className="tender-projects">{firm.projects.map((item) => <li key={item.reference}><strong>{item.title}</strong><small>{item.reference} · {outcomes[item.outcome].label}</small>
              {!demo && <div className="project-links"><Source url={item.awardUrl}>Award</Source>{item.evidenceUrl && <Source url={item.evidenceUrl}>Outcome</Source>}<button type="button" className="inline-link" onClick={() => edit(item)}>Edit</button></div>}
            </li>)}</ul>
            {!demo && firm.score != null && <button className="outline-button" type="button" onClick={() => copy(firm)}>Copy evidence summary</button>}
          </div>
        </details>)}</div>
      </>}
      {status && <p role="status">{status}</p>}
      <details className="disclosure ledger-nested"><summary>How scores work <ChevronDown size={17} /></summary><div className="disclosure-body">
        <p>Each reviewed project earns 100 for a documented pass, 50 for a minor finding, or 0 for a major finding. The contractor’s score is the average.</p>
        <p>Six passes score 100. Five passes and one major finding score 83.3. Pending projects and unverified complaints are excluded. For tied scores, more reviewed projects rank first.</p>
      </div></details>
    </article>

    <details className="surface disclosure" ref={editor}><summary>{editing ? 'Edit a project record' : 'Add a project record'}<ChevronDown size={17} /></summary>
      <form className="disclosure-body" onSubmit={save}>
        <p>Use the same contractor name across awards. Score outcomes using an official completion, inspection or audit record.</p>
        <label className="field">Work order or contract reference<input value={draft.reference} required maxLength={90} readOnly={editing} onChange={(event) => setDraft({...draft,reference:event.target.value})} /></label>
        <label className="field">Project title<input ref={titleInput} value={draft.title} required maxLength={120} onChange={(event) => setDraft({...draft,title:event.target.value})} /></label>
        <label className="field">Contractor name<input value={draft.contractor} required maxLength={100} onChange={(event) => setDraft({...draft,contractor:event.target.value})} /></label>
        <label className="field">Official award or work order link<input type="url" value={draft.awardUrl} required maxLength={1500} onChange={(event) => setDraft({...draft,awardUrl:event.target.value})} /></label>
        <label className="field">Documented outcome<select value={draft.outcome} onChange={(event) => setDraft({...draft,outcome:event.target.value as Outcome})}>{Object.entries(outcomes).map(([value,outcome]) => <option key={value} value={value}>{outcome.label}</option>)}</select></label>
        {draft.outcome !== 'pending' && <label className="field">Official outcome document link<input type="url" value={draft.evidenceUrl ?? ''} required maxLength={1500} onChange={(event) => setDraft({...draft,evidenceUrl:event.target.value})} /></label>}
        {error && <p role="alert" className="form-error">{error}</p>}
        <div className="flow-actions">{editing && <button className="outline-button" type="button" onClick={() => { setDraft(blank); setEditing(false); setError(''); }}>Cancel edit</button>}<button className="dark-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save record'}</button></div>
      </form>
    </details>
  </div>;
}

export default function CityLedger() {
  const [tenders,setTenders] = useState(false);
  return <>
    <div className="ledger-switch ledger-nav" aria-label="Budget and tender views"><button type="button" aria-pressed={!tenders} onClick={() => setTenders(false)}>Budget</button><button type="button" aria-pressed={tenders} onClick={() => setTenders(true)}>Tenders &amp; rankings</button></div>
    {tenders ? <TenderView /> : <BudgetView />}
  </>;
}
