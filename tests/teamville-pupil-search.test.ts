import {it,expect} from 'vitest';
import {suggestPupils,type PupilSuggestion} from '@/lib/teamville-school/pupil-search';
const pupils:PupilSuggestion[]=[{id:'one',name:'ADÉBAYO,  ADA',current_class:'Grade 1',enrolment_status:'active',admission_number:'TV-101'},{id:'two',name:'ADA, BELLO',current_class:'Grade 2',enrolment_status:'active',admission_number:null},{id:'three',name:'Ada Bello',current_class:null,enrolment_status:'leaver',admission_number:null}];
it('finds partial, reordered, punctuation and accent-insensitive names and admission numbers',()=>{
 expect(suggestPupils(pupils,'ada adeb')[0]?.id).toBe('one');
 expect(suggestPupils(pupils,'ADEBAYO ADA')[0]?.id).toBe('one');
 expect(suggestPupils(pupils,'TV 101')[0]?.id).toBe('one');
 expect(suggestPupils(pupils,'bell').map(p=>p.id)).toEqual(['two','three']);
});
it('keeps duplicate names as distinct pupils and never expands the supplied permission scope',()=>{
 expect(suggestPupils(pupils,'ada bello').map(p=>p.id)).toEqual(['two','three']);
 expect(suggestPupils([pupils[0]],'bello')).toEqual([]);
 expect(suggestPupils(pupils,'')).toEqual([]);expect(suggestPupils(pupils,'no-such-pupil')).toEqual([]);
 expect(suggestPupils(pupils,'ada',1)).toHaveLength(1);
});
