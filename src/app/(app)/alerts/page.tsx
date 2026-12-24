import type { Metadata } from "next";
import Alerts from "@/views/Alerts";

export const metadata: Metadata = { title: "告警管理" };

export default function Page() {
  return <Alerts />;
}
