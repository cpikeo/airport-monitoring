"use client";

import dynamic from "next/dynamic";
import { BootSplash } from "@/airport/components/common/StateViews";

// 工作台依赖浏览器环境（ECharts、本地视图偏好、实时时钟），仅在客户端渲染；业务数据来自 /api/state。
const AirportApp = dynamic(() => import("@/airport/App"), {
  ssr: false,
  loading: () => <BootSplash />,
});

export default function AirportClient() {
  return <AirportApp />;
}
