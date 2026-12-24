import type { Metadata } from "next";
import { AuthPlans } from "@/views/Operations";

export const metadata: Metadata = { title: "授权方案管理" };

export default function Page() {
  return <AuthPlans />;
}
