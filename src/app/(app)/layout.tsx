import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { AppProvider, type Data } from "@/store";
import { loadAll } from "@/lib/server-data";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  // 服务端一次性读取全部业务集合，首屏即为真实数据，无加载闪烁。
  const initial = (await loadAll()) as unknown as Data;
  return (
    <AppProvider initial={initial}>
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}
