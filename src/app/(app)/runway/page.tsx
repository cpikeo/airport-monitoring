import type { Metadata } from "next";
import { Runway } from "@/views/Operations";

export const metadata: Metadata = { title: "跑道进出管理" };

export default function Page() {
  return <Runway />;
}
