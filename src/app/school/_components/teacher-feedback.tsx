import {SchoolSubmit} from '@/components/school-submit';
import {saveTeacherFeedback} from '@/lib/teamville-school/result-actions';
import {
 affectiveTraits,
 psychomotorTraits,
 teacherCommentOptions,
 traitFeedbackKey,
 traitRatingOptions,
} from '@/lib/teamville-school/report-feedback';

function TraitRatings({title,domain,traits,feedback}:{title:string;domain:'Affective'|'Psychomotor';traits:readonly string[];feedback:Record<string,string>}) {
 return <section className="sp-trait-ratings">
  <h3>{title}</h3>
  {traits.map(trait => {
   const field=traitFeedbackKey(domain,trait);
   return <fieldset key={trait}>
    <legend>{trait}</legend>
    <div className="sp-feedback-options sp-trait-options">
     {traitRatingOptions.map(rating => (
      <label key={rating}>
       <input type="radio" name={field} value={rating} defaultChecked={feedback[field] === rating}/>
       <span>{rating}</span>
      </label>
     ))}
    </div>
   </fieldset>;
  })}
 </section>;
}

export function TeacherFeedbackFields({feedback = {},name}:{feedback?: Record<string,string>;name:string}) {
 const defaultComment = teacherCommentOptions[0].value;
 const currentComment = feedback.comment || defaultComment;
 const hasPresetComment = teacherCommentOptions.some(option => option.value === currentComment);
 return <>
  <TraitRatings title="Affective Domain" domain="Affective" traits={affectiveTraits} feedback={feedback}/>
  <TraitRatings title="Psychomotor Domain" domain="Psychomotor" traits={psychomotorTraits} feedback={feedback}/>
  <div className="sp-feedback-note">
   <label className="sp-marks-field">
    Teacher’s comment · {name}
    <select name="comment" defaultValue={currentComment}>
     {!hasPresetComment&&<option value={currentComment}>Keep saved comment</option>}
     {teacherCommentOptions.map(option=><option key={option.value} value={option.value}>{option.value.replaceAll('{name}',name)}</option>)}
    </select>
   </label>
  </div>
 </>;
}

export function TeacherFeedbackEditor({cycle,pupil,name,kind,feedback,saved}:{
 cycle:string;pupil:string;name:string;kind:'midterm'|'exam';feedback:Record<string,string>;saved:boolean;
}) {
 return <section id="teacher-feedback" className="sp-feedback sp-no-print">
  <header className="sp-feedback-header">
   <h2>Teacher comments</h2>
   <p>{name} · {kind === 'midterm' ? 'Midterm report' : 'Final report'}</p>
  </header>
  <form key={cycle + pupil + JSON.stringify(feedback)} action={saveTeacherFeedback}>
   <input name="cycle" type="hidden" value={cycle}/>
   <input name="pupil" type="hidden" value={pupil}/>
   <TeacherFeedbackFields feedback={feedback} name={name}/>
   <div className="sp-feedback-save">
    <span role="status">{saved ? 'Draft comment saved' : ''}</span>
    <SchoolSubmit pendingLabel="Saving…">Save draft comment</SchoolSubmit>
   </div>
  </form>
 </section>;
}

export function TeacherFeedbackReport({feedback,pupilName}:{feedback?:Record<string,string>;pupilName:string}) {
 const traitFields=[...affectiveTraits.map(t=>traitFeedbackKey('Affective',t)),...psychomotorTraits.map(t=>traitFeedbackKey('Psychomotor',t))];
 if (!feedback || ![...traitFields,'comment'].some(field => feedback[field])) return null;
 return <section className="sp-feedback-report">
  <h3>Class teacher’s comment</h3>
  <TraitRatingsReport title="Affective Domain" domain="Affective" traits={affectiveTraits} feedback={feedback}/>
  <TraitRatingsReport title="Psychomotor Domain" domain="Psychomotor" traits={psychomotorTraits} feedback={feedback}/>
  {feedback.comment && <p>{feedback.comment.replaceAll('{name}',pupilName)}</p>}
 </section>;
}

function TraitRatingsReport({title,domain,traits,feedback}:{title:string;domain:'Affective'|'Psychomotor';traits:readonly string[];feedback:Record<string,string>}) {
 return <section className="sp-trait-report">
  <h4>{title}</h4>
  <div className="sp-table-wrap"><table className="sp-table"><thead><tr><th>Trait</th>{traitRatingOptions.map(r=><th key={r}>{r}</th>)}</tr></thead>
   <tbody>{traits.map(trait=><tr key={trait}><th>{trait}</th>{traitRatingOptions.map(r=><td key={r}>{feedback[traitFeedbackKey(domain,trait)]===r?'✓':''}</td>)}</tr>)}</tbody>
  </table></div>
 </section>;
}
