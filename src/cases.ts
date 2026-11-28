export const categories = ['Roads', 'Streetlights', 'Drainage', 'Other'] as const;
export type Category = typeof categories[number];
export type Point = { x: number; y: number };
export type Status = 'Submitted' | 'Awaiting details' | 'Assigned' | 'Resolved' | 'Reopened';

export type CivicCase = {
  description: string;
  category: Category;
  pin: Point;
  hazard: boolean;
  confirmations: number;
  subscribed: boolean;
  department: string;
  status: Status;
  timeline: string[];
  reportPhoto?: string;
  confirmationPhoto?: string;
  repairPhoto?: string;
  reopened: number;
  recordVerified: boolean;
  escalated?: boolean;
};

export const samplePin = { x: 56, y: 51 };
export const sampleDescription = 'There’s a deep pothole on Market Road near the school crossing.';
export const asset = (name: string) => `${import.meta.env.BASE_URL}${name}`;
export const department = {
  Roads: 'Road Maintenance',
  Streetlights: 'Street Lighting',
  Drainage: 'Drainage Maintenance',
  Other: 'Ward Office',
};
export const departments = Object.values(department);

export function classify(description: string): Category {
  if (/pothole|asphalt|pavement/i.test(description)) return 'Roads';
  if (/street.?light|lamp|light pole/i.test(description)) return 'Streetlights';
  if (/drain|sew|flood/i.test(description)) return 'Drainage';
  if (/road|sidewalk/i.test(description)) return 'Roads';
  return 'Other';
}

export function nearby(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y) <= 17;
}

export function priority(issue: CivicCase) {
  if (issue.hazard) return { level: 'High', score: 4, reason: 'Immediate safety hazard flagged' };
  if (issue.escalated) return { level: 'High', score: 3, reason: 'Escalated by a ward officer' };
  if (issue.confirmations >= 2) return { level: 'High', score: 2, reason: 'Two additional residents confirmed the issue' };
  if (issue.confirmations === 1) return { level: 'Raised', score: 1, reason: 'One additional resident confirmed the issue' };
  return { level: 'Normal', score: 0, reason: 'One report, with no immediate hazard flagged' };
}

export function updateCase(issue: CivicCase, changes: Partial<CivicCase>, event: string): CivicCase {
  return { ...issue, ...changes, timeline: [...issue.timeline, event] };
}

export function newCase(description: string, category: Category, pin: Point, hazard = false): CivicCase {
  return {
    description, category, pin, hazard, confirmations: 0, subscribed: false,
    department: department[category], status: 'Submitted', timeline: ['Resident reported the issue'],
    reopened: 0, recordVerified: false,
  };
}

const storageKey = 'civicore-ward-demo-v1';

export function readCases(): CivicCase[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function writeCases(cases: CivicCase[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(cases.map((item) => ({
      ...item, reportPhoto: undefined, confirmationPhoto: undefined, repairPhoto: item.repairPhoto?.startsWith('blob:') ? undefined : item.repairPhoto,
    }))));
  } catch {
    // The demo remains usable when browser storage is unavailable.
  }
}
