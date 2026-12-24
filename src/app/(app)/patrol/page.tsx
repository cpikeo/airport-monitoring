import type { Metadata } from "next";
import { Patrol } from "@/views/Operations";

export const metadata: Metadata = { title: "场务巡检管理" };

export default function Page() {
  return <Patrol />;
}
