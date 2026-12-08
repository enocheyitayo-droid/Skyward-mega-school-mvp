import {notFound} from 'next/navigation';
import {MarksPreview} from './preview';
import '../school/school.css';
import '../school/marks-entry.css';

export default function Page() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <MarksPreview />;
}
