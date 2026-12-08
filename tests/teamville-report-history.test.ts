import {it,expect} from 'vitest';
import {groupReportHistory,type HistoryReport} from '@/lib/teamville-school/report-history';
it('keeps historical classes separate from promotion and midterm separate from final',()=>{
 const rows:HistoryReport[]=[{id:'old3',session:'2025/2026',className:'LDC 1',term:3,kind:'archive'},{id:'exam',session:'2026/2027',className:'LDC 2',term:1,kind:'exam'},{id:'old1',session:'2025/2026',className:'LDC 1',term:1,kind:'archive'},{id:'ca',session:'2026/2027',className:'LDC 2',term:1,kind:'midterm'}];
 const g=groupReportHistory(rows,{session:'2026/2027',className:'LDC 2'});
 expect(g.map(x=>[x.session,x.className])).toEqual([['2026/2027','LDC 2'],['2025/2026','LDC 1']]);
 expect(g[0].reports.map(r=>r.id)).toEqual(['ca','exam']);expect(g[1].reports.map(r=>r.id)).toEqual(['old1','old3']);expect(rows[0].id).toBe('old3');
});
it('shows a current placement without inventing scores or downloadable reports',()=>{
 const g=groupReportHistory([],{session:'2026/2027',className:'Grade 1'});expect(g).toHaveLength(1);expect(g[0].reports).toEqual([]);expect(groupReportHistory([])).toEqual([]);
});
