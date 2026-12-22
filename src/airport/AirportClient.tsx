'use client';

import dynamic from 'next/dynamic';
import { BootSplash } from './components/common/StateViews';

// 平台状态依赖浏览器环境（本地存储、时钟、ECharts），因此仅在客户端渲染。
const App = dynamic(() => import('./App'), {
  ssr: false,
  loading: () => <BootSplash />,
});

export function AirportClient() {
  return <App />;
}
