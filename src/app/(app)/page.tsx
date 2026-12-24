import type { Metadata } from "next";
import Home from "@/views/Home";

export const metadata: Metadata = { title: "运行总览" };

export default function Page() {
  return <Home />;
}
