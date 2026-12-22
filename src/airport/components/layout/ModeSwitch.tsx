import React, { useEffect, useState } from 'react';
import Link from 'next/link';

/**
 * 双模式切换：ADMINISTRATION（当前）⇄ COMMAND CENTER。
 * 若用户是从指挥中心带着选中对象跳转而来，保存的返回地址会让「返回指挥中心」恢复选中/时间范围/图层。
 */
export const CC_RETURN_KEY = 'airport:cc-return';

export const ModeSwitch: React.FC = () => {
  const [ret, setRet] = useState<string | null>(null);
  useEffect(() => {
    setRet(window.sessionStorage.getItem(CC_RETURN_KEY));
  }, []);
  const seg = 'inline-flex h-[26px] items-center gap-1.5 rounded-[5px] px-2.5 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#2457B8]';
  return (
    <div className="hidden lg:flex items-center gap-1" role="group" aria-label="工作模式">
      <Link href="/" className="grid h-8 w-8 place-items-center rounded-[6px] text-[#5A6578] transition-colors hover:bg-[#F3F2EE] hover:text-[#0F2A47] focus-visible:outline-2 focus-visible:outline-[#2457B8]" title="返回产品入口" aria-label="返回产品入口">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /></svg>
      </Link>
      <div className="flex items-center gap-0.5 rounded-[7px] bg-[#EFEDE7] p-0.5">
        <span className={`${seg} bg-[#0F2A47] text-white`} aria-current="page">运行管理</span>
        <a
          href={ret || '/command-center'}
          className={`${seg} text-[#5A6578] hover:bg-white hover:text-[#0F2A47]`}
          title={ret ? '返回指挥中心并恢复当前选中对象' : '进入运行指挥中心（三维态势）'}
        >
          {ret ? '返回指挥中心' : '指挥中心'}
        </a>
      </div>
    </div>
  );
};
