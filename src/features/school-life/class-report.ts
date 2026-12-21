import type { ClassObservations } from './api';
import { observationTotals } from './followup';

export function classReport(students:ClassObservations['students']) {
  const rows=students.map(pupil=>{
    const {parts,total,points}=observationTotals(pupil.record);
    const negative=Object.values(pupil.record.marks).reduce((count,row)=>row.points<0?count+row.count:count,0);
    const recorded=parts.filter(p=>p.score!==null).length;
    const complete=recorded===parts.length;
    const percent=complete?Math.round(total!*100/60):null;
    return {pupil,parts,points,total,negative,recorded,percent,complete,
      support:negative>=3 || (percent!==null && percent<60)};
  });
  const finished=rows.filter(r=>r.complete);
  const average=finished.length?Math.round(finished.reduce((sum,r)=>sum+r.total!,0)*100/(finished.length*60)):null;
  const bands=[['ممتاز',90],['جيد جدًا',80],['جيد',70],['مقبول',60],['دون ٦٠٪',0]] as const;
  const distribution=bands.map(([label,min],i)=>({label,min,
    count:finished.filter(r=>r.percent!>=min && (!i || r.percent!<bands[i-1][1])).length,
  }));
  const support=rows.filter(r=>r.support).sort((a,b)=>b.negative-a.negative || a.points-b.points);
  const sorted=rows.filter(r=>r.points>0).sort((a,b)=>b.points-a.points || a.pupil.name.localeCompare(b.pupil.name,'ar'));
  const leaders=sorted.map((r,i,all)=>({...r,rank:all.findIndex(x=>x.points===r.points)+1}));
  return {rows,finished:finished.length,average,distribution,support,leaders};
}
export type ReportRow=ReturnType<typeof classReport>['rows'][number];

export function yearGrade(row:ReportRow) {
  if (row.percent === null) return row.recorded ? 'رصد جزئي' : 'لم يُرصد';
  if (row.percent >= 90) return 'ممتاز';
  if (row.percent >= 80) return 'جيد جدًا';
  if (row.percent >= 70) return 'جيد';
  if (row.percent >= 60) return 'مقبول';
  return 'يحتاج دعمًا';
}
