import { describe, expect, it } from 'vitest';
import { coverage, criteria, evaluate, weight } from './portfolio';

describe('professional portfolio', () => {
  it('counts coverage once per criterion even when evidence overlaps', () => {
    const result = coverage([{ criteria: [3, 1, 7] }, { criteria: [3] }]);
    expect(result.covered).toBe(3);
    expect(result.percent).toBe(27);
    expect(result.counts[2]).toBe(2);
    expect(coverage([]).percent).toBe(0);
  });
  it('keeps digital training at criterion 3 and the two 5-point criteria in place', () => {
    expect(criteria[2]).toContain('تقنيات');
    expect(criteria.map((_, i) => weight(i+1))).toEqual([10,10,10,10,5,5,10,10,10,10,10]);
    expect(evaluate(Object.fromEntries(criteria.map((_,i)=>[i+1,{level:5}]))))
      .toEqual({assessed:11,earned:100,possible:100});
  });
  it('does not score an unreviewed criterion or a note as zero', () => {
    expect(evaluate({3:{level:4},5:{level:3},7:{note:'ملاحظة'}}))
      .toEqual({assessed:2,earned:11,possible:15});
  });
});
