import React, { useEffect, useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import {
  getBusinessModuleIcon,
  getLogCategoryMeta,
  getOperationalStatusMeta,
} from '../../design-system/iconography';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useViewMode } from '../../hooks/useViewMode';
import { FilterField, ListToolbar } from '../../components/common/ListToolbar';
import { Select } from '../../components/common/Select';
import { TableColumn } from '../../components/common/DataTable';
import { DataView } from '../../components/common/DataView';
import { StatusIndicator } from '../../components/common/StatusTag';
import { IconActionButton } from '../../components/common/Tooltip';
import {
  DetailDrawer,
  DetailField,
  DetailFieldGrid,
  DetailSection,
  EntityLinkButton,
} from '../../components/common/Drawer';
import { PageRouteKey, SystemLogCategory, SystemLogEntry } from '../../types/domain';

function resolveModuleRoute(moduleName: string): PageRouteKey | null {
  switch (moduleName) {
    case '告警管理':
      return 'alerts';
    case '跑道进出管理':
      return 'runway-access';
    case '场务巡检管理':
      return 'inspections';
    case '工牌管理':
      return 'badges';
    case '车载终端管理':
      return 'terminals';
    case '车辆管理':
      return 'vehicles';
    case '人员管理':
      return 'personnel';
    case '授权方案管理':
      return 'authorizations';
    case '用户管理':
      return 'sys-users';
    case '部门管理':
      return 'sys-departments';
    case '角色管理':
      return 'sys-roles';
    case '权限管理':
      return 'sys-permissions';
    default:
      return null;
  }
}

