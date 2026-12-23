import React, { useEffect, useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import { getOperationalStatusMeta, getVehicleTypeMeta } from '../../design-system/iconography';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useToast } from '../../components/common/ToastProvider';
import { useViewMode } from '../../hooks/useViewMode';
import { Button } from '../../components/common/Button';
import { FilterField, ListToolbar, ToolbarAction } from '../../components/common/ListToolbar';
import { Select } from '../../components/common/Select';
import { TableColumn } from '../../components/common/DataTable';
import { DataView } from '../../components/common/DataView';
import { StatusIndicator, StatusTag, mapStatusToTone } from '../../components/common/StatusTag';
import { getCredentialValidity } from '../../services/domainLogic';
import { IconActionButton, SemanticIcon } from '../../components/common/Tooltip';
import { DetailDrawer, DetailField, DetailFieldGrid, DetailSection, EntityLinkButton } from '../../components/common/Drawer';
import { ConfirmModal, FormModal } from '../../components/common/Modal';
import { FormField, SelectInput, TextInput } from '../../components/common/FormControls';
import { Vehicle } from '../../types/domain';

export const VehiclesView: React.FC = () => {
  const {
    state,
    entityJump,
    clearEntityJump,
    jumpToEntity,
    getDepartmentName,
    getTerminalCode,
    getZoneName,
    saveVehicle,
    deleteVehicle,
    hasPermission,
  } = useAirportStore();
  const canEdit = hasPermission('action:archive-edit');
  const { notify } = useToast();

  const [viewMode, setViewMode] = useViewMode('vehicles', 'list');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [runTab, setRunTab] = useState<'all' | Vehicle['runStatus']>('all');
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);

  const [plateNumber, setPlateNumber] = useState('');
  const [vehicleCode, setVehicleCode] = useState('');
  const [vehicleType, setVehicleType] = useState<Vehicle['vehicleType']>('场务巡道车');
  const [departmentId, setDepartmentId] = useState(state.departments[1]?.id || '');
  const [driverName, setDriverName] = useState('');
  const [runStatus, setRunStatus] = useState<Vehicle['runStatus']>('待命');
  const [formError, setFormError] = useState('');

  const getActiveAuthSchemes = (vehicleId: string) =>
    state.authorizations.filter(
      (a) => a.status === '已授权' && a.vehicleIds.includes(vehicleId)
    );

  const getActiveAuthCount = (vehicleId: string) => getActiveAuthSchemes(vehicleId).length;

  useEffect(() => {
    if (entityJump?.route === 'vehicles') {
      const target = state.vehicles.find((v) => v.id === entityJump.entityId);
      if (target) setSelectedVehicle(target);
      clearEntityJump();
    }
  }, [entityJump, state.vehicles, clearEntityJump]);

  const filtered = useMemo(() => {
    return state.vehicles.filter((v) => {
      if (deptFilter !== 'all' && v.departmentId !== deptFilter) return false;
      if (runTab !== 'all' && v.runStatus !== runTab) return false;
      if (typeFilter !== 'all' && v.vehicleType !== typeFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${v.plateNumber} ${v.vehicleCode} ${v.vehicleType} ${v.driverName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.vehicles, deptFilter, runTab, search, typeFilter]);

  const openCreate = () => {
    setEditingId(undefined);
    setPlateNumber('');
    setVehicleCode(`BS-V00${state.vehicles.length + 1}`);
    setVehicleType('场务巡道车');
    setDepartmentId(state.departments[1]?.id || '');
    setDriverName('');
    setRunStatus('待命');
    setFormError('');
    setEditModalOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditingId(v.id);
    setPlateNumber(v.plateNumber);
    setVehicleCode(v.vehicleCode);
    setVehicleType(v.vehicleType);
    setDepartmentId(v.departmentId);
    setDriverName(v.driverName);
    setRunStatus(v.runStatus);
    setFormError('');
    setEditModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plateNumber.trim() || !driverName.trim()) {
      setFormError('请填写车牌号与责任驾驶员');
      return;
    }
    const existing = editingId ? state.vehicles.find((v) => v.id === editingId) : undefined;
    saveVehicle({
      id: editingId,
      plateNumber: plateNumber.trim(),
      vehicleCode: vehicleCode.trim(),
      vehicleType,
      departmentId,
      driverName: driverName.trim(),
      terminalId: existing?.terminalId ?? null,
      runStatus,
      inspectionValidUntil: existing?.inspectionValidUntil || '2027-12-31',
    });
    setEditModalOpen(false);
    notify({ title: editingId ? '车辆档案已更新' : '已新增车辆档案', variant: 'success' });
  };

  const columns: TableColumn<Vehicle>[] = [
    {
      key: 'vehicleType',
      title: '车型',
      align: 'center',
      render: (v) => {
        const meta = getVehicleTypeMeta(v.vehicleType);
        return (
          <div className="flex justify-center">
            <SemanticIcon
              icon={meta.icon}
              label={meta.label}
              description={meta.description}
              toneClass={meta.toneClass}
              surfaceClass={meta.surfaceClass}
              size={14}
            />
          </div>
        );
      },
    },
    {
      key: 'plate',
      title: '车牌 / 内部编号',
      render: (v) => (
        <div>
          <div className="font-semibold text-[#141F33]">{v.plateNumber}</div>
          <div className="font-mono-data text-[11px] text-[#828B9B]">{v.vehicleCode}</div>
        </div>
      ),
    },
    {
      key: 'dept',
      title: '所属部门',
      render: (v) => <span className="text-[13px] text-[#141F33]">{getDepartmentName(v.departmentId)}</span>,
    },
    {
      key: 'driver',
      title: '责任驾驶员',
      render: (v) => <span className="text-[#141F33]">{v.driverName}</span>,
    },
    {
      key: 'terminal',
      title: '车载终端绑定',
      render: (v) => (
        <span
          className={`inline-flex items-center gap-1.5 font-mono-data text-[12px] ${
            v.terminalId ? 'text-[#1A5FD0]' : 'text-[#828B9B]'
          }`}
        >
          <AppIcon name="terminalTower" size={14} />
          <span>{getTerminalCode(v.terminalId)}</span>
        </span>
      ),
    },
    {
      key: 'auth',
      title: '授权状态',
      render: (v) => {
        const cnt = getActiveAuthCount(v.id);
        return (
          <StatusIndicator
            meta={getOperationalStatusMeta(
              cnt > 0 ? '已授权' : '暂无有效授权',
              cnt > 0 ? `已关联 ${cnt} 项有效授权方案` : '当前未匹配生效授权方案'
            )}
            labelOverride={cnt > 0 ? `已授权 (${cnt})` : '暂无授权'}
          />
        );
      },
    },
    {
      key: 'status',
      title: '运行状态',
      render: (v) => <StatusIndicator meta={getOperationalStatusMeta(v.runStatus)} />,
    },
    {
      key: 'actions',
      title: '操作',
      align: 'right',
      render: (v) => (
        <div className="flex items-center justify-end gap-1 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
          <IconActionButton
            icon="edit" disabled={!canEdit}
            label="编辑车辆档案"
            tooltip="编辑车辆档案"
            onClick={() => openEdit(v)}
          />
          <IconActionButton
            icon="trash" disabled={!canEdit}
            label="删除车辆档案"
            tooltip="删除车辆档案（需确认）"
            variant="danger"
            onClick={() => setDeleteTarget(v)}
          />
          <IconActionButton
            icon="view"
            label="查看车辆档案"
            tooltip="查看车辆档案与进出记录"
            onClick={() => setSelectedVehicle(v)}
          />
        </div>
      ),
    },
  ];

  const liveVehicle = selectedVehicle
    ? state.vehicles.find((v) => v.id === selectedVehicle.id) || selectedVehicle
    : null;
  const vehicleAccessHistory = liveVehicle
    ? state.runwayAccessRecords.filter(
        (r) => r.targetType === 'vehicle' && r.targetId === liveVehicle.id
      )
    : [];

  const renderVehicleCard = (v: Vehicle) => {
    const typeMeta = getVehicleTypeMeta(v.vehicleType);
    const authCount = getActiveAuthCount(v.id);

    return (
      <article className="bg-white rounded-[10px] border border-[#E3E8F0] hover:border-[#C5D1E4] hover:shadow-[0_4px_12px_-2px_rgba(16,24,40,0.06)] transition-all p-4 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <SemanticIcon
                icon={typeMeta.icon}
                label={typeMeta.label}
                description={typeMeta.description}
                toneClass={typeMeta.toneClass}
                surfaceClass={typeMeta.surfaceClass}
                size={14}
              />
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedVehicle(v)}
                  className="text-left text-[14px] font-semibold text-[#141F33] hover:text-[#1A5FD0] transition-colors truncate max-w-full focus-visible:outline-2 focus-visible:outline-[#1A5FD0] rounded-[3px]"
                >
                  {v.plateNumber}
                </button>
                <div className="font-mono-data text-[11px] text-[#828B9B] truncate">
                  {v.vehicleCode} · {v.vehicleType}
                </div>
              </div>
            </div>
            <StatusIndicator meta={getOperationalStatusMeta(v.runStatus)} />
          </div>

          <div className="space-y-1 text-[12px] text-[#414B5E]">
            <div className="flex items-center gap-1.5 truncate">
              <AppIcon name="department" size={14} className="text-[#828B9B]" />
              <span className="truncate">
                {getDepartmentName(v.departmentId)} · 驾驶员 {v.driverName}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 font-mono-data text-[12px] ${
                  v.terminalId ? 'text-[#1A5FD0]' : 'text-[#828B9B]'
                }`}
              >
                <AppIcon name="terminalTower" size={14} />
                <span>{getTerminalCode(v.terminalId)}</span>
              </span>
              <StatusIndicator
                meta={getOperationalStatusMeta(
                  authCount > 0 ? '已授权' : '暂无有效授权',
                  authCount > 0 ? `已关联 ${authCount} 项有效授权方案` : '当前未匹配生效授权方案'
                )}
                labelOverride={authCount > 0 ? `已授权 (${authCount})` : '暂无授权'}
              />
            </div>
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#EBEFF5] flex items-center justify-between gap-2">
          <span
            className={`font-mono-data text-[11px] ${
              getCredentialValidity(v.inspectionValidUntil) === 'expired' ? 'text-[#C13A3A] font-medium' : 'text-[#828B9B]'
            }`}
          >
            年检至 {v.inspectionValidUntil}
            {getCredentialValidity(v.inspectionValidUntil) === 'expired' ? ' · 已过期' : ''}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <IconActionButton
              icon="edit" disabled={!canEdit}
              label={`编辑车辆 ${v.plateNumber}`}
              tooltip="编辑车辆档案"
              onClick={() => openEdit(v)}
            />
            <IconActionButton
              icon="trash" disabled={!canEdit}
              label={`删除车辆 ${v.plateNumber}`}
              tooltip="删除车辆档案（需确认）"
              variant="danger"
              onClick={() => setDeleteTarget(v)}
            />
            <IconActionButton
              icon="view"
              label={`查看车辆 ${v.plateNumber}`}
              tooltip="查看车辆档案与进出记录"
              onClick={() => setSelectedVehicle(v)}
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
          value: runTab,
          onChange: (v) => setRunTab(v as 'all' | Vehicle['runStatus']),
          options: [
            { value: 'all', label: '全部车辆', count: state.vehicles.length },
            ...(['运行中', '待命', '维保中'] as const).map((st) => ({
              value: st,
              label: st,
              count: state.vehicles.filter((x) => x.runStatus === st).length,
            })),
          ],
        }}
        search={{ value: search, onChange: setSearch, placeholder: '搜索车牌号、编号、车型或驾驶员...' }}
        activeFilterCount={(deptFilter !== 'all' ? 1 : 0) + (typeFilter !== 'all' ? 1 : 0)}
        onResetFilters={() => { setDeptFilter('all'); setTypeFilter('all'); }}
        resultCount={filtered.length}
        filters={<>
          <FilterField label="所属部门">
            <Select className="w-full" aria-label="按所属部门筛选" placeholder="全部" value={deptFilter} onChange={setDeptFilter} searchable={false}
              options={[{ value: 'all', label: '全部' }, ...state.departments.map((d) => ({ value: d.id, label: d.name }))]} />
          </FilterField>
          <FilterField label="车辆类型">
            <Select className="w-full" aria-label="按车辆类型筛选" placeholder="全部" value={typeFilter} onChange={setTypeFilter} searchable={false}
              options={[{ value: 'all', label: '全部' }, ...['场务巡道车', '消防救援车', '驱鸟作业车', '灯光维护车', '旅客摆渡车', '机务保障车'].map((v) => ({ value: v, label: v }))]} />
          </FilterField>
        </>}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        actions={
          <ToolbarAction
            variant="primary"
            icon="plus"
            label="新增车辆档案"
            disabled={!canEdit}
            disabledReason="当前账号无档案维护权限"
            onClick={openCreate}
          />
        }
      />

      <DataView
        viewMode={viewMode}
        columns={columns}
        renderCard={renderVehicleCard}
        data={filtered}
        rowKey={(v) => v.id}
        onRowClick={(v) => setSelectedVehicle(v)}
      />

      <DetailDrawer
        open={Boolean(liveVehicle)}
        onOpenChange={(open) => !open && setSelectedVehicle(null)}
        title={liveVehicle ? `车辆档案 · ${liveVehicle.plateNumber}` : '车辆详情'}
        subtitle={liveVehicle ? `${liveVehicle.vehicleType} · ${liveVehicle.vehicleCode}` : ''}
        headerMeta={
          liveVehicle ? (
            <>
              <StatusTag label={liveVehicle.runStatus} tone={mapStatusToTone(liveVehicle.runStatus)} />
              <span
                className={`font-mono-data text-[12px] ${
                  getCredentialValidity(liveVehicle.inspectionValidUntil) === 'expired' ? 'text-[#C13A3A] font-medium' : 'text-[#5A6578]'
                }`}
              >
                年检至 {liveVehicle.inspectionValidUntil}
                {getCredentialValidity(liveVehicle.inspectionValidUntil) === 'expired' ? ' · 已过期' : ''}
              </span>
            </>
          ) : null
        }
        footer={
          liveVehicle ? (
            <>
              <Button
                variant="outline"
                icon="edit" disabled={!canEdit}
                onClick={() => openEdit(liveVehicle)}
              >
                编辑档案
              </Button>
              <Button
                variant="danger"
                icon="trash" disabled={!canEdit}
                onClick={() => {
                  const v = liveVehicle;
                  setSelectedVehicle(null);
                  setDeleteTarget(v);
                }}
              >
                删除车辆
              </Button>
              <Button variant="outline" onClick={() => setSelectedVehicle(null)}>
                关闭
              </Button>
            </>
          ) : null
        }
      >
        {liveVehicle ? (
          <>
            <DetailSection title="车辆基本档案" icon="vehicle">
              <DetailFieldGrid>
                <DetailField label="车辆类型" value={liveVehicle.vehicleType} />
                <DetailField label="责任驾驶员" value={liveVehicle.driverName} />
                <DetailField
                  label="内部编号"
                  value={<span className="font-mono-data">{liveVehicle.vehicleCode}</span>}
                />
                <DetailField
                  label="年检有效期"
                  value={
                    <span className="inline-flex items-center gap-2">
                      <span className="font-mono-data">{liveVehicle.inspectionValidUntil}</span>
                      {getCredentialValidity(liveVehicle.inspectionValidUntil) === 'expired' ? (
                        <StatusTag label="已过期" tone="danger" />
                      ) : null}
                    </span>
                  }
                />
              </DetailFieldGrid>
            </DetailSection>

            <DetailSection title="所属部门与车载终端（点击跳转）" icon="link">
              <div className="space-y-2">
                <EntityLinkButton
                  icon="department"
                  label={`所属部门：${getDepartmentName(liveVehicle.departmentId)}`}
                  sublabel="点击前往部门管理查看组织架构与成员"
                  onClick={() => {
                    const deptId = liveVehicle.departmentId;
                    setSelectedVehicle(null);
                    jumpToEntity('sys-departments', deptId);
                  }}
                />
                {liveVehicle.terminalId ? (
                  <EntityLinkButton
                    icon="terminalTower"
                    tone="primary"
                    label={`绑定车载终端：${getTerminalCode(liveVehicle.terminalId)}`}
                    sublabel="点击前往车载终端管理查看 5G-A 信号与故障日志"
                    onClick={() => {
                      const trmId = liveVehicle.terminalId!;
                      setSelectedVehicle(null);
                      jumpToEntity('terminals', trmId);
                    }}
                  />
                ) : (
                  <div className="rounded-[7px] border border-[#E3E8F0] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#5A6578]">
                    暂未安装绑定 5G-A 车载定位终端
                  </div>
                )}
              </div>
            </DetailSection>

            <DetailSection
              title={`已生效授权方案 (${getActiveAuthSchemes(liveVehicle.id).length})`}
              icon="authShield"
            >
              {getActiveAuthSchemes(liveVehicle.id).length === 0 ? (
                <div className="rounded-[8px] border border-[#EBEFF5] bg-[#F8FAFC] p-3 text-[#5A6578]">
                  当前暂无生效授权方案
                </div>
              ) : (
                <div className="space-y-2">
                  {getActiveAuthSchemes(liveVehicle.id).map((s) => (
                    <EntityLinkButton
                      key={s.id}
                      icon="authShield"
                      label={s.name}
                      sublabel={`区域：${s.zoneIds.map(getZoneName).join('、')} · ${s.dailyTimeWindow}`}
                      onClick={() => {
                        setSelectedVehicle(null);
                        jumpToEntity('authorizations', s.id);
                      }}
                    />
                  ))}
                </div>
              )}
            </DetailSection>

            <DetailSection
              title={`关联跑道进出记录 (${vehicleAccessHistory.length})`}
              icon="runwayPlane"
            >
              {vehicleAccessHistory.length === 0 ? (
                <div className="rounded-[8px] border border-[#EBEFF5] bg-[#F8FAFC] p-4 text-center text-[#5A6578]">
                  暂无跑道进出记录
                </div>
              ) : (
                <div className="space-y-2">
                  {vehicleAccessHistory.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => {
                        setSelectedVehicle(null);
                        jumpToEntity('runway-access', acc.id);
                      }}
                      className="w-full text-left rounded-[10px] border border-[#E3E8F0] hover:border-[#B9CCF0] hover:bg-[#F3F7FE] p-3 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#141F33]">
                          {getZoneName(acc.zoneId)} · {acc.recordNo}
                        </div>
                        <div className="text-[12px] text-[#5A6578] mt-0.5 truncate">{acc.purpose}</div>
                      </div>
                      <StatusTag label={acc.status} tone={mapStatusToTone(acc.status)} />
                    </button>
                  ))}
                </div>
              )}
            </DetailSection>
          </>
        ) : null}
      </DetailDrawer>

      <FormModal
        open={editModalOpen}
        onOpenChange={(open) => {
          setEditModalOpen(open);
          if (!open) setFormError('');
        }}
        title={editingId ? '编辑车辆档案' : '新增车辆档案'}
        submitLabel="保存档案"
        validationError={formError || null}
        onSubmit={handleSave}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="车牌号" required htmlFor="veh-plate">
            <TextInput
              id="veh-plate"
              value={plateNumber}
              onChange={(e) => {
                setPlateNumber(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="例如：云M·场务09"
            />
          </FormField>
          <FormField label="内部编号" htmlFor="veh-code">
            <TextInput
              id="veh-code"
              value={vehicleCode}
              onChange={(e) => setVehicleCode(e.target.value)}
            />
          </FormField>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="车辆类型" htmlFor="veh-type">
            <SelectInput
              id="veh-type"
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value as Vehicle['vehicleType'])}
            >
              <option value="场务巡道车">场务巡道车</option>
              <option value="消防救援车">消防救援车</option>
              <option value="驱鸟作业车">驱鸟作业车</option>
              <option value="灯光维护车">灯光维护车</option>
              <option value="机务保障车">机务保障车</option>
              <option value="旅客摆渡车">旅客摆渡车</option>
            </SelectInput>
          </FormField>
          <FormField label="所属部门" htmlFor="veh-dept">
            <SelectInput
              id="veh-dept"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              {state.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </SelectInput>
          </FormField>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="责任驾驶员" required htmlFor="veh-driver">
            <TextInput
              id="veh-driver"
              value={driverName}
              onChange={(e) => {
                setDriverName(e.target.value);
                if (formError) setFormError('');
              }}
            />
          </FormField>
          <FormField label="运行状态" htmlFor="veh-status">
            <SelectInput
              id="veh-status"
              value={runStatus}
              onChange={(e) => setRunStatus(e.target.value as Vehicle['runStatus'])}
            >
              <option value="运行中">运行中</option>
              <option value="待命">待命</option>
              <option value="维保中">维保中</option>
            </SelectInput>
          </FormField>
        </div>
      </FormModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="确认删除车辆档案"
        message={`确认删除车辆「${deleteTarget?.plateNumber}」？删除后将自动解除其关联的车载终端绑定。`}
        confirmLabel="确认删除"
        danger
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteVehicle(deleteTarget.id);
          notify({ title: `已删除车辆 ${deleteTarget.plateNumber}`, variant: 'success' });
        }}
      />
    </div>
  );
};
