import React from 'react';
import { AppIcon, AppIconName } from '../../design-system/icons';
import { Button } from './Button';

export const BootSplash: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#F4F6FA]">
    <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
      <div className="w-10 h-10 rounded-[6px] bg-[#0F2A47] flex items-center justify-center">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3.5 3.5v7M6.5 3.5v7M9.5 3.5v7M12.5 3.5v7M15.5 3.5v7M18.5 3.5v7" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M11 14v2.5M11 19v2" stroke="#7FA6EC" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
      <div className="text-[13px] text-[#5A6578]">正在加载保山机场运行安全工作台…</div>
    </div>
  </div>
);

export const EmptyState: React.FC<{
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: AppIconName;
}> = ({
  title = '暂无匹配数据',
  description = '请调整筛选条件，或新增业务记录后再试。',
  actionLabel,
  onAction,
  icon = 'search',
}) => (
  <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
    <div className="w-10 h-10 rounded-full bg-[#F4F6FA] border border-[#E3E8F0] flex items-center justify-center text-[#828B9B] mb-3.5">
      <AppIcon name={icon} size={18} />
    </div>
    <p className="text-[14px] font-semibold text-[#141F33]">{title}</p>
    <p className="mt-1 text-[13px] text-[#5A6578] max-w-sm leading-relaxed">{description}</p>
    {actionLabel && onAction ? (
      <div className="mt-4">
        <Button variant="primary" size="sm" icon="plus" onClick={onAction}>
          {actionLabel}
        </Button>
      </div>
    ) : null}
  </div>
);

export const LoadingTableSkeleton: React.FC<{ rows?: number; cols?: number }> = ({ rows = 5, cols = 5 }) => (
  <div className="w-full divide-y divide-[#EBEFF5]" role="status" aria-label="数据加载中">
    {Array.from({ length: rows }).map((_, rIdx) => (
      <div key={rIdx} className="flex items-center gap-4 px-4 py-3.5">
        {Array.from({ length: cols }).map((__, cIdx) => (
          <div
            key={cIdx}
            className="h-3.5 rounded bg-[#EBEFF5] animate-pulse flex-1"
            style={{ maxWidth: cIdx === 0 ? '140px' : undefined, animationDelay: `${rIdx * 60}ms` }}
          />
        ))}
      </div>
    ))}
  </div>
);

export const ErrorBanner: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="flex items-center justify-between gap-4 rounded-[6px] border border-[#F0C6C0] bg-[#FBEBE8] px-4 py-3 text-[13px] text-[#A52F2F]"
  >
    <div className="flex items-center gap-2">
      <AppIcon name="alertTriangle" size={16} />
      <span>{message}</span>
    </div>
    {onRetry ? (
      <Button variant="outline" size="sm" onClick={onRetry}>
        重试
      </Button>
    ) : null}
  </div>
);

export const NoPermissionView: React.FC<{
  moduleName: string;
  requiredCode?: string;
}> = ({ moduleName, requiredCode }) => (
  <div className="bg-white rounded-[10px] border border-[#E3E8F0] px-6 py-16 flex flex-col items-center justify-center text-center">
    <div className="w-12 h-12 rounded-full bg-[#FBEBE8] text-[#C13A3A] flex items-center justify-center mb-4">
      <AppIcon name="permissionLock" size={24} />
    </div>
    <h2 className="text-[17px] font-semibold text-[#141F33]">无访问权限：{moduleName}</h2>
    <p className="mt-2 text-[13px] text-[#5A6578] max-w-md leading-relaxed">
      当前登录账号所属角色未授予该模块的访问权限
      {requiredCode ? (
        <>
          （<span className="font-mono-data text-[12px] text-[#414B5E]">{requiredCode}</span>）
        </>
      ) : null}
      。如需开通，请联系安全总监在「角色管理」中配置，或通过右上角切换演示视角。
    </p>
  </div>
);
