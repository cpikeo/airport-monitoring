import type { Metadata } from "next";
import { Roles } from "@/views/System";

export const metadata: Metadata = { title: "角色管理" };

export default function Page() {
  return <Roles />;
}
