import type { Metadata } from "next";
import { Permissions } from "@/views/System";

export const metadata: Metadata = { title: "权限管理" };

export default function Page() {
  return <Permissions />;
}
