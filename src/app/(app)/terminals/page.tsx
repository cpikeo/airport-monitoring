import type { Metadata } from "next";
import { Terminals } from "@/views/Resources";

export const metadata: Metadata = { title: "车载终端管理" };

export default function Page() {
  return <Terminals />;
}
