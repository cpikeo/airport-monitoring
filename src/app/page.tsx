"use client";

import dynamic from "next/dynamic";

const AirportApp = dynamic(() => import("./AirportApp"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center bg-[#F4F6FA] text-[13px] text-[#5A6578]">
      正在加载运行态势…
    </div>
  ),
});

export default function HomePage() {
  return <AirportApp />;
}
