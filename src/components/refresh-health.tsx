"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
export function RefreshHealthButton() {
  const router = useRouter(), [pending, start] = useTransition();
  return <button className="tv-button tv-secondary" disabled={pending} onClick={() => start(() => router.refresh())}>{pending ? "Checking…" : "Run checks again"}</button>;
}
