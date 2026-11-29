import { caseId, type StaffCase } from './cases';
import { wardLabel } from './geo';

const corporationDirectory = 'https://www.bbmpeaasthi.karnataka.gov.in/subpage.html?sid=U2FsdGVkX19S44sZZlG5UdnTFkP%2BrEdF8Eg3ZSmiuXo%3D';
const corporationOffices: Record<string, {office: string; development: string; phone: string}> = {
  Central: {office:'commissionerbccc@gmail.com',development:'adcdevelopmentbccc@gmail.com',phone:'9480685577'},
  East: {office:'commissioner.becc@gmail.com',development:'acdbecc@gmail.com',phone:'9480683901'},
  West: {office:'commissioner.bwcc@gmail.com',development:'addl.commbwcc2025@gmail.com',phone:'9972246800'},
  North: {office:'bengalurunorthcitycorporation@gmail.com',development:'additionalcommissionerbncc@gmail.com',phone:'9480684949'},
  South: {office:'comm.south.gba@gmail.com',development:'gbaadditionalcommissionersouth@gmail.com',phone:'9482509549'},
};

export function wardContact(issue: StaffCase, priority: string) {
  const { ward, department, pin } = issue;
  const corporation = corporationOffices[ward.corporation];
  const water = department === 'Water and sewerage';
  const contact = water ? {
    label:'BWSSB central office', email:'chairman@bwssb.gov.in', phone:'1916',
    source:'https://bengaluruurban.nic.in/en/department/bangalore-water-supply-and-sewerage-board/',
  } : corporation ? {
    label:`Bengaluru ${ward.corporation} City Corporation · ${department === 'Ward office' ? 'Commissioner’s office' : 'Development office'}`,
    email: department === 'Ward office' ? corporation.office : corporation.development,
    phone: corporation.phone, source: corporationDirectory,
  } : {
    label:'Greater Bengaluru Authority · Head office', email:'comm@bbmp.gov.in', phone:'1533',
    source:'https://site.bbmp.gov.in/contact.html',
  };
  const reference = caseId(issue.id);
  const location = `https://www.openstreetmap.org/?mlat=${pin.lat}&mlon=${pin.lng}#map=18/${pin.lat}/${pin.lng}`;
  const subject = `Civic issue referral ${reference} · ${wardLabel(ward)}`;
  const body = [
    'Hello,',
    `Please review this referral or direct it to the officer responsible for ${department.toLowerCase()} in ${wardLabel(ward)}.`,
    `Case: ${reference}\nCategory: ${issue.category}\nPriority: ${priority}\nLocation: ${location}`,
    'Please confirm the correct point of contact and the next step.',
    'Thank you,\nCIVICORE ward team',
  ].join('\n\n');
  return {...contact, mailto:`mailto:${contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`};
}
