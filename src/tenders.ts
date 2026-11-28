export const outcomes = {
  pending: {label:'Awaiting a documented outcome',points:null},
  passed: {label:'Documented pass',points:100},
  minor: {label:'Documented minor finding',points:50},
  major: {label:'Documented major finding',points:0},
} as const;
export type Outcome = keyof typeof outcomes;
export type Tender = {reference:string;title:string;contractor:string;awardUrl:string;outcome:Outcome;evidenceUrl?:string};

export function rank(records:Tender[], lowest = false) {
  const firms = new Map<string,Tender[]>();
  for (const record of records) {
    const key = record.contractor.normalize('NFKC').toLocaleLowerCase('en-IN').trim().replace(/\s+/g,' ');
    const firm = firms.get(key);
    if (firm) firm.push(record);
    else firms.set(key,[record]);
  }
  return [...firms.values()].map((projects) => {
    const points = projects.map(({outcome}) => outcomes[outcome].points).filter((value) => value !== null);
    return {
      name:projects[0].contractor,
      score:points.length ? points.reduce<number>((sum,value) => sum + value,0) / points.length : null,
      reviewed:points.length, findings:points.filter((point) => point < 100).length, projects,
    };
  }).sort((left,right) => {
    if (left.score === null || right.score === null) {
      if (left.score === right.score) return left.name.localeCompare(right.name);
      return left.score === null ? 1 : -1;
    }
    return (lowest ? left.score - right.score : right.score - left.score)
      || right.reviewed - left.reviewed || left.name.localeCompare(right.name);
  });
}

export const sample: Tender[] = [
  ...['A','B','C'].flatMap((firm) => Array.from({length:6},(_, index): Tender => ({
    reference:`DEMO-${firm}-${index + 1}`,
    title:`Sample road project ${index + 1}`,
    contractor:`Example contractor ${firm}`,
    awardUrl:'',
    outcome:index === 5 && firm !== 'A' ? 'major' : index === 4 && firm === 'C' ? 'minor' : 'passed',
  }))),
  {reference:'DEMO-B-7',title:'Sample drainage project',contractor:'Example contractor B',awardUrl:'',outcome:'pending'},
];

const points = new Intl.NumberFormat('en-IN',{maximumFractionDigits:1});
export const pointLabel = (score:number) => points.format(score);
