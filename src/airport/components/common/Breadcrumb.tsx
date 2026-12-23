import React from 'react';
import { AppIcon } from '../../design-system/icons';

export interface BreadcrumbItem {
  label: string;
  /** 有 onClick 的层级渲染为可点击的上级页面；最后一项永远是当前页面 */
  onClick?: () => void;
  home?: boolean;
}

/**
 * 全站唯一的面包屑（辅助导航，不是视觉焦点）
 * - 14px / 400–500 字重；上级为中性灰，当前页为深色 500；
 * - 分隔符为低对比度 “/”；层级间距 12px；首页图标 14px，与文字间距 8px；
 * - 无背景、无边框、无额外 padding：高度完全由所在的全局顶栏（50px）决定，垂直居中。
 */
export const Breadcrumb: React.FC<{ items: BreadcrumbItem[] }> = ({ items }) => (
  <nav aria-label="面包屑" className="min-w-0">
    <ol className="flex min-w-0 items-center gap-3 whitespace-nowrap text-[14px] leading-none">
      {items.map((item, idx) => {
        const last = idx === items.length - 1;
        const content = (
          <>
            {item.home ? <AppIcon name="dashboard" size={14} className="shrink-0" /> : null}
            <span className={last ? 'truncate' : undefined}>{item.label}</span>
          </>
        );
        return (
          <li key={`${item.label}-${idx}`} className={`flex min-w-0 items-center gap-3 ${last ? '' : 'max-sm:hidden'}`}>
            {last ? (
              <span aria-current="page" className="inline-flex min-w-0 items-center gap-2 font-medium text-[#141F33]">
                {content}
              </span>
            ) : item.onClick ? (
              <button
                type="button"
                onClick={item.onClick}
                className="inline-flex items-center gap-2 rounded-[3px] text-[#5A6578] transition-colors hover:text-[#2457B8]"
              >
                {content}
              </button>
            ) : (
              <span className="inline-flex items-center gap-2 text-[#5A6578]">{content}</span>
            )}
            {last ? null : (
              <span aria-hidden="true" className="select-none text-[#C7C2B6]">
                /
              </span>
            )}
          </li>
        );
      })}
    </ol>
  </nav>
);
