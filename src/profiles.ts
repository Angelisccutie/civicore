export type ContributorVisibility = 'anonymous' | 'named';
export type Profile = { name:string; email:string|null; role:'resident'|'staff'; demoBadges?:boolean; contributorVisibility:ContributorVisibility|null };
