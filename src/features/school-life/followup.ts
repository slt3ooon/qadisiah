import type { ObservationSummary } from './api';

export function parseWeight(input:string) {
  const raw=input.trim().replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[٫,]/,'.').replace('−','-');
  if (!/^[+-]?\d{1,3}(\.\d{1,2})?$/.test(raw)) return null;
  const amount=Number(raw);
  return Math.abs(amount)<=100 && Number.isInteger(amount*2)?amount:null;
}

export function evaluationPart(code:string) {
  return categories.find(c=>c.keys.includes(code))?.label;
}

export const medalCodes=['star_of_the_week','calligraphy','reading','distinguished'];
export const shortcuts=['correct','special','kindly','homework_done'];

// The most specific category owns each shared indicator, as in Qadisiyah.
// In particular a missed assignment never also reduces participation.
const categories=[
  {label:'المشاركة',max:15,keys:['correct','miss','kindly','sleep','side_chats','seditious','unreactive','forget_book','mobile_use']},
  {label:'الواجبات',max:10,keys:['homework_done','homework_fail']},
  {label:'الأنشطة الصفية',max:10,keys:['mastered','not_mastered','kept_by_heart','not_kept_by_heart','special']},
  {label:'البحوث والمشروعات',max:5,keys:['applied_research','working_class']},
];

export function observationTotals(record:ObservationSummary) {
  const parts=[
    {label:'الاختبارات القصيرة',max:20,score:record.exam},
    ...categories.map(({label,max,keys})=>{
      const rows=keys.map(k=>record.marks[k]).filter(Boolean);
      const net=rows.reduce((a,b)=>a+b.points,0);
      return {label,max,score:rows.length ? Math.max(0,Math.min(max,net)) : null};
    }),
  ];
  const points=Object.values(record.marks).reduce((a,b)=>a+b.points,0)+(record.exam??0)+record.medals.length*3.5;
  const total=parts.some(p=>p.score!==null) ? parts.reduce((a,b)=>a+(b.score??0),0) : null;
  return {parts,points:Math.round(points*10)/10,total:total===null?null:Math.round(total*100)/100};
}

export function parseExam(input:string) {
  const raw=input.trim().replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[٫,]/,'.');
  return /^\d{1,2}(\.\d{1,2})?$/.test(raw) && Number(raw)<=20 ? Number(raw) : null;
}

export function classSubjectChoices(subjects:string[],classKey:string,pairs:unknown) {
  if (pairs==null) return subjects;
  const assigned=(pairs as Record<string,unknown>)[classKey];
  return subjects.filter(s=>Array.isArray(assigned) && assigned.includes(s));
}

export const numberLabel=(value:number)=>value.toLocaleString('ar-SA',{useGrouping:false,maximumFractionDigits:2}).replace(/\u061c/g,'').replace('-','−');
