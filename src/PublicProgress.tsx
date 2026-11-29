import { useEffect, useState } from 'react';
import { Award, Crown, Flag, Leaf, Star } from 'lucide-react';

type Department = { name: string; total: number; resolved: number; oldestOpen: string | null };
type Progress = { departments: Department[]; backlog: {department:string; category:string; count:number; oldest:string}[]; contributors: {name:string|null; submitted:number; verified:number}[] };
const daysOpen = (date: string) => Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 86400000));

export function PublicProgress() {
  const [data, setData] = useState<Progress>();
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<'quick'|'backlog'|'contributors'>('backlog');
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/public-progress', {signal:controller.signal}).then(async result => {
      if (!result.ok) throw new Error('Progress unavailable');
      setData(await result.json() as Progress);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  const ranked = [...(data?.departments ?? [])].filter(d => tab === 'quick' ? d.resolved > 0 : d.oldestOpen)
    .sort((a,b) => tab === 'quick'
      ? b.resolved / b.total - a.resolved / a.total || b.resolved - a.resolved
      : (a.oldestOpen ?? '').localeCompare(b.oldestOpen ?? '') || (b.total - b.resolved) - (a.total - a.resolved));

  return <section className="flow-shell" aria-labelledby="progress-title">
    <header className="flow-header"><h1 id="progress-title">Public progress</h1><p>See how departments are handling reports submitted through CIVICORE.</p></header>
    <div className="progress-tabs">
      <button className="outline-button" aria-pressed={tab === 'backlog'} onClick={() => setTab('backlog')}>Longest waits</button>
      <button className="outline-button" aria-pressed={tab === 'quick'} onClick={() => setTab('quick')}>Top departments</button>
      <button className="outline-button" aria-pressed={tab === 'contributors'} onClick={() => setTab('contributors')}>Top contributors</button>
    </div>
    {failed ? <p role="alert">Could not load public progress. Refresh to try again.</p> : !data ? <p role="status">Loading progress…</p> :
      <div className="surface progress-board">
        {tab === 'contributors' ? <>
          <p>Ranked by resolved reports. Contributors choose whether to show their name. Staff record a completion photo when resolving a report.</p>
          <ol>{data.contributors.map((entry,i) => <li key={i}><strong>{entry.name ?? 'Anonymous contributor'}</strong><span>{entry.verified} resolved · {entry.submitted} submitted</span></li>)}</ol>
          {!data.contributors.length && <p>No contributor has two resolved reports yet.</p>}
        </> : <>
          <p>{tab === 'quick' ? 'Ranked by the share of reports resolved.' : 'Ranked by how long the oldest open report has been waiting.'}</p>
          <ol>{ranked.map(d => <li key={d.name}><strong>{d.name}</strong><span>{d.resolved} of {d.total} resolved · {d.total - d.resolved} open{d.oldestOpen && ` · oldest open ${daysOpen(d.oldestOpen)} days`}</span>
            {tab === 'backlog' && <details><summary>Open work by category</summary>
              {data.backlog.filter(row => row.department === d.name).map(row => <span key={row.category}>{row.category} · {row.count} open · oldest {daysOpen(row.oldest)} days</span>)}
            </details>}
          </li>)}</ol>
          {!ranked.length && <p>No reports qualify for this ranking yet.</p>}
        </>}
      </div>}
  </section>;
}

const badges = [
  {threshold:1, title:'First Signal', color:'#ead0a8', icon:Flag, mark:'✦'},
  {threshold:5, title:'Neighbourhood Watch', color:'#bdd1af', icon:Leaf, mark:'❋'},
  {threshold:10, title:'Bengaluru Changemaker', color:'#d9bbdc', icon:Star, mark:'★'},
  {threshold:50, title:'Civic Champion', color:'#93cdc4', icon:Award, mark:'✺'},
  {threshold:100, title:'Bengaluru Centurion', color:'#e4bd68', icon:Crown, mark:'✷'},
];

export function CivicBadges({count}:{count:number}) {
  const [message,setMessage] = useState('');
  async function share(badge: typeof badges[number]) {
    setMessage('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1080;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Image unavailable');
      const gradient = ctx.createLinearGradient(0,0,1080,1080);
      gradient.addColorStop(0,'#fff7e9');
      gradient.addColorStop(1,badge.color);
      ctx.fillStyle = gradient;
      ctx.fillRect(0,0,1080,1080);
      ctx.strokeStyle = '#493121';
      ctx.lineWidth = 4;
      ctx.strokeRect(54,54,972,972);
      if (badge.threshold >= 50) {
        ctx.save();
        ctx.translate(540, 458);
        ctx.strokeStyle = '#49312155';
        for (const radius of [145, 165, 203]) {
          ctx.beginPath();
          ctx.arc(0, 0, radius, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.fillStyle = '#302217';
      ctx.textAlign = 'center';
      ctx.font = '30px system-ui';
      ctx.fillText('C I V I C O R E   ·   B E N G A L U R U',540,190);
      ctx.font = '200px Georgia';
      ctx.fillText(badge.mark,540,530);
      ctx.font = 'bold 61px system-ui';
      ctx.fillText(badge.title,540,690,880);
      ctx.font = '36px system-ui';
      ctx.fillText(`${badge.threshold}+ civic reports submitted`,540,775);
      ctx.font = '30px system-ui';
      ctx.fillText('civicore-zeta.vercel.app',540,923);
      const blob = await new Promise<Blob>((resolve,reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Image unavailable'))));
      const file = new File([blob],`civicore-${badge.threshold}.png`,{type:'image/png'});
      if (navigator.canShare?.({files:[file]})) {
        try { await navigator.share({files:[file],title:badge.title}); return; }
        catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('Badge downloaded. You can upload it to your social app.');
    } catch { setMessage('Could not create the badge image. Try again.'); }
  }
  return <details className="disclosure optional-fields civic-badges">
    <summary>Contribution badges</summary>
    <div className="disclosure-body">
      {badges.map(badge => <div className="civic-badge" key={badge.threshold}>
        <span className="badge-mark" style={{background:badge.color}}><badge.icon size={20} /></span>
        <span><strong>{badge.title}</strong><small>{badge.threshold} {badge.threshold === 1 ? 'report' : 'reports'}</small></span>
        {count >= badge.threshold && <button type="button" className="outline-button" onClick={() => void share(badge)}>Share</button>}
      </div>)}
      {message && <p role="status">{message}</p>}
    </div>
  </details>;
}
