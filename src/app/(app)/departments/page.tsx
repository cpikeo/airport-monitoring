import type { Metadata } from "next";
import { Departments } from "@/views/System";

export const metadata: Metadata = { title: "部门管理" };

export default function Page() {
  return <Departments />;
}
