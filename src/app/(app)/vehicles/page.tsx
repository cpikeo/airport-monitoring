import type { Metadata } from "next";
import { Vehicles } from "@/views/Resources";

export const metadata: Metadata = { title: "车辆管理" };

export default function Page() {
  return <Vehicles />;
}
