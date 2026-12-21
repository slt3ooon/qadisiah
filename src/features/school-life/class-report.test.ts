import { describe,expect,it } from 'vitest';
import { classReport } from './class-report';

function pupil(id:string,exam:number|null,complete=false,negative=0) {
  const row=(points:number,count=1)=>({points,count,daily:0});
  const marks:Record<string,ReturnType<typeof row>>={};
  if(complete) Object.assign(marks,{correct:row(15),special:row(10),homework_done:row(10),applied_research:row(5)});
  if(negative) marks.miss=row(-negative,negative);
  return {id,name:id,attendance:null,absences:0,record:{marks,exam,revision:1,medals:[] as string[],last:null}};
}
describe('class report',()=>{
  it('separates incomplete assessments from a measured grade of zero',()=>{
    const zero=pupil('zero',0,true);
    Object.values(zero.record.marks).forEach(m=>m.points=0);
    const report=classReport([pupil('none',null),pupil('partial',0),zero,pupil('full',20,true)]);
    expect(report.average).toBe(50);
    expect(report.finished).toBe(2);
    expect(report.distribution.map(b=>b.count)).toEqual([1,0,0,0,1]);
    expect(report.support.map(r=>r.pupil.id)).toEqual(['zero']);
  });
  it('flags repeated observations without assigning a grade to missing work',()=>{
    const report=classReport([pupil('a',null,false,2),pupil('b',null,false,3)]);
    expect(report.average).toBeNull();
    expect(report.support.map(r=>r.pupil.id)).toEqual(['b']);
    expect(report.leaders).toEqual([]);
  });
  it('shares places on tied points and keeps medals outside the grade',()=>{
    const medal=pupil('medal',null);
    medal.record.medals=['reading'];
    const report=classReport([medal,pupil('a',20,true),pupil('b',20,true),pupil('empty',null)]);
    expect(report.leaders.map(r=>r.rank)).toEqual([1,1,3]);
    expect(report.average).toBe(100);
    expect(report.finished).toBe(2);
  });
});
