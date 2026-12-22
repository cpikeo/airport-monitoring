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
  return (
    <div className="hidden xl:flex items-center gap-1 rounded-[6px] border border-[#E3E0D8] bg-[#FAF9F6] p-0.5 text-[12px]" role="group" aria-label="工作模式">
      <Link href="/" className="px-2 py-1 rounded-[4px] text-[#5A6578] hover:bg-white" title="返回产品入口">入口</Link>
      <span className="px-2 py-1 rounded-[4px] bg-white font-medium text-[#0F2A47] shadow-sm border border-[#E3E0D8]" aria-current="page">运行管理</span>
      <a
        href={ret || '/command-center'}
        className="px-2 py-1 rounded-[4px] bg-[#0F2A47] text-white hover:bg-[#143a63]"
        title={ret ? '返回指挥中心并恢复当前选中对象' : '进入运行指挥中心（三维态势）'}
      >
        {ret ? '返回指挥中心' : '指挥中心'}
      </a>
    </div>
  );
};
