import type { Metadata } from "next";
import { Badges } from "@/views/Resources";

export const metadata: Metadata = { title: "工牌管理" };

export default function Page() {
  return <Badges />;
}
