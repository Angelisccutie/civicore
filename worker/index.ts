import { categories, department, departments, type Action, type CivicCase, type Draft } from '../src/cases';
import { findWard, type Point, type Wards } from '../src/geo';
import { outcomes, type Outcome, type Tender } from '../src/tenders';

type Statement = {bind: (...values: (string|number)[]) => Statement; first: <T>() => Promise<T|null>; all: <T>() => Promise<{results:T[]}>; run: () => Promise<{meta:{changes:number}}>};
type Bucket = {put: (key:string, body:ArrayBuffer, options:object) => Promise<unknown>; get: (key:string) => Promise<null|{body:ReadableStream}>; head: (key:string) => Promise<unknown|null>};
type Env = { DB: {prepare: (sql:string)=>Statement}; BUCKET: Bucket; ASSETS: {fetch:(request:Request)=>Promise<Response>}; LOCAL_DEV?: string };
type Row = { id:string; created_at:string; version:number; document:string };
let wards: Promise<Wards> | undefined;
const maxPhoto = 950000;
const photoId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const photoPath = /^\/api\/photos\/[0-9a-f-]{36}$/;
const response = (payload: unknown, status = 200) => Response.json(payload, {status,headers:{'Cache-Control':'no-store'}});
const bad = (error:string, status = 400) => response({error},status);
const now = () => new Date().toISOString();
const bounded = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const fromRow = (row: Row): CivicCase => ({...JSON.parse(row.document),id:row.id,createdAt:row.created_at,version:row.version});
const hasPhoto = (url: unknown, owner: string, env: Env) => typeof url === 'string' && photoPath.test(url) &&
  env.BUCKET.head(`${owner}/${url.slice('/api/photos/'.length)}`);

function validPoint(point: unknown): point is Point {
  if (!point || typeof point !== 'object' || !('lat' in point) || !('lng' in point)) return false;
  return typeof point.lat === 'number' && typeof point.lng === 'number' && point.lat > 12 && point.lat < 14 && point.lng > 77 && point.lng < 78;
}

function getWards(request: Request, env: Env) {
  wards ??= env.ASSETS.fetch(new Request(new URL('/bengaluru-wards.geojson', request.url))).then(async (res) => {
    if (!res.ok) throw new Error('Ward dataset unavailable');
    return await res.json() as Wards;
  }).catch((error) => { wards = undefined; throw error; });
  return wards;
}

async function parse(request: Request) {
  const raw = await request.text();
  if (raw.length > 5000) throw new Error('Invalid report request: too large');
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid report request');
  return value as Record<string, unknown>;
}

function publicDocument(value: unknown) {
  if (!bounded(value,1500)) return undefined;
  try {
    const url = new URL(value.trim());
    const host = url.hostname;
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
        (host.endsWith('.gov.in') || host.endsWith('.nic.in') || host === 'updates.bbmpgov.in') &&
        (url.pathname !== '/' || url.search)) return url.href;
  } catch {
    return undefined;
  }
}

async function tenderRecords(request: Request, env: Env, owner: string) {
  if (request.method === 'GET') {
    const {results} = await env.DB.prepare('SELECT document FROM tender_projects WHERE owner=? ORDER BY updated_at DESC, reference').bind(owner).all<{document:string}>();
    return response(results.map(({document}) => JSON.parse(document) as Tender));
  }
  if (request.method !== 'PUT') return bad('Method not allowed.',405);
  const body = await parse(request);
  const awardUrl = publicDocument(body.awardUrl);
  const evidenceUrl = publicDocument(body.evidenceUrl);
  if (!bounded(body.reference,90) || /[\x00-\x1f\x7f]/.test(body.reference) || !bounded(body.title,120) || !bounded(body.contractor,100) ||
      typeof body.outcome !== 'string' || !Object.hasOwn(outcomes,body.outcome) || !awardUrl) {
    return bad('Enter the work order, contractor, and a direct government award or work order link.');
  }
  if (body.outcome !== 'pending' && !evidenceUrl) return bad('Add an official outcome document before scoring the project.');
  const project: Tender = {
    reference:body.reference.normalize('NFKC').replace(/\s+/g,'').toUpperCase(),
    title:body.title.trim(),contractor:body.contractor.trim(),outcome:body.outcome as Outcome,awardUrl,
    ...(body.outcome !== 'pending' && evidenceUrl ? {evidenceUrl} : {}),
  };
  await env.DB.prepare('INSERT INTO tender_projects (owner,reference,updated_at,document) VALUES (?,?,?,?) ON CONFLICT (owner,reference) DO UPDATE SET updated_at=excluded.updated_at, document=excluded.document')
    .bind(owner,project.reference,now(),JSON.stringify(project)).run();
  return response(project);
}

function transition(issue: CivicCase, action: Action): string | undefined {
  switch (action.type) {
    case 'confirm':
      if (issue.status === 'Resolved' || issue.confirmations >= 2) return;
      issue.confirmations++;
      return 'An additional confirmation was recorded in CIVICORE';
    case 'assign':
      if (!['Submitted','Reopened'].includes(issue.status)) return;
      issue.status = 'Assigned';
      return `Assigned in CIVICORE to ${issue.department}`;
    case 'request':
      if (!['Submitted','Assigned','Reopened'].includes(issue.status)) return;
      issue.status = 'Awaiting details';
      return 'More information was requested';
    case 'details':
      if (issue.status !== 'Awaiting details' || !bounded(action.value,400)) return;
      issue.status = 'Submitted';
      return `Details added: ${action.value.trim()}`;
    case 'route':
      if (issue.status === 'Resolved' || !departments.includes(action.value)) return;
      issue.department = action.value;
      return `Suggested team changed to ${action.value}`;
    case 'escalate':
      if (issue.status === 'Resolved' || issue.escalated) return;
      issue.escalated = true;
      return 'Case escalated during review';
    case 'resolve':
      if (issue.status !== 'Assigned' || typeof action.value !== 'string' || !photoPath.test(action.value)) return;
      issue.status = 'Resolved';
      issue.repairPhoto = action.value;
      return 'Completion photo posted and the case was resolved';
    case 'reopen':
      if (issue.status !== 'Resolved') return;
      issue.status = 'Reopened';
      issue.reopened++;
      return 'The resident reopened the case';
  }
}

