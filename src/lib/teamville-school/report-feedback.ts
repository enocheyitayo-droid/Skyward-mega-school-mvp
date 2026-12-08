export const affectiveTraits = [
  'Attentiveness',
  'Honesty',
  'Neatness',
  'Politeness',
  'Punctuality',
  'Self-control',
] as const;

export const psychomotorTraits = [
  'Handling of tools',
  'Drawing and painting',
  'Handwriting',
  'Speech fluency',
  'Sports and games',
] as const;

export const traitRatingOptions = ['5', '4', '3', '2', '1'] as const;

export const teacherCommentOptions = [
  {label: 'A hard-working student', value: '{name} is a hard-working student.'},
  {label: 'Focused and participative', value: '{name} is a focused learner who participates well in class.'},
  {label: 'Making steady progress', value: '{name} is making steady progress and should keep practising.'},
  {label: 'Cheerful and cooperative', value: '{name} is a cheerful learner who works well with others.'},
  {label: 'Capable with great potential', value: '{name} is a capable learner with great potential.'},
] as const;

export const headOfSchoolCommentOptions = [
  {label: 'Impressive result · Keep shining', value: 'An impressive result. Keep shining like a star, {name}.'},
  {label: 'Excellent effort · Aim high', value: 'Excellent effort, {name}. Keep aiming high and doing your best.'},
  {label: 'Commendable performance · Keep it up', value: 'A commendable performance, {name}. Keep up the good work.'},
  {label: 'Wonderful progress · Keep learning', value: 'Wonderful progress, {name}. Stay curious and keep learning.'},
  {label: 'Well done · Keep moving forward', value: 'Well done, {name}. Your effort is paying off; keep moving forward.'},
] as const;

export const defaultHeadOfSchoolComment = headOfSchoolCommentOptions[0].value;

export function traitFeedbackKey(domain:'Affective'|'Psychomotor',trait:string) {
  return `${domain}: ${trait}`;
}