export const SystemLogsView: React.FC = () => {
  const { state, entityJump, clearEntityJump, setActiveRoute } = useAirportStore();
  const [viewMode, setViewMode] = useViewMode('sys-logs', 'list');
  const [categoryTab, setCategoryTab] = useState<'all' | SystemLogCategory>('all');
  const [search, setSearch] = useState('');
  const [resultFilter, setResultFilter] = useState('all');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [selectedLog, setSelectedLog] = useState<SystemLogEntry | null>(null);

  useEffect(() => {
    if (entityJump && entityJump.route === 'sys-logs') {
      const target = state.logs.find((l) => l.id === entityJump.entityId);
      if (target) {
        setSelectedLog(target);
      }
      clearEntityJump();
    }
  }, [entityJump, state.logs, clearEntityJump]);

  const filtered = useMemo(() => {
    return state.logs.filter((log) => {
      if (categoryTab !== 'all' && log.category !== categoryTab) return false;
      if (resultFilter !== 'all' && log.result !== resultFilter) return false;
      if (moduleFilter !== 'all' && log.module !== moduleFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${log.actor} ${log.module} ${log.action} ${log.target} ${log.detail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.logs, categoryTab, search, resultFilter, moduleFilter]);

  const getCategoryStatusMeta = (category: SystemLogCategory) => {
    const catMeta = getLogCategoryMeta(category);
    return {
      icon: catMeta.icon,
      label: catMeta.label,
      tooltip: catMeta.description,
      tone: (category === '异常日志'
        ? 'danger'
        : category === '权限变更'
          ? 'warning'
          : category === '登录日志'
            ? 'success'
            : 'primary') as 'danger' | 'warning' | 'success' | 'primary',
      emphasis: (category === '异常日志'
        ? 'critical'
        : category === '权限变更'
          ? 'warning'
          : 'calm') as 'critical' | 'warning' | 'calm',
    };
  };

  const columns: TableColumn<SystemLogEntry>[] = [
    {
      key: 'timestamp',
      title: '操作时间',
      sortable: true,
      sortValue: (l) => l.timestamp,
      render: (l) => (
        <span className="font-mono-data text-[12px] text-[#5A6578] whitespace-nowrap">
          {l.timestamp}
        </span>
      ),
    },
    {
      key: 'category',
      title: '日志类别',
      render: (l) => <StatusIndicator meta={getCategoryStatusMeta(l.category)} />,
    },
    {
      key: 'actor',
      title: '操作人 / 来源 IP',
      render: (l) => (
        <div>
          <div className="font-medium text-[#141F33]">{l.actor}</div>
          <div className="font-mono-data text-[11px] text-[#828B9B]">{l.ip}</div>
        </div>
      ),
    },
    {
      key: 'action',
      title: '模块与动作',
      render: (l) => (
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-[6px] bg-[#F4F6FA] border border-[#E3E8F0] text-[#3F6590] flex items-center justify-center shrink-0">
            <AppIcon name={getBusinessModuleIcon(l.module)} size={14} />
          </span>
          <div>
            <div className="text-[#141F33] font-medium">{l.action}</div>
            <div className="text-[11px] text-[#828B9B]">
              {l.module} · 对象 {l.target}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'result',
      title: '执行结果',
      render: (l) => <StatusIndicator meta={getOperationalStatusMeta(l.result)} />,
    },
    {
      key: 'actions',
      title: '操作',
      align: 'right',
      render: (l) => (
        <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
          <IconActionButton
            icon="view"
            label={`查看审计日志 ${l.target}`}
            tooltip="查看审计上下文详情"
            onClick={() => setSelectedLog(l)}
          />
        </div>
      ),
    },
  ];

  const renderLogCard = (l: SystemLogEntry) => (
    <article className="bg-white rounded-[10px] border border-[#E3E8F0] hover:border-[#C5D1E4] hover:shadow-[0_4px_12px_-2px_rgba(16,24,40,0.06)] transition-all p-4 flex flex-col justify-between gap-3">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <StatusIndicator meta={getCategoryStatusMeta(l.category)} />
          <span className="font-mono-data text-[11px] text-[#828B9B] shrink-0">{l.timestamp}</span>
        </div>

        <div className="flex items-start gap-2.5">
          <span className="w-7 h-7 rounded-[6px] bg-[#F4F6FA] border border-[#E3E8F0] text-[#3F6590] flex items-center justify-center shrink-0 mt-0.5">
            <AppIcon name={getBusinessModuleIcon(l.module)} size={14} />
          </span>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => setSelectedLog(l)}
              className="text-left text-[14px] font-semibold text-[#141F33] hover:text-[#1A5FD0] transition-colors line-clamp-1 focus-visible:outline-2 focus-visible:outline-[#1A5FD0] rounded-[3px]"
            >
              {l.action}
            </button>
            <div className="text-[11px] text-[#828B9B] truncate">
              {l.module} · 对象 {l.target}
            </div>
          </div>
        </div>

        <p className="text-[12px] text-[#5A6578] leading-relaxed line-clamp-2">{l.detail}</p>
      </div>

      <div className="pt-2.5 border-t border-[#EBEFF5] flex items-center justify-between gap-2">
        <span className="text-[12px] text-[#5A6578] truncate">
          {l.actor} <span className="font-mono-data text-[11px] text-[#828B9B]">· {l.ip}</span>
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <StatusIndicator meta={getOperationalStatusMeta(l.result)} />
          <IconActionButton
            icon="view"
            label={`查看审计日志 ${l.target}`}
            tooltip="查看审计上下文详情"
            onClick={() => setSelectedLog(l)}
          />
        </div>
      </div>
    </article>
  );

  const selectedModuleRoute = selectedLog ? resolveModuleRoute(selectedLog.module) : null;

  return (
    <div className="flex-1 flex flex-col gap-3">
      <ListToolbar
        tabs={{
          value: categoryTab,
          onChange: (v) => setCategoryTab(v as 'all' | SystemLogCategory),
          options: [
            { value: 'all', label: '全部日志', count: state.logs.length },
            ...(['用户操作', '登录日志', '权限变更', '设备操作', '异常日志'] as const).map((st) => ({
              value: st,
              label: st,
              count: state.logs.filter((x) => x.category === st).length,
            })),
          ],
        }}
        search={{ value: search, onChange: setSearch, placeholder: '搜索操作人、模块、目标编号或详情...' }}
        activeFilterCount={(resultFilter !== 'all' ? 1 : 0) + (moduleFilter !== 'all' ? 1 : 0)}
        onResetFilters={() => { setResultFilter('all'); setModuleFilter('all'); }}
        resultCount={filtered.length}
        filters={<>
          <FilterField label="执行结果">
            <Select className="w-full" aria-label="按执行结果筛选" placeholder="全部" value={resultFilter} onChange={setResultFilter} searchable={false}
              options={[{ value: 'all', label: '全部' }, ...['成功', '失败', '告警'].map((v) => ({ value: v, label: v }))]} />
          </FilterField>
          <FilterField label="所属模块">
            <Select className="w-full" aria-label="按所属模块筛选" placeholder="全部" value={moduleFilter} onChange={setModuleFilter} searchable={false}
              options={[{ value: 'all', label: '全部' }, ...Array.from(new Set(state.logs.map((l) => l.module))).map((v) => ({ value: v, label: v }))]} />
          </FilterField>
        </>}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />

      <DataView
        viewMode={viewMode}
        columns={columns}
        renderCard={renderLogCard}
        data={filtered}
        rowKey={(l) => l.id}
        onRowClick={(l) => setSelectedLog(l)}
      />

      <DetailDrawer
        open={Boolean(selectedLog)}
        onOpenChange={(open) => !open && setSelectedLog(null)}
        title="审计日志详情"
        subtitle={selectedLog ? `${selectedLog.module} · ${selectedLog.timestamp}` : ''}
        headerMeta={
          selectedLog ? (
            <>
              <StatusIndicator meta={getCategoryStatusMeta(selectedLog.category)} />
              <StatusIndicator meta={getOperationalStatusMeta(selectedLog.result)} />
            </>
          ) : null
        }
      >
        {selectedLog ? (
          <div className="space-y-5">
            <DetailSection title="操作上下文" icon="log">
              <DetailFieldGrid>
                <DetailField label="操作人" value={selectedLog.actor} />
                <DetailField
                  label="来源 IP"
                  value={<span className="font-mono-data">{selectedLog.ip}</span>}
                />
                <DetailField label="业务模块" value={selectedLog.module} />
                <DetailField label="操作动作" value={selectedLog.action} />
                <DetailField
                  label="关联对象"
                  value={<span className="font-mono-data text-[#1A5FD0]">{selectedLog.target}</span>}
                  spanFull
                />
              </DetailFieldGrid>
            </DetailSection>

            <DetailSection title="审计记录详情" icon="info">
              <div className="rounded-[10px] border border-[#E3E8F0] bg-[#F8FAFC] p-3.5 text-[13px] text-[#141F33] leading-relaxed">
                {selectedLog.detail}
              </div>
            </DetailSection>

            {selectedModuleRoute ? (
              <DetailSection title="关联模块跳转" icon="layers">
                <EntityLinkButton
                  icon={getBusinessModuleIcon(selectedLog.module)}
                  label={`前往「${selectedLog.module}」`}
                  sublabel={`关联记录对象：${selectedLog.target}`}
                  tone="primary"
                  onClick={() => {
                    setSelectedLog(null);
                    setActiveRoute(selectedModuleRoute);
                  }}
                />
              </DetailSection>
            ) : null}
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
};

