import type { Metadata } from "next";
import CommandCenter from "@/command/CommandCenter";

export const metadata: Metadata = { title: "空地一体化数字孪生指挥中心" };

export default function Page() {
  return <CommandCenter />;
}
