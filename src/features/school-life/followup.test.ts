import { describe, expect, it } from 'vitest';
import { classSubjectChoices, observationTotals, parseExam, parseWeight, evaluationPart } from './followup';

const mark=(points:number)=>({count:1,daily:1,points});
describe('Qadisiyah classroom observations',()=>{
  it('keeps unrecorded grades distinct from zero',()=>{
    expect(observationTotals({marks:{},medals:['reading'],exam:null})).toMatchObject({total:null,points:3.5});
    expect(observationTotals({marks:{},medals:[],exam:0}).total).toBe(0);
  });
  it('counts each indicator once, caps each component and excludes medals from the grade',()=>{
    const result=observationTotals({exam:19.5,medals:['reading'],marks:{
      correct:mark(12),homework_done:mark(4),homework_fail:mark(-1),applied_research:mark(7),
      special:mark(1.5),sleep:mark(-5),crown:mark(3),
    }});
    expect(result.parts.map(p=>p.score)).toEqual([19.5,7,3,1.5,5]);
    expect(result.total).toBe(36);
    expect(result.points).toBe(44.5);
    expect(observationTotals({exam:20,medals:[],marks:{correct:mark(50),special:mark(11),homework_done:mark(20),working_class:mark(9)}}).total).toBe(60);
  });
  it('accepts Arabic decimal input and refuses scores outside the range',()=>{
    expect(parseExam('١٧٫٥')).toBe(17.5);
    expect(parseExam('0')).toBe(0);
    for (const bad of ['','-2','٢٠٫١','1e1','1.444','_']) expect(parseExam(bad)).toBeNull();
  });
  it('validates signed half-point weights, including Arabic input and zero',()=>{
    for (const [input,value] of [['−١٫٥',-1.5],['+2.5',2.5],['٠',0],['-100',-100],['2,50',2.5]] as const) {
      expect(parseWeight(input)).toBe(value);
    }
    for (const bad of ['','2.25','١٫٦','-١٠١','2e0','5+','100.5']) expect(parseWeight(bad)).toBeNull();
  });
  it('counts custom evaluations only in points and uses the configured category for built-in items',()=>{
    expect(evaluationPart('homework_fail')).toBe('الواجبات');
    expect(evaluationPart('custom_1')).toBeUndefined();
    const result=observationTotals({marks:{custom_1:mark(8),correct:mark(1.5)},medals:[],exam:null});
    expect(result).toMatchObject({points:9.5,total:1.5});
  });
  it('preserves imported subject-class assignments',()=>{
    expect(classSubjectChoices(['علوم','فن'],'أ|٢',{'أ|٢':['فن']})).toEqual(['فن']);
    expect(classSubjectChoices(['علوم'],'أ|٢',{})).toEqual([]);
    expect(classSubjectChoices(['علوم'],'أ|٢',null)).toEqual(['علوم']);
  });
});
