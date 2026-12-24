import type { Metadata } from "next";
import { Logs } from "@/views/System";

export const metadata: Metadata = { title: "系统日志" };

export default function Page() {
  return <Logs />;
}
