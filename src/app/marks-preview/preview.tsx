'use client';

import {useState} from 'react';
import {ClassMarksEntry} from '../school/_components/class-marks-entry';
import type {TermMark} from '@/lib/teamville-school/term-results';
import {affectiveTraits, psychomotorTraits, traitFeedbackKey, traitRatingOptions} from '@/lib/teamville-school/report-feedback';

const subjects = ['Mathematics', 'English Language', 'Basic Science'];
const pupils = [
  {id: 'sample-one', name: 'Ada Nwosu'},
  {id: 'sample-two', name: 'Emeka Okafor'},
  {id: 'sample-three', name: 'Tomi Adeyemi'},
  {id: 'sample-four', name: 'Zainab Bello'},
];
const initial = subjects.flatMap(subject => pupils.map((pupil, index) => ({
  cycle_id: 'sample', pupil_id: pupil.id, subject,
  midterm: index < 2 ? 34 - index * 5 : null,
  ca: index < 2 ? 34 - index * 5 : null,
  exam: null,
})));

const traits = [
  ...affectiveTraits.map(trait => ({domain: 'Affective' as const, trait})),
  ...psychomotorTraits.map(trait => ({domain: 'Psychomotor' as const, trait})),
];

export function MarksPreview() {
  const [kind, setKind] = useState<'midterm' | 'exam'>('midterm');
  const [showComments, setShowComments] = useState(false);
  const [selectedPupil, setSelectedPupil] = useState(pupils[0].id);
  const [comments, setComments] = useState<Record<string, Record<string, string>>>({});
  const [savedComment, setSavedComment] = useState('');
  const commentKey = kind + ':' + selectedPupil;
  const feedback = comments[commentKey];
  const pupil = pupils.find(item => item.id === selectedPupil)!;

  function saveComment(form: FormData) {
    const values = Object.fromEntries(
      [...traits.map(({domain, trait}) => traitFeedbackKey(domain, trait)), 'comment'].map(field => [field, String(form.get(field) ?? '').trim()]),
    );
    setComments(previous => ({...previous, [commentKey]: values}));
    setSavedComment(commentKey);
  }

  const [marks, setMarks] = useState<TermMark[]>(initial);
  const [revision, setRevision] = useState(0);
  const [savedSubject, setSavedSubject] = useState('');
  function save(form: FormData) {
    const subject = String(form.get('subject'));
    setMarks(previous => previous.map(mark => {
      const entry = form.get('score_' + mark.pupil_id);
      if (mark.subject !== subject || entry === null) return mark;
      const score = Number(entry);
      return kind === 'midterm' ? {...mark, midterm: score, ca: score} : {...mark, exam: score};
    }));
    setSavedSubject(subject);
    setRevision(previous => previous + 1);
  }

  return <div className="sp-school">
    <main className="sp-main" style={{maxWidth: 640, margin: '0 auto', padding: '1rem'}}>
      <h1>Grade 3 results</h1>
      <p>Mr Godswill Erakhumen · ERAKHUMEN</p>
      <p>Local preview with sample pupils. Scores and comments entered here last until you reload.</p>
      <nav className="sp-module-tabs" aria-label="Result type">
        <button type="button" className="sp-button" aria-pressed={!showComments && kind === 'midterm'} onClick={() => {setKind('midterm'); setSavedSubject(''); setShowComments(false);}}>Midterm</button>
        <button type="button" className="sp-button" aria-pressed={!showComments && kind === 'exam'} onClick={() => {setKind('exam'); setSavedSubject(''); setShowComments(false);}}>Exam</button>
        <button type="button" className="sp-button" aria-pressed={showComments} onClick={() => setShowComments(true)}>Teacher comments</button>
      </nav>
      {showComments ? (
        <section className="sp-feedback">
          <header className="sp-feedback-header">
            <h2>Teacher comments</h2>
            <p>Rate each domain from 5 to 1 and write a short note for the family.</p>
            <div className="sp-feedback-context">
              <label className="sp-marks-field">
                Pupil
                <select value={selectedPupil} onChange={event => {setSelectedPupil(event.target.value); setSavedComment('');}}>
                  {pupils.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label className="sp-marks-field">
                Report
                <select value={kind} onChange={event => {
                  setKind(event.target.value === 'exam' ? 'exam' : 'midterm');
                  setSavedComment('');
                }}>
                  <option value="midterm">Midterm</option>
                  <option value="exam">Final</option>
                </select>
              </label>
            </div>
          </header>
          <form key={commentKey + (savedComment === commentKey ? ':saved' : '')} action={saveComment}>
            {(['Affective', 'Psychomotor'] as const).map(domain => (
              <section className="sp-trait-ratings" key={domain}>
                <h3>{domain} Domain</h3>
                {traits.filter(item => item.domain === domain).map(({trait}) => {
                  const field = traitFeedbackKey(domain, trait);
                  return <fieldset key={field}>
                    <legend>{trait}</legend>
                    <div className="sp-feedback-options sp-trait-options">
                      {traitRatingOptions.map(rating => <label key={rating}>
                        <input type="radio" name={field} value={rating} defaultChecked={feedback?.[field] === rating} />
                        <span>{rating}</span>
                      </label>)}
                    </div>
                  </fieldset>;
                })}
              </section>
            ))}
            <div className="sp-feedback-note">
              <label className="sp-marks-field">
                Note to the family
                <textarea name="comment" rows={3} maxLength={500} defaultValue={feedback?.comment ?? ''}
                  placeholder="What is going well? What can the pupil work on next?" />
              </label>
            </div>
            <div className="sp-feedback-save">
              <span role="status">{savedComment === commentKey ? 'Draft saved' : ''}</span>
              <button className="sp-button" type="submit">Save draft</button>
            </div>
          </form>
          {feedback && (
            <section className="sp-feedback-report" aria-label="Report comment preview">
              <h3>{pupil.name} · {kind === 'exam' ? 'Final' : 'Midterm'} report preview</h3>
              {(['Affective', 'Psychomotor'] as const).map(domain => <section className="sp-trait-report" key={domain}>
                <h4>{domain} Domain</h4>
                <div className="sp-table-wrap"><table className="sp-table"><thead><tr><th>Trait</th>{traitRatingOptions.map(rating => <th key={rating}>{rating}</th>)}</tr></thead>
                  <tbody>{traits.filter(item => item.domain === domain).map(({trait}) => <tr key={trait}>
                    <th>{trait}</th>{traitRatingOptions.map(rating => <td key={rating}>{feedback[traitFeedbackKey(domain, trait)] === rating ? '✓' : ''}</td>)}
                  </tr>)}</tbody>
                </table></div>
              </section>)}
              {feedback.comment && <p>{feedback.comment}</p>}
            </section>
          )}
        </section>
      ) : <ClassMarksEntry key={kind + revision} cycle="sample" kind={kind} subjects={subjects} pupils={pupils}
        marks={marks} maximum={kind === 'exam' ? 60 : 40} caMaximum={40}
        initialSubject={savedSubject} save={save} saved={!!savedSubject}/>}
    </main>
  </div>;
}

