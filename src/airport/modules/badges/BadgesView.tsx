import React, { useEffect, useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import { getCommSignalMeta, getOperationalStatusMeta } from '../../design-system/iconography';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useToast } from '../../components/common/ToastProvider';
import { useViewMode } from '../../hooks/useViewMode';
import { Button } from '../../components/common/Button';
import { FilterField, ListToolbar, ToolbarAction } from '../../components/common/ListToolbar';
import { Select } from '../../components/common/Select';
import { TableColumn } from '../../components/common/DataTable';
import { DataView } from '../../components/common/DataView';
import { StatusIndicator, StatusTag, mapStatusToTone } from '../../components/common/StatusTag';
import { IconActionButton, SemanticIcon } from '../../components/common/Tooltip';
import { DetailDrawer, DetailField, DetailFieldGrid, DetailSection, EntityLinkButton } from '../../components/common/Drawer';
import { ConfirmModal, FormModal } from '../../components/common/Modal';
import { FormField, SelectInput, TextInput } from '../../components/common/FormControls';
import { BadgeDevice, OnlineStatus } from '../../types/domain';

export const BadgesView: React.FC = () => {
  const {
    state,
    hasPermission,
    entityJump,
    clearEntityJump,
    jumpToEntity,
    getPersonnelName,
    getZoneName,
    bindBadge,
    createBadge,
    updateBadgeStatus,
  } = useAirportStore();
  const { notify } = useToast();

  const [viewMode, setViewMode] = useViewMode('badges', 'list');
  const [search, setSearch] = useState('');
  const [zoneFilter, setZoneFilter] = useState('all');
  const [issueFilter, setIssueFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | OnlineStatus>('all');
  const [selectedBadge, setSelectedBadge] = useState<BadgeDevice | null>(null);
  const [bindTargetBadge, setBindTargetBadge] = useState<BadgeDevice | null>(null);
  const [bindPersonId, setBindPersonId] = useState('');
  const [unbindConfirmBadge, setUnbindConfirmBadge] = useState<BadgeDevice | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [newCode, setNewCode] = useState('');
  const [newModel, setNewModel] = useState('5GA-Badge-Pro V2');
  const [newStationId, setNewStationId] = useState(state.baseStations[0]?.id || '');
  const [formError, setFormError] = useState('');

  const canBind = hasPermission('action:device-bind');

  useEffect(() => {
    if (entityJump?.route === 'badges') {
      const target = state.badges.find((b) => b.id === entityJump.entityId);
      if (target) setSelectedBadge(target);
      clearEntityJump();
    }
  }, [entityJump, state.badges, clearEntityJump]);

  const filtered = useMemo(() => {
    return state.badges.filter((b) => {
      if (statusFilter !== 'all' && b.onlineStatus !== statusFilter) return false;
      if (zoneFilter !== 'all' && b.zoneId !== zoneFilter) return false;
      if (issueFilter !== 'all' && b.issueStatus !== issueFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const holder = getPersonnelName(b.holderId);
        const hay = `${b.code} ${b.model} ${holder} ${getZoneName(b.zoneId)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.badges, statusFilter, search, getPersonnelName, getZoneName, zoneFilter, issueFilter]);

  const liveBadge = selectedBadge
    ? state.badges.find((b) => b.id === selectedBadge.id) || selectedBadge
    : null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCode.trim();
    if (!trimmed) {
      setFormError('请输入工牌设备编号');
      return;
    }
    if (state.badges.some((b) => b.code.toLowerCase() === trimmed.toLowerCase())) {
      setFormError(`工牌编号「${trimmed}」已存在，请勿重复建档`);
      return;
    }
    createBadge({ code: trimmed, model: newModel, baseStationId: newStationId });
    setCreateOpen(false);
    setNewCode('');
    setFormError('');
    notify({ title: `工牌 ${trimmed} 已入库建档`, variant: 'success' });
  };

  const columns: TableColumn<BadgeDevice>[] = [
    {
      key: 'code',
      title: '工牌编号 / 型号',
      render: (b) => (
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-[6px] bg-[#EAF2FE] border border-[#C6DAF8] text-[#1A5FD0] flex items-center justify-center shrink-0">
            <AppIcon name="badgeContact" size={14} />
          </span>
          <div>
            <div className="font-mono-data font-semibold text-[#141F33]">{b.code}</div>
            <div className="text-[11px] text-[#828B9B]">{b.model}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'holder',
      title: '持有人关联',
      render: (b) => (
        <div>
          <div className="font-medium text-[#141F33]">{getPersonnelName(b.holderId)}</div>
          <div className="text-[11px] text-[#828B9B]">{b.issueStatus}</div>
        </div>
      ),
    },
    {
      key: 'onlineStatus',
      title: '在线状态',
      render: (b) => <StatusIndicator meta={getOperationalStatusMeta(b.onlineStatus)} />,
    },
    {
      key: 'battery',
      title: '剩余电量',
      sortable: true,
      sortValue: (b) => b.battery,
      render: (b) => (
        <div className="flex items-center gap-2 w-[124px]">
          <AppIcon
            name={b.battery <= 20 ? 'batteryLow' : 'battery'}
            size={14}
            className={
              b.battery <= 20
                ? 'text-[#C13A3A]'
                : b.battery <= 50
                  ? 'text-[#B97A16]'
                  : 'text-[#1D7A5C]'
            }
          />
          <div className="flex-1 h-1.5 rounded-full bg-[#EBEFF5] overflow-hidden">
            <div
              className={`h-full rounded-full ${
                b.battery <= 20 ? 'bg-[#C13A3A]' : b.battery <= 50 ? 'bg-[#B97A16]' : 'bg-[#1D7A5C]'
              }`}
              style={{ width: `${b.battery}%` }}
            />
          </div>
          <span className="font-mono-data text-[12px] text-[#141F33] w-8 text-right">
            {b.battery}%
          </span>
        </div>
      ),
    },
    {
      key: 'location',
      title: '定位与 5G-A 通信',
      render: (b) => {
        const commMeta = getCommSignalMeta(b.onlineStatus);
        return (
          <div className="flex items-center gap-2.5">
            <SemanticIcon
              icon={commMeta.icon}
              label={commMeta.label}
              description={commMeta.description}
              toneClass={commMeta.toneClass}
              surfaceClass={commMeta.surfaceClass}
              size={14}
            />
            <div>
              <div className="text-[#141F33]">{getZoneName(b.zoneId)}</div>
              <div className="text-[11px] text-[#828B9B] font-mono-data">
                {b.onlineStatus === '离线'
                  ? '未接入基站'
                  : `${b.signalDbm} dBm · ${
                      state.baseStations.find((s) => s.id === b.baseStationId)?.code || '5G-A'
                    }`}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'actions',
      title: '操作',
      align: 'right',
      render: (b) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canBind ? (
            b.holderId ? (
              <IconActionButton
                icon="unbind"
                label="解绑回收工牌"
                tooltip="解绑回收工牌（需确认）"
                variant="warning"
                onClick={() => setUnbindConfirmBadge(b)}
              />
            ) : (
              <IconActionButton
                icon="bind"
                label="发放并绑定人员"
                tooltip="发放绑定至人员"
                variant="primary"
                onClick={() => {
                  setBindTargetBadge(b);
                  setBindPersonId(state.personnel.find((p) => !p.badgeId)?.id || state.personnel[0]?.id || '');
                }}
              />
            )
          ) : null}
          <IconActionButton
            icon="view"
            label="查看工牌档案"
            tooltip="查看工牌详情与异常记录"
            onClick={() => setSelectedBadge(b)}
          />
        </div>
      ),
    },
  ];

  const renderBadgeCard = (b: BadgeDevice) => {
    const stationCode = state.baseStations.find((s) => s.id === b.baseStationId)?.code || '5G-A';
    return (
      <article className="bg-white rounded-[10px] border border-[#E3E8F0] hover:border-[#C5D1E4] hover:shadow-[0_4px_12px_-2px_rgba(16,24,40,0.06)] transition-all p-4 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-[6px] bg-[#EAF2FE] border border-[#C6DAF8] text-[#1A5FD0] flex items-center justify-center shrink-0">
                <AppIcon name="badgeContact" size={14} />
              </span>
              <div className="min-w-0">
                <div className="font-mono-data text-[13px] font-semibold text-[#141F33] truncate">
                  {b.code}
                </div>
                <div className="text-[11px] text-[#828B9B] truncate">{b.model}</div>
              </div>
            </div>
            <StatusIndicator meta={getOperationalStatusMeta(b.onlineStatus)} />
          </div>

          <div>
            <button
              type="button"
              onClick={() => setSelectedBadge(b)}
              className="text-left text-[14px] font-semibold text-[#141F33] hover:text-[#1A5FD0] transition-colors truncate max-w-full focus-visible:outline-2 focus-visible:outline-[#1A5FD0] rounded-[3px]"
            >
              {getPersonnelName(b.holderId)}
            </button>
            <div className="mt-0.5 text-[12px] text-[#5A6578]">{b.issueStatus}</div>
          </div>

          <div className="space-y-1.5 text-[12px] text-[#414B5E]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 truncate">
                <AppIcon name="location" size={14} className="text-[#828B9B]" />
                <span className="truncate">{getZoneName(b.zoneId)}</span>
              </span>
              <span className="font-mono-data text-[11px] text-[#828B9B] shrink-0">
                {b.onlineStatus === '离线' ? '未接入基站' : `${b.signalDbm} dBm · ${stationCode}`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <AppIcon
                name={b.battery <= 20 ? 'batteryLow' : 'battery'}
                size={14}
                className={
                  b.battery <= 20
                    ? 'text-[#C13A3A]'
                    : b.battery <= 50
                      ? 'text-[#B97A16]'
                      : 'text-[#1D7A5C]'
                }
              />
              <div className="flex-1 h-1.5 rounded-full bg-[#EBEFF5] overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    b.battery <= 20 ? 'bg-[#C13A3A]' : b.battery <= 50 ? 'bg-[#B97A16]' : 'bg-[#1D7A5C]'
                  }`}
                  style={{ width: `${b.battery}%` }}
                />
              </div>
              <span className="font-mono-data text-[12px] text-[#141F33] w-9 text-right">
                {b.battery}%
              </span>
            </div>
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#EBEFF5] flex items-center justify-between gap-2">
          <span className="font-mono-data text-[11px] text-[#828B9B] truncate">
            心跳 {b.lastReportAt}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {canBind ? (
              b.holderId ? (
                <IconActionButton
                  icon="unbind"
                  label={`解绑回收工牌 ${b.code}`}
                  tooltip="解绑回收工牌（需确认）"
                  variant="warning"
                  onClick={() => setUnbindConfirmBadge(b)}
                />
              ) : (
                <IconActionButton
                  icon="bind"
                  label={`发放并绑定工牌 ${b.code}`}
                  tooltip="发放绑定至人员"
                  variant="primary"
                  onClick={() => {
                    setBindTargetBadge(b);
                    setBindPersonId(state.personnel.find((p) => !p.badgeId)?.id || state.personnel[0]?.id || '');
                  }}
                />
              )
            ) : null}
            <IconActionButton
              icon="view"
              label={`查看工牌档案 ${b.code}`}
              tooltip="查看工牌详情与异常记录"
              onClick={() => setSelectedBadge(b)}
            />
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-3">
      <ListToolbar
        tabs={{
          value: statusFilter,
          onChange: (v) => setStatusFilter(v as 'all' | OnlineStatus),
          options: [
            { value: 'all', label: '全部', count: state.badges.length },
            ...(['在线', '异常', '离线'] as const).map((st) => ({
              value: st,
              label: st,
              count: state.badges.filter((x) => x.onlineStatus === st).length,
            })),
          ],
        }}
        search={{ value: search, onChange: setSearch, placeholder: '搜索工牌编号、持有人或所在区域...' }}
        activeFilterCount={(zoneFilter !== 'all' ? 1 : 0) + (issueFilter !== 'all' ? 1 : 0)}
        onResetFilters={() => { setZoneFilter('all'); setIssueFilter('all'); }}
        resultCount={filtered.length}
        filters={<>
          <FilterField label="所在区域">
            <Select className="w-full" aria-label="按所在区域筛选" placeholder="全部" value={zoneFilter} onChange={setZoneFilter} searchable={false}
              options={[{ value: 'all', label: '全部' }, ...state.zones.map((z) => ({ value: z.id, label: z.name }))]} />
          </FilterField>
          <FilterField label="发放状态">
            <Select className="w-full" aria-label="按发放状态筛选" placeholder="全部" value={issueFilter} onChange={setIssueFilter} searchable={false}
              options={[{ value: 'all', label: '全部' }, ...['已发放', '库存待发', '维修停用'].map((v) => ({ value: v, label: v }))]} />
          </FilterField>
        </>}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        actions={
          canBind ? (
            <ToolbarAction variant="primary" icon="plus" label="新增工牌建档" onClick={() => setCreateOpen(true)} />
          ) : null
        }
      />

      <DataView
        viewMode={viewMode}
        columns={columns}
        renderCard={renderBadgeCard}
        data={filtered}
        rowKey={(b) => b.id}
        onRowClick={(b) => setSelectedBadge(b)}
      />

      {/* Badge Detail Drawer */}
      <DetailDrawer
        open={Boolean(liveBadge)}
        onOpenChange={(open) => !open && setSelectedBadge(null)}
        title={liveBadge ? `工牌档案 · ${liveBadge.code}` : '工牌详情'}
        subtitle={liveBadge ? `${liveBadge.model} · 数据来源：${liveBadge.dataSource}` : ''}
        headerMeta={
          liveBadge ? (
            <>
              <StatusTag label={liveBadge.onlineStatus} tone={mapStatusToTone(liveBadge.onlineStatus)} />
              <StatusTag label={liveBadge.issueStatus} tone={mapStatusToTone(liveBadge.issueStatus)} />
            </>
          ) : null
        }
        footer={
          liveBadge ? (
            <>
              {canBind ? (
                liveBadge.holderId ? (
                  <Button
                    variant="outline"
                    icon="unlink"
                    onClick={() => setUnbindConfirmBadge(liveBadge)}
                  >
                    解绑回收
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    icon="bind"
                    onClick={() => {
                      setBindTargetBadge(liveBadge);
                      setBindPersonId(
                        state.personnel.find((p) => !p.badgeId)?.id || state.personnel[0]?.id || ''
                      );
                    }}
                  >
                    发放绑定人员
                  </Button>
                )
              ) : null}
              {canBind && liveBadge.onlineStatus !== '在线' ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    updateBadgeStatus(liveBadge.id, '在线', liveBadge.issueStatus);
                    notify({ title: `工牌 ${liveBadge.code} 已标记为在线`, variant: 'success' });
                  }}
                >
                  模拟上线自检
                </Button>
              ) : null}
              <Button variant="outline" onClick={() => setSelectedBadge(null)}>
                关闭
              </Button>
            </>
          ) : null
        }
      >
        {liveBadge ? (
          <>
            <DetailSection title="设备运行与 5G-A 定位遥测" icon="badgeContact">
              <DetailFieldGrid>
                <DetailField label="所在定位区域" value={getZoneName(liveBadge.zoneId)} />
                <DetailField
                  label="接入 5G-A 基站"
                  value={
                    <span className="font-mono-data">
                      {state.baseStations.find((s) => s.id === liveBadge.baseStationId)?.code || '-'}
                    </span>
                  }
                />
                <DetailField
                  label="剩余电量 / 信号"
                  value={
                    <span className="font-mono-data">
                      {liveBadge.battery}% · {liveBadge.onlineStatus === '离线' ? '离线' : `${liveBadge.signalDbm} dBm`}
                    </span>
                  }
                />
                <DetailField
                  label="最近心跳上报"
                  value={<span className="font-mono-data">{liveBadge.lastReportAt}</span>}
                />
              </DetailFieldGrid>
            </DetailSection>

            <DetailSection title="持有人绑定关系" icon="link">
              {liveBadge.holderId ? (
                <EntityLinkButton
                  icon="personnel"
                  tone="primary"
                  label={`当前持有人：${getPersonnelName(liveBadge.holderId)}`}
                  sublabel="点击前往人员管理查看在岗状态与区域授权"
                  onClick={() => {
                    const holderId = liveBadge.holderId!;
                    setSelectedBadge(null);
                    jumpToEntity('personnel', holderId);
                  }}
                />
              ) : (
                <div className="rounded-[7px] border border-[#E3E8F0] bg-[#F8FAFC] px-3 py-2.5 text-[12px] text-[#5A6578]">
                  当前处于「{liveBadge.issueStatus}」状态，尚未绑定领用人员。
                </div>
              )}
            </DetailSection>

            <DetailSection title={`工牌异常记录 (${liveBadge.anomalies.length})`} icon="alerts">
              {liveBadge.anomalies.length === 0 ? (
                <div className="rounded-[8px] border border-[#EBEFF5] bg-[#F8FAFC] p-4 text-center text-[#5A6578]">
                  近期无低电量或离线异常记录
                </div>
              ) : (
                <div className="space-y-2">
                  {liveBadge.anomalies.map((an) => (
                    <div
                      key={an.id}
                      className="rounded-[8px] border border-[#F0C6C0] bg-[#FBEBE8]/60 p-3"
                    >
                      <div className="flex justify-between font-medium text-[#C13A3A]">
                        <span>{an.type}</span>
                        <span className="font-mono-data text-[11px]">{an.time}</span>
                      </div>
                      <p className="mt-1 text-[12px] text-[#5A6578]">{an.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </DetailSection>
          </>
        ) : null}
      </DetailDrawer>

      {/* Bind FormModal */}
      <FormModal
        open={Boolean(bindTargetBadge)}
        onOpenChange={(open) => !open && setBindTargetBadge(null)}
        title={`发放并绑定工牌 ${bindTargetBadge?.code || ''}`}
        description="绑定后将同步更新「人员管理」档案中的工牌关联关系。"
        submitLabel="确认绑定发放"
        onSubmit={(e) => {
          e.preventDefault();
          if (!bindTargetBadge || !bindPersonId) return;
          bindBadge(bindTargetBadge.id, bindPersonId);
          notify({
            title: `工牌 ${bindTargetBadge.code} 已绑定至 ${getPersonnelName(bindPersonId)}`,
            variant: 'success',
          });
          setBindTargetBadge(null);
        }}
      >
        <FormField label="选择领用人员" required htmlFor="bind-person">
          <SelectInput
            id="bind-person"
            value={bindPersonId}
            onChange={(e) => setBindPersonId(e.target.value)}
          >
            {state.personnel.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.empNo}) {p.badgeId ? `[已绑 ${getPersonnelName(p.id)}]` : '[未发工牌]'}
              </option>
            ))}
          </SelectInput>
        </FormField>
      </FormModal>

      {/* Unbind Confirm */}
      <ConfirmModal
        open={Boolean(unbindConfirmBadge)}
        onOpenChange={(open) => !open && setUnbindConfirmBadge(null)}
        title="确认解绑并回收工牌"
        message={`确定解除工牌「${unbindConfirmBadge?.code}」与「${getPersonnelName(unbindConfirmBadge?.holderId || null)}」的绑定关系并入库待发吗？`}
        confirmLabel="确认回收"
        onConfirm={() => {
          if (!unbindConfirmBadge) return;
          bindBadge(unbindConfirmBadge.id, null);
          notify({ title: `工牌 ${unbindConfirmBadge.code} 已回收解绑`, variant: 'success' });
        }}
      />

      {/* Create Badge FormModal */}
      <FormModal
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setFormError('');
        }}
        title="新增工牌建档"
        submitLabel="保存建档"
        validationError={formError || null}
        onSubmit={handleCreate}
      >
        <FormField label="工牌编号" required htmlFor="bdg-code">
          <TextInput
            id="bdg-code"
            value={newCode}
            onChange={(e) => {
              setNewCode(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="例如：T-055"
          />
        </FormField>
        <FormField label="设备型号" htmlFor="bdg-model">
          <SelectInput
            id="bdg-model"
            value={newModel}
            onChange={(e) => setNewModel(e.target.value)}
          >
            <option value="5GA-Badge-Pro V2">5GA-Badge-Pro V2</option>
            <option value="5GA-Badge-Std V1">5GA-Badge-Std V1</option>
          </SelectInput>
        </FormField>
        <FormField label="默认归属基站" htmlFor="bdg-bs">
          <SelectInput
            id="bdg-bs"
            value={newStationId}
            onChange={(e) => setNewStationId(e.target.value)}
          >
            {state.baseStations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </SelectInput>
        </FormField>
      </FormModal>
    </div>
  );
};
