import React from 'react';
import { AppIcon } from '../../design-system/icons';
import { Button } from './Button';

export const EmptyState: React.FC<{
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({
  title = '暂无匹配数据',
  description = '请调整筛选条件或新增业务记录后再试。',
  actionLabel,
  onAction,
}) => (
  <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
    <div className="w-11 h-11 rounded-[10px] bg-[#F4F6F8] border border-[#E6EAF0] flex items-center justify-center text-[#8A94A6] mb-3">
      <AppIcon name="info" size={20} />
    </div>
    <p className="text-[14px] font-semibold text-[#202938]">{title}</p>
    <p className="mt-1 text-[13px] text-[#667085] max-w-sm">{description}</p>
    {actionLabel && onAction ? (
      <div className="mt-4">
        <Button variant="primary" size="sm" icon="plus" onClick={onAction}>
          {actionLabel}
        </Button>
      </div>
    ) : null}
  </div>
);

export const LoadingTableSkeleton: React.FC<{ rows?: number; cols?: number }> = ({
  rows = 5,
  cols = 5,
}) => (
  <div className="w-full divide-y divide-[#EDF0F4]">
    {Array.from({ length: rows }).map((_, rIdx) => (
      <div key={rIdx} className="flex items-center gap-4 px-4 py-3">
        {Array.from({ length: cols }).map((__, cIdx) => (
          <div
            key={cIdx}
            className="h-4 rounded bg-[#EDF0F4] animate-pulse flex-1"
            style={{ maxWidth: cIdx === 0 ? '140px' : undefined }}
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
    className="flex items-center justify-between gap-4 rounded-[8px] border border-[#F4CECE] bg-[#FCEEEE] px-4 py-3 text-[13px] text-[#D14B4B]"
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
  <div className="bg-white rounded-[10px] border border-[#E6EAF0] p-12 flex flex-col items-center justify-center text-center">
    <div className="w-12 h-12 rounded-[10px] bg-[#FCEEEE] text-[#D14B4B] flex items-center justify-center mb-3">
      <AppIcon name="permissionLock" size={24} />
    </div>
    <h2 className="text-[16px] font-semibold text-[#202938]">无访问权限：{moduleName}</h2>
    <p className="mt-1.5 text-[13px] text-[#667085] max-w-md">
      当前登录账号所属角色未授予该模块访问权限{requiredCode ? `（${requiredCode}）` : ''}。如需开通，请联系安全总监在「角色管理」中配置。
    </p>
  </div>
);
