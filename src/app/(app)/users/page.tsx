import type { Metadata } from "next";
import { UsersPage } from "@/views/System";

export const metadata: Metadata = { title: "用户管理" };

export default function Page() {
  return <UsersPage />;
}
