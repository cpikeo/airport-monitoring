"use client";

import dynamic from "next/dynamic";

// 指挥中心依赖浏览器环境（Cesium / WebGL / ECharts），仅客户端渲染；崩溃隔离在该路由内，不影响后台。
const CommandCenter = dynamic(() => import("@/command-center/CommandCenter"), {
  ssr: false,
  loading: () => (
    <div style={{ height: "100%", background: "#060A12", color: "#8593A8", display: "grid", placeItems: "center", fontFamily: "system-ui" }}>
      正在载入指挥中心…
    </div>
  ),
});

export default function CommandCenterClient() {
  return <CommandCenter />;
}
