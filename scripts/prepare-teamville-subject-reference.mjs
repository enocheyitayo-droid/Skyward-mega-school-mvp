import {readFileSync,writeFileSync} from 'node:fs';
const source=JSON.parse(readFileSync('.data/teamville-migration-review/2026-11-01/historical-results-staging.json','utf8'));
const records=Array.isArray(source)?source:source.records || source.results;if(!Array.isArray(records))throw new Error('Historical staging structure needs inspection');
const classes={};for(const r of records){const cls=String(r.class || r.original_class || r.class_name || r.recorded_class || '').trim();if(!cls)continue;classes[cls] ||=new Set();for(const s of r.subjects||[])if(s.has_entered_components&&s.subject?.trim())classes[cls].add(s.subject.trim());}
const result=Object.fromEntries(Object.entries(classes).map(([k,v])=>[k,[...v].sort()]));
if(!Object.values(result).some(v=>v.length))throw new Error('No named source subjects found');
writeFileSync('src/lib/teamville-school/subject-reference.json',JSON.stringify(result,null,2)+'\n');console.log('Prepared subject names only; no pupil data or marks exported.');
