import React, { useEffect, useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import {
  getCommSignalMeta,
  getOperationalStatusMeta,
  getVehicleTypeMeta,
} from '../../design-system/iconography';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useToast } from '../../components/common/ToastProvider';
import { useViewMode } from '../../hooks/useViewMode';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { Tabs } from '../../components/common/Tabs';
import { FilterToolbar } from '../../components/common/FilterBar';
import { ViewModeSwitch } from '../../components/common/ViewModeSwitch';
import { TableColumn } from '../../components/common/DataTable';
import { DataView } from '../../components/common/DataView';
import { StatusIndicator, StatusTag, mapStatusToTone } from '../../components/common/StatusTag';
import { IconActionButton, SemanticIcon } from '../../components/common/Tooltip';
import { DetailDrawer, DetailField, DetailFieldGrid, DetailSection, EntityLinkButton } from '../../components/common/Drawer';
import { ConfirmModal, FormModal } from '../../components/common/Modal';
import { FormField, SelectInput, TextInput } from '../../components/common/FormControls';
import { OnlineStatus, VehicleTerminal } from '../../types/domain';

export const TerminalsView: React.FC = () => {
  const {
    state,
    hasPermission,
    entityJump,
    clearEntityJump,
    jumpToEntity,
    getVehicleLabel,
    getZoneName,
    bindTerminal,
    createTerminal,
    updateTerminalStatus,
  } = useAirportStore();
  const { notify } = useToast();

  const [viewMode, setViewMode] = useViewMode('terminals', 'list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OnlineStatus>('all');
  const [selectedTerminal, setSelectedTerminal] = useState<VehicleTerminal | null>(null);
  const [bindTarget, setBindTarget] = useState<VehicleTerminal | null>(null);
  const [bindVehicleId, setBindVehicleId] = useState('');
  const [unbindTarget, setUnbindTarget] = useState<VehicleTerminal | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [newCode, setNewCode] = useState('');
  const [newModel, setNewModel] = useState('5GA-VehBox-X3');
  const [newStationId, setNewStationId] = useState(state.baseStations[0]?.id || '');
  const [formError, setFormError] = useState('');

  const canBind = hasPermission('action:device-bind');

  useEffect(() => {
    if (entityJump?.route === 'terminals') {
      const target = state.terminals.find((t) => t.id === entityJump.entityId);
      if (target) setSelectedTerminal(target);
      clearEntityJump();
    }
  }, [entityJump, state.terminals, clearEntityJump]);

  const filtered = useMemo(() => {
    return state.terminals.filter((t) => {
      if (statusFilter !== 'all' && t.onlineStatus !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${t.code} ${t.model} ${getVehicleLabel(t.vehicleId)} ${getZoneName(t.zoneId)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.terminals, statusFilter, search, getVehicleLabel, getZoneName]);

  const liveTerminal = selectedTerminal
    ? state.terminals.find((t) => t.id === selectedTerminal.id) || selectedTerminal
    : null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCode.trim();
    if (!trimmed) {
      setFormError('请输入车载终端编码');
      return;
    }
    if (state.terminals.some((t) => t.code.toLowerCase() === trimmed.toLowerCase())) {
      setFormError(`车载终端编码「${trimmed}」已存在，请勿重复建档`);
      return;
    }
    createTerminal({ code: trimmed, model: newModel, baseStationId: newStationId });
    setCreateOpen(false);
    setNewCode('');
    setFormError('');
    notify({ title: `车载终端 ${trimmed} 建档完成`, variant: 'success' });
  };

  const columns: TableColumn<VehicleTerminal>[] = [
    {
      key: 'code',
      title: '终端编号 / 型号',
      render: (t) => (
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-[6px] bg-[#EBF0F6] border border-[#CFDCE9] text-[#3F6590] flex items-center justify-center shrink-0">
            <AppIcon name="terminalTower" size={14} />
          </span>
          <div>
            <div className="font-mono-data font-semibold text-[#141F33]">{t.code}</div>
            <div className="text-[11px] text-[#828B9B]">{t.model}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'vehicle',
      title: '绑定车辆',
      render: (t) => {
        const veh = t.vehicleId ? state.vehicles.find((v) => v.id === t.vehicleId) : null;
        if (!veh) {
          return <span className="text-[12px] text-[#828B9B]">未绑定车辆</span>;
        }
        const vehMeta = getVehicleTypeMeta(veh.vehicleType);
        return (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <SemanticIcon
              icon={vehMeta.icon}
              label={vehMeta.label}
              description={vehMeta.description}
              toneClass={vehMeta.toneClass}
              surfaceClass={vehMeta.surfaceClass}
              size={14}
            />
            <span className="font-medium text-[#141F33]">{veh.plateNumber}</span>
          </div>
        );
      },
    },
    {
      key: 'onlineStatus',
      title: '在线状态',
      render: (t) => <StatusIndicator meta={getOperationalStatusMeta(t.onlineStatus)} />,
    },
    {
      key: 'signal',
      title: '通信质量与 RSSI',
      render: (t) => {
        const commMeta = getCommSignalMeta(t.onlineStatus === '离线' ? '离线' : t.signalQuality);
        const signalBase = getOperationalStatusMeta(
          t.onlineStatus === '离线' ? '离线' : t.signalQuality,
          commMeta.description
        );
        return (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <StatusIndicator
              meta={{
                ...signalBase,
                icon: commMeta.icon,
              }}
            />
            <span className="font-mono-data text-[12px] text-[#5A6578]">
              {t.onlineStatus === '离线' ? '-' : `${t.rssiDbm} dBm`}
            </span>
          </div>
        );
      },
    },
    {
      key: 'power',
      title: '供电与定位置信度',
      render: (t) => (
        <div>
          <div className="text-[12px] text-[#141F33]">{t.batteryOrVoltage}</div>
          <div className="text-[11px] text-[#828B9B]">
            置信度 {t.positioningConfidence.replace(' (演示)', '')} · {getZoneName(t.zoneId)}
          </div>
        </div>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      align: 'right',
      render: (t) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canBind ? (
            t.vehicleId ? (
              <IconActionButton
                icon="unbind"
                label="解绑车载终端"
                tooltip="解绑车载终端（需确认）"
                variant="warning"
                onClick={() => setUnbindTarget(t)}
              />
            ) : (
              <IconActionButton
                icon="bind"
                label="绑定保障车辆"
                tooltip="绑定保障车辆"
                variant="primary"
                onClick={() => {
                  setBindTarget(t);
                  setBindVehicleId(
                    state.vehicles.find((v) => !v.terminalId)?.id || state.vehicles[0]?.id || ''
                  );
                }}
              />
            )
          ) : null}
          <IconActionButton
            icon="view"
            label="查看终端详情"
            tooltip="查看终端运行与故障日志"
            onClick={() => setSelectedTerminal(t)}
          />
        </div>
      ),
    },
  ];

  const renderTerminalCard = (t: VehicleTerminal) => {
    const veh = t.vehicleId ? state.vehicles.find((v) => v.id === t.vehicleId) : null;
    const vehMeta = veh ? getVehicleTypeMeta(veh.vehicleType) : null;
    const commMeta = getCommSignalMeta(t.onlineStatus === '离线' ? '离线' : t.signalQuality);
    const signalBase = getOperationalStatusMeta(
      t.onlineStatus === '离线' ? '离线' : t.signalQuality,
      commMeta.description
    );

    return (
      <article className="bg-white rounded-[8px] border border-[#E3E0D8] hover:border-[#C5D1E4] hover:shadow-[0_4px_12px_-2px_rgba(16,24,40,0.06)] transition-all p-4 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-[6px] bg-[#EBF0F6] border border-[#CFDCE9] text-[#3F6590] flex items-center justify-center shrink-0">
                <AppIcon name="terminalTower" size={14} />
              </span>
              <div className="min-w-0">
                <div className="font-mono-data text-[13px] font-semibold text-[#141F33] truncate">
                  {t.code}
                </div>
                <div className="text-[11px] text-[#828B9B] truncate">{t.model}</div>
              </div>
            </div>
            <StatusIndicator meta={getOperationalStatusMeta(t.onlineStatus)} />
          </div>

          <div className="flex items-center gap-2 min-w-0">
            {veh && vehMeta ? (
              <SemanticIcon
                icon={vehMeta.icon}
                label={vehMeta.label}
                description={vehMeta.description}
                toneClass={vehMeta.toneClass}
                surfaceClass={vehMeta.surfaceClass}
                size={14}
              />
            ) : null}
            <button
              type="button"
              onClick={() => setSelectedTerminal(t)}
              className={`text-left text-[14px] font-semibold transition-colors truncate focus-visible:outline-2 focus-visible:outline-[#2457B8] rounded-[3px] ${
                veh ? 'text-[#141F33] hover:text-[#2457B8]' : 'text-[#828B9B] hover:text-[#2457B8]'
              }`}
            >
              {veh ? `${veh.plateNumber} · ${veh.vehicleType}` : '未绑定车辆'}
            </button>
          </div>

          <div className="space-y-1 text-[12px] text-[#414B5E]">
            <div className="flex items-center justify-between gap-2">
              <StatusIndicator meta={{ ...signalBase, icon: commMeta.icon }} />
              <span className="font-mono-data text-[12px] text-[#5A6578]">
                {t.onlineStatus === '离线' ? '-' : `${t.rssiDbm} dBm`}
              </span>
            </div>
            <div className="text-[12px] text-[#5A6578] truncate">
              {t.batteryOrVoltage} · 置信度 {t.positioningConfidence.replace(' (演示)', '')}
            </div>
            <div className="flex items-center gap-1.5 text-[12px] text-[#5A6578]">
              <AppIcon name="location" size={14} className="text-[#828B9B]" />
              <span className="truncate">{getZoneName(t.zoneId)}</span>
            </div>
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#EBE8E1] flex items-center justify-between gap-2">
          <span className="font-mono-data text-[11px] text-[#828B9B] truncate">
            心跳 {t.lastHeartbeatAt}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {canBind ? (
              t.vehicleId ? (
                <IconActionButton
                  icon="unbind"
                  label={`解绑终端 ${t.code}`}
                  tooltip="解绑车载终端（需确认）"
                  variant="warning"
                  onClick={() => setUnbindTarget(t)}
                />
              ) : (
                <IconActionButton
                  icon="bind"
                  label={`绑定车辆 ${t.code}`}
                  tooltip="绑定保障车辆"
                  variant="primary"
                  onClick={() => {
                    setBindTarget(t);
                    setBindVehicleId(
                      state.vehicles.find((v) => !v.terminalId)?.id || state.vehicles[0]?.id || ''
                    );
                  }}
                />
              )
            ) : null}
            <IconActionButton
              icon="view"
              label={`查看终端详情 ${t.code}`}
              tooltip="查看终端运行与故障日志"
              onClick={() => setSelectedTerminal(t)}
            />
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="flex-1 flex flex-col gap-3.5">
      <PageHeader
        title="车载终端管理"
        meta={`在线 ${state.terminals.filter((t) => t.onlineStatus === '在线').length} / ${state.terminals.length} · 异常 ${state.terminals.filter((t) => t.onlineStatus !== '在线').length}`}
        actions={
          canBind ? (
            <Button variant="primary" icon="plus" onClick={() => setCreateOpen(true)}>
              新增终端建档
            </Button>
          ) : null
        }
      />

      <FilterToolbar
        tabs={
          <Tabs
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'all' | OnlineStatus)}
            options={[
              { value: 'all', label: '全部终端', count: state.terminals.length },
              { value: '在线', label: '在线', count: state.terminals.filter((x) => x.onlineStatus === '在线').length },
              { value: '异常', label: '异常', count: state.terminals.filter((x) => x.onlineStatus === '异常').length },
              { value: '离线', label: '离线', count: state.terminals.filter((x) => x.onlineStatus === '离线').length },
            ]}
          />
        }
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="搜索终端编码、车牌号或区域..."
        onReset={() => {
          setSearch('');
        }}
        rightActions={<ViewModeSwitch value={viewMode} onChange={setViewMode} />}
      >
      </FilterToolbar>

      <DataView
        viewMode={viewMode}
        columns={columns}
        renderCard={renderTerminalCard}
        data={filtered}
        rowKey={(t) => t.id}
        onRowClick={(t) => setSelectedTerminal(t)}
      />

      {/* Detail Drawer */}
      <DetailDrawer
        open={Boolean(liveTerminal)}
        onOpenChange={(open) => !open && setSelectedTerminal(null)}
        title={liveTerminal ? `车载终端 · ${liveTerminal.code}` : '终端详情'}
        subtitle={liveTerminal ? `${liveTerminal.model} · 数据来源：${liveTerminal.dataSource}` : ''}
        headerMeta={
          liveTerminal ? (
            <>
              <StatusTag
                label={liveTerminal.onlineStatus}
                tone={mapStatusToTone(liveTerminal.onlineStatus)}
              />
              <StatusTag
                label={`通信：${liveTerminal.signalQuality}`}
                tone={mapStatusToTone(liveTerminal.signalQuality)}
              />
            </>
          ) : null
        }
        footer={
          liveTerminal ? (
            <>
              {canBind ? (
                liveTerminal.vehicleId ? (
                  <Button
                    variant="outline"
                    icon="unlink"
                    onClick={() => setUnbindTarget(liveTerminal)}
                  >
                    解绑终端
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    icon="bind"
                    onClick={() => {
                      setBindTarget(liveTerminal);
                      setBindVehicleId(
                        state.vehicles.find((v) => !v.terminalId)?.id || state.vehicles[0]?.id || ''
                      );
                    }}
                  >
                    绑定保障车辆
                  </Button>
                )
              ) : null}
              {canBind ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    const next = liveTerminal.onlineStatus === '在线' ? '离线' : '在线';
                    updateTerminalStatus(liveTerminal.id, next);
                    notify({ title: `终端 ${liveTerminal.code} 已切换为${next}`, variant: 'info' });
                  }}
                >
                  {liveTerminal.onlineStatus === '在线' ? '标记下线检修' : '恢复上线运行'}
                </Button>
              ) : null}
              <Button variant="outline" onClick={() => setSelectedTerminal(null)}>
                关闭
              </Button>
            </>
          ) : null
        }
      >
        {liveTerminal ? (
          <>
            <DetailSection title="车载终端遥测与信号质量" icon="terminalTower">
              <DetailFieldGrid>
                <DetailField label="当前定位区域" value={getZoneName(liveTerminal.zoneId)} />
                <DetailField
                  label="信号强度 (RSSI)"
                  value={
                    <span className="font-mono-data">
                      {liveTerminal.onlineStatus === '离线' ? '离线' : `${liveTerminal.rssiDbm} dBm`}
                    </span>
                  }
                />
                <DetailField label="供电状态" value={liveTerminal.batteryOrVoltage} />
                <DetailField
                  label="定位置信度"
                  value={liveTerminal.positioningConfidence.replace(' (演示)', '')}
                />
                <DetailField
                  label="最近心跳上报"
                  value={<span className="font-mono-data">{liveTerminal.lastHeartbeatAt}</span>}
                  spanFull
                />
              </DetailFieldGrid>
            </DetailSection>

            <DetailSection title="车辆安装与绑定关系" icon="link">
              {liveTerminal.vehicleId ? (
                <EntityLinkButton
                  icon="vehicle"
                  tone="primary"
                  label={`当前绑定车辆：${getVehicleLabel(liveTerminal.vehicleId)}`}
                  sublabel="点击前往车辆管理查看车型、驾驶员与通行记录"
                  onClick={() => {
                    const vehicleId = liveTerminal.vehicleId!;
                    setSelectedTerminal(null);
                    jumpToEntity('vehicles', vehicleId);
                  }}
                />
              ) : (
                <div className="rounded-[7px] border border-[#E3E0D8] bg-[#FAF9F6] px-3 py-2.5 text-[12px] text-[#5A6578]">
                  当前尚未绑定安装至任何保障车辆。
                </div>
              )}
            </DetailSection>

            <DetailSection title={`故障与异常日志 (${liveTerminal.faultLogs.length})`} icon="alerts">
              {liveTerminal.faultLogs.length === 0 ? (
                <div className="rounded-[8px] border border-[#EBE8E1] bg-[#FAF9F6] p-4 text-center text-[#5A6578]">
                  运行正常，无故障记录
                </div>
              ) : (
                <div className="space-y-2">
                  {liveTerminal.faultLogs.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-[8px] border border-[#E3E0D8] p-3 bg-[#FAF9F6]"
                    >
                      <div className="flex justify-between items-center">
                        <StatusTag label={f.level} tone={mapStatusToTone(f.level)} />
                        <span className="font-mono-data text-[11px] text-[#828B9B]">{f.time}</span>
                      </div>
                      <p className="mt-1.5 text-[12px] text-[#141F33]">{f.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </DetailSection>
          </>
        ) : null}
      </DetailDrawer>

      {/* Bind Vehicle FormModal */}
      <FormModal
        open={Boolean(bindTarget)}
        onOpenChange={(open) => !open && setBindTarget(null)}
        title={`绑定车载终端 ${bindTarget?.code || ''}`}
        description="绑定后将同步更新「车辆管理」档案中的终端关联关系。"
        submitLabel="确认绑定"
        onSubmit={(e) => {
          e.preventDefault();
          if (!bindTarget || !bindVehicleId) return;
          bindTerminal(bindTarget.id, bindVehicleId);
          notify({
            title: `终端 ${bindTarget.code} 已绑定至 ${getVehicleLabel(bindVehicleId)}`,
            variant: 'success',
          });
          setBindTarget(null);
        }}
      >
        <FormField label="选择保障车辆" required htmlFor="bind-veh">
          <SelectInput
            id="bind-veh"
            value={bindVehicleId}
            onChange={(e) => setBindVehicleId(e.target.value)}
          >
            {state.vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.plateNumber} · {v.vehicleType} {v.terminalId ? '[已有终端]' : '[待安装]'}
              </option>
            ))}
          </SelectInput>
        </FormField>
      </FormModal>

      <ConfirmModal
        open={Boolean(unbindTarget)}
        onOpenChange={(open) => !open && setUnbindTarget(null)}
        title="确认解绑车载终端"
        message={`确定将终端「${unbindTarget?.code}」从车辆「${getVehicleLabel(unbindTarget?.vehicleId || null)}」拆解解绑吗？`}
        confirmLabel="确认解绑"
        onConfirm={() => {
          if (!unbindTarget) return;
          bindTerminal(unbindTarget.id, null);
          notify({ title: `终端 ${unbindTarget.code} 已解绑`, variant: 'success' });
        }}
      />

      <FormModal
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setFormError('');
        }}
        title="新增车载终端档案"
        submitLabel="保存建档"
        validationError={formError || null}
        onSubmit={handleCreate}
      >
        <FormField label="终端编号" required htmlFor="trm-code">
          <TextInput
            id="trm-code"
            value={newCode}
            onChange={(e) => {
              setNewCode(e.target.value);
              if (formError) setFormError('');
            }}
            placeholder="例如：OBU-5GA-108"
          />
        </FormField>
        <FormField label="终端型号" htmlFor="trm-model">
          <SelectInput
            id="trm-model"
            value={newModel}
            onChange={(e) => setNewModel(e.target.value)}
          >
            <option value="5GA-VehBox-X3">5GA-VehBox-X3</option>
            <option value="5GA-VehBox-X2">5GA-VehBox-X2</option>
          </SelectInput>
        </FormField>
        <FormField label="默认基站" htmlFor="trm-bs">
          <SelectInput
            id="trm-bs"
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
