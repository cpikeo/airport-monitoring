"use client";
import dynamic from "next/dynamic";

// 应用依赖 window（hash 路由、WebGL），仅在浏览器端渲染
const App = dynamic(() => import("@/airport/App"), {
  ssr: false,
  loading: () => <div style={{ display: "grid", placeItems: "center", height: "100vh", color: "#6b7585", fontSize: 13 }}>正在加载保山机场监测平台…</div>,
});
export default function ClientRoot() {
  return <App />;
}
