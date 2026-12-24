import type { ReactNode } from "react";
import { AppProvider, type Data } from "@/store";
import { loadAll } from "@/lib/server-data";

export const dynamic = "force-dynamic";

/**
 * Independent entry for the spatial command center. It reuses the SAME business collections, store, audit chain and
 * alert-mutation API as the back office (no duplicated vehicle / person / alert system), but has its own full-screen shell.
 */
export default async function CommandLayout({ children }: { children: ReactNode }) {
  const initial = (await loadAll()) as unknown as Data;
  return <AppProvider initial={initial}>{children}</AppProvider>;
}
