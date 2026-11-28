type Entry = readonly [label: string, crore: number];
type Budget = {
  year:string; period:string; budget:number; spent:number|null;
  receipts:Entry[]; services:Entry[]; sources:readonly (readonly [label:string,url:string])[];
};
const accounts = 'https://updates.bbmpgov.in/v1/api/file/223592426557-Final_GOK_and_TNF_Approved_Budget_01042025.pdf';
export const budgets: Budget[] = [
  {
    year:'2023–24',period:'Full-year accounts · Apr 2023–Mar 2024',budget:11882.63,spent:9397.7352,
    receipts:[['Property tax',2770.82],['Other taxes and cess',515.1727],['State untied grants',127.61]],
    services:[['Public works',6309.5692],['Solid waste management',1546.2687],['Public health',237.7879]],
    sources:[['Original approved budget','https://site.bbmp.gov.in/documents/BUDGET%202023-24.pdf'],['Actuals in the 2025–26 budget book',accounts]],
  },
  {
    year:'2024–25',period:'Interim accounts · through Nov 2024',budget:13405.93,spent:5175.022,
    receipts:[['Property tax',3315.05],['Other taxes and cess',590.5272],['State untied grants',24.971]],
    services:[['Public works',3091.9626],['Solid waste management',1054.1726],['Public health',148.353]],
    sources:[['Original approved budget','https://bbmp.gov.in/ucc_file/Final%20GOK%20Approved%20BBMP_Budget_Book_2024_25.pdf'],['Interim actuals in the 2025–26 budget book',accounts]],
  },
  {
    year:'2025–26',period:'Approved estimates · Apr 2025–Mar 2026',budget:20633.49,spent:null,
    receipts:[['Property tax',4100],['Other taxes and cess',718],['Grant and contribution estimates',8778.94]],
    services:[['Public works',14649.55],['Solid waste management',2541.47],['Public health',583.05]],
    sources:[['Government-approved budget book',accounts]],
  },
];
const format = new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
export const crore = (value:number) => `₹${format.format(value)} cr`;