async function api(request: Request, env: Env, path: string) {
  const owner = request.headers.get('oai-authenticated-user-id') ?? (env.LOCAL_DEV === '1' ? 'local-preview' : '');
  if (!owner) return bad('Sign in to use CIVICORE.',401);
  if (request.method !== 'GET' && request.headers.get('Origin') !== new URL(request.url).origin) return bad('Invalid request origin.',403);
  if (path === '/api/tender-projects') return tenderRecords(request,env,owner);

  if (path === '/api/photos' && request.method === 'POST') {
    const length = Number(request.headers.get('Content-Length'));
    if (request.headers.get('Content-Type') !== 'image/jpeg' || length > maxPhoto) return bad('Use a JPEG image under 950 KB.',413);
    const body = await request.arrayBuffer();
    const bytes = new Uint8Array(body);
    if (bytes.length > maxPhoto || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return bad('Invalid JPEG photo.');
    const id = crypto.randomUUID();
    await env.BUCKET.put(`${owner}/${id}`,body,{httpMetadata:{contentType:'image/jpeg'}});
    return response({url:`/api/photos/${id}`},201);
  }
  if (path.startsWith('/api/photos/') && request.method === 'GET') {
    const key = path.slice('/api/photos/'.length);
    if (!photoId.test(key)) return bad('Photo not found.',404);
    const image = await env.BUCKET.get(`${owner}/${key}`);
    return image ? new Response(image.body,{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, max-age=300','X-Content-Type-Options':'nosniff'}}) : bad('Photo not found.',404);
  }
  if (path === '/api/reports' && request.method === 'GET') {
    const {results} = await env.DB.prepare('SELECT id, created_at, version, document FROM reports WHERE owner = ? ORDER BY created_at DESC LIMIT 250').bind(owner).all<Row>();
    return response(results.map(fromRow));
  }
  if (path === '/api/reports' && request.method === 'POST') {
    const body = await parse(request) as Partial<Draft>;
    if (!bounded(body.title,100) || !bounded(body.description,700) || !validPoint(body.pin) || !body.category || !categories.includes(body.category)) return bad('Enter a title, description, category, and Bengaluru map pin.');
    const ward = findWard(await getWards(request,env),body.pin);
    if (!ward) return bad('Choose a location within a Greater Bengaluru ward.');
    if (body.photo && !await hasPhoto(body.photo,owner,env)) return bad('Invalid report photo.');
    const id = crypto.randomUUID();
    const createdAt = now();
    const document: Omit<CivicCase,'id'|'createdAt'|'version'> = {
      title:body.title.trim(),description:body.description.trim(),category:body.category,pin:body.pin,ward,hazard:body.hazard===true,
      ...(body.photo ? {photo:body.photo} : {}),status:'Submitted',department:department[body.category],
      timeline:[{date:createdAt,message:'Report saved in CIVICORE'}],confirmations:0,escalated:false,reopened:0,
    };
    await env.DB.prepare('INSERT INTO reports (id,owner,created_at,document) VALUES (?,?,?,?)').bind(id,owner,createdAt,JSON.stringify(document)).run();
    return response({...document,id,createdAt,version:1},201);
  }
  const id = path.slice('/api/reports/'.length);
  if (path.startsWith('/api/reports/') && photoId.test(id) && request.method === 'PATCH') {
    const body = await parse(request);
    const row = await env.DB.prepare('SELECT id, created_at, version, document FROM reports WHERE owner=? AND id=?').bind(owner,id).first<Row>();
    if (!row) return bad('Case not found.',404);
    if (body.version !== row.version) return bad('The case changed. Refresh and try again.',409);
    if (body.type === 'resolve' && !await hasPhoto(body.value,owner,env)) return bad('Upload a completion photo first.');
    const issue = fromRow(row);
    const message = transition(issue,body as Action);
    if (!message) return bad('That action is unavailable for this case.',409);
    issue.timeline.push({date:now(),message});
    const {id: caseID, createdAt, version, ...document} = issue;
    const result = await env.DB.prepare('UPDATE reports SET document=?,version=version+1 WHERE owner=? AND id=? AND version=?').bind(JSON.stringify(document),owner,caseID,version).run();
    return result.meta.changes ? response({...document,id:caseID,createdAt,version:version+1}) : bad('The case changed. Refresh and try again.',409);
  }
  return bad('Not found.',404);
}

export default {
  async fetch(request: Request, env: Env) {
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
    try { return await api(request,env,path); }
    catch (error) {
      if (error instanceof SyntaxError || error instanceof Error && error.message.startsWith('Invalid report')) return bad('Invalid report request.');
      console.error('CIVICORE request failed', error instanceof Error ? error.message : 'Unknown error');
      return bad('CIVICORE could not complete the request. Try again.',503);
    }
  },
};
