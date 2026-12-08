import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import "./teamville.css";

export const metadata: Metadata = { title: { default: "Teamville staff portal", template: "%s | Teamville" }, description: "Teamville staff onboarding and class list review.", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function TeamvilleLayout({ children }: { children: React.ReactNode }) {
  return <div className="tv-portal"><header className="tv-header"><Link href="/teamville-portal" className="tv-brand"><Image src="/brand/teamville-logo.png" alt="" width={52} height={52}/><span><strong>Teamville</strong><small>Staff & pupil onboarding</small></span></Link><Link href="/">School website</Link></header>{children}<footer className="tv-footer">Teamville Montessori School · School and home, connected</footer></div>;
}
