import type { Metadata } from "next";
import { Personnel } from "@/views/Resources";

export const metadata: Metadata = { title: "人员管理" };

export default function Page() {
  return <Personnel />;
}
