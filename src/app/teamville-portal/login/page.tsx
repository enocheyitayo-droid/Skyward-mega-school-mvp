import { redirect } from "next/navigation";
import { teamvilleLogin, teamvilleDemo } from "@/lib/teamville/actions";
import { teamvilleAccount, teamvilleDemoEnabled } from "@/lib/teamville/server";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await teamvilleAccount()) redirect("/teamville-portal");
  const q = await searchParams;
  return <main id="main-content" className="tv-login"><span className="tv-eyebrow">Welcome to Teamville</span><h1>Your class starts here.</h1><p>Staff sign in with their school-approved account. New teachers should open the invitation provided by the head of school.</p>{q.error && <p className="tv-error" role="alert">{q.error}</p>}<form action={teamvilleLogin} className="tv-form"><label>Email<input name="email" type="email" maxLength={200} autoComplete="username" required/></label><label>Password<input name="password" type="password" maxLength={128} autoComplete="current-password" required/></label><button className="tv-button">Sign in</button></form>{teamvilleDemoEnabled() && <section className="tv-demo"><h2>Try the local demonstration</h2><p>Use fictional pupil information here. These role shortcuts are unavailable in production.</p><div>{[["demo-head", "Head of School"], ["demo-teacher", "Grade 1 teacher"], ["demo-other", "Grade 2 teacher"]].map(([id, title]) => <form action={teamvilleDemo} key={id}><input type="hidden" name="account" value={id}/><button className="tv-button tv-secondary">{title}</button></form>)}</div></section>}</main>;
}
