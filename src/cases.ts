import type { Point, WardInfo } from './geo';

export const categories = ['Roads', 'Streetlights', 'Drainage', 'Waste', 'Water', 'Other'] as const;
export type Category = typeof categories[number];
export const department: Record<Category, string> = {
  Roads: 'Road maintenance', Streetlights: 'Streetlight maintenance', Drainage: 'Stormwater drainage',
  Waste: 'Solid waste management', Water: 'Water and sewerage', Other: 'Ward office',
};
export const departments = Object.values(department);
export type Status = 'Submitted' | 'Awaiting details' | 'Assigned' | 'Resolved' | 'Reopened';
export type Event = { date: string; message: string };
export type Draft = { title: string; description: string; pin: Point; category: Category; hazard: boolean; photo?: string };
export type CivicCase = Draft & {
  id: string; createdAt: string; version: number; ward: WardInfo;
  department: string; status: Status; timeline: Event[]; confirmations: number;
  escalated: boolean; repairPhoto?: string; reopened: number;
};
export type Action =
  | { type: 'confirm' | 'request' | 'escalate' | 'reopen' | 'assign' }
  | { type: 'route' | 'details' | 'resolve'; value: string };

export function priority(issue: CivicCase) {
  if (issue.hazard) return { level: 'High', score: 4, reason: 'Safety hazard flagged by a resident' };
  if (issue.escalated) return { level: 'High', score: 3, reason: 'Escalated during review' };
  if (issue.confirmations >= 2) return { level: 'High', score: 2, reason: 'Additional confirmations from the prototype' };
  if (issue.confirmations === 1) return { level: 'Raised', score: 1, reason: 'One additional confirmation' };
  return { level: 'Normal', score: 0, reason: 'One report received' };
}

export const caseId = (id: string) => `BLR-${id.slice(0,8).toUpperCase()}`;
