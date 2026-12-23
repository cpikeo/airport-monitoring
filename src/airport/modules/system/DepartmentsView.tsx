import React, { useEffect, useMemo, useState } from 'react';
import { AppIcon } from '../../design-system/icons';
import { getOperationalStatusMeta, getPersonTypeMeta } from '../../design-system/iconography';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useToast } from '../../components/common/ToastProvider';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { PanelToolbar, ToolbarAction } from '../../components/common/ListToolbar';
import { DataTable, TableColumn } from '../../components/common/DataTable';
import { StatusIndicator } from '../../components/common/StatusTag';
import { IconActionButton, SemanticIcon } from '../../components/common/Tooltip';
import { ConfirmModal, FormModal } from '../../components/common/Modal';
import { FormField, SelectInput, TextArea, TextInput } from '../../components/common/FormControls';
import { Department, Personnel } from '../../types/domain';

export const DepartmentsView: React.FC = () => {
  const { state, entityJump, clearEntityJump, jumpToEntity, getBadgeCode, saveDepartment, deleteDepartment } =
    useAirportStore();
  const { notify } = useToast();

  const [selectedDeptId, setSelectedDeptId] = useState<string>(state.departments[0]?.id || 'dept-root');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [parentId, setParentId] = useState<string | null>('dept-root');
  const [leaderName, setLeaderName] = useState('');
  const [leaderPhone, setLeaderPhone] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  const selectedDept =
    state.departments.find((d) => d.id === selectedDeptId) || state.departments[0];

  useEffect(() => {
    if (entityJump?.route === 'sys-departments') {
      if (state.departments.some((d) => d.id === entityJump.entityId)) {
        setSelectedDeptId(entityJump.entityId);
      }
      clearEntityJump();
    }
  }, [entityJump, state.departments, clearEntityJump]);

  // Collect selected dept + descendant IDs for member roster
  const scopedDeptIds = useMemo(() => {
    const ids = new Set<string>();
    const collect = (id: string) => {
      ids.add(id);
      state.departments.filter((d) => d.parentId === id).forEach((c) => collect(c.id));
    };
    if (selectedDept) collect(selectedDept.id);
    return ids;
  }, [selectedDept, state.departments]);

  const members = useMemo(
    () => state.personnel.filter((p) => scopedDeptIds.has(p.departmentId)),
    [state.personnel, scopedDeptIds]
  );

  const openCreateChild = (parentDeptId: string) => {
    setEditingId(undefined);
    setName('');
    setCode(`DEPT-${state.departments.length + 1}`);
    setParentId(parentDeptId);
    setLeaderName('');
    setLeaderPhone('');
    setDescription('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (dept: Department) => {
    setEditingId(dept.id);
    setName(dept.name);
    setCode(dept.code);
    setParentId(dept.parentId);
    setLeaderName(dept.leaderName);
    setLeaderPhone(dept.leaderPhone);
    setDescription(dept.description);
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !leaderName.trim()) {
      setFormError('请填写部门名称和负责人姓名');
      return;
    }
    saveDepartment({
      id: editingId,
      name: name.trim(),
      code: code.trim(),
      parentId,
      leaderName: leaderName.trim(),
      leaderPhone: leaderPhone.trim() || '0875-2280100',
      description: description.trim() || '机场业务职能部门',
      status: '启用',
    });
    setModalOpen(false);
    notify({ title: editingId ? '部门信息已更新' : '已新增下级部门', variant: 'success' });
  };

  const renderTreeNodes = (pid: string | null, level = 0): React.ReactNode => {
    const children = state.departments.filter((d) => d.parentId === pid);
    if (children.length === 0) return null;
    return (
      <div className="space-y-0.5">
        {children.map((dept) => {
          const isSelected = selectedDept?.id === dept.id;
          return (
            <div key={dept.id}>
              <button
                type="button"
                onClick={() => setSelectedDeptId(dept.id)}
                style={{ paddingLeft: `${12 + level * 18}px` }}
                className={`w-full text-left pr-3 py-2 rounded-[7px] text-[13px] flex items-center justify-between gap-2 transition-colors ${
                  isSelected
                    ? 'bg-[#EAF0FA] text-[#2457B8] font-semibold'
                    : 'text-[#141F33] hover:bg-[#F3F2EE]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <AppIcon
                    name={dept.parentId === null ? 'orgNetwork' : 'department'}
                    size={16}
                    className={isSelected ? 'text-[#2457B8]' : 'text-[#5A6578]'}
                  />
                  <span className="truncate">{dept.name}</span>
                </span>
                <span className="font-mono-data text-[11px] text-[#828B9B] shrink-0">
                  {state.personnel.filter((p) => p.departmentId === dept.id).length}
                </span>
              </button>
              {renderTreeNodes(dept.id, level + 1)}
            </div>
          );
        })}
      </div>
    );
  };

  const memberColumns: TableColumn<Personnel>[] = [
    {
      key: 'personType',
      title: '类别',
      align: 'center',
      render: (p) => {
        const meta = getPersonTypeMeta(p.personType);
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
      key: 'name',
      title: '姓名 / 工号',
      render: (p) => (
        <div>
          <span className="font-medium text-[#141F33]">{p.name}</span>
          <span className="ml-2 font-mono-data text-[11px] text-[#828B9B]">{p.empNo}</span>
        </div>
      ),
    },
    {
      key: 'post',
      title: '岗位职责',
      render: (p) => <span className="text-[#141F33]">{p.post}</span>,
    },
    {
      key: 'badge',
      title: '关联工牌',
      render: (p) => <span className="font-mono-data text-[12px] text-[#2457B8]">{getBadgeCode(p.badgeId)}</span>,
    },
    {
      key: 'status',
      title: '在岗状态',
      render: (p) => <StatusIndicator meta={getOperationalStatusMeta(p.status)} />,
    },
  ];

  const hasChildDepts = selectedDept
    ? state.departments.some((d) => d.parentId === selectedDept.id)
    : false;

  return (
    <div className="flex-1 flex flex-col gap-3.5">
      <PageHeader
        title="部门管理"
        meta={`部门 ${state.departments.length} 个 · 在册人员 ${state.personnel.length} 人`}
      />

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Org Tree */}
        <div className="lg:col-span-4 bg-white rounded-[8px] border border-[#E3E0D8] self-start overflow-hidden">
          <PanelToolbar
            title="组织架构"
            count={state.departments.length}
            actions={
              <ToolbarAction
                variant="primary"
                icon="plus"
                label="新增下级部门"
                disabled={!selectedDept}
                disabledReason="请先在组织架构树中选择上级部门"
                onClick={() => selectedDept && openCreateChild(selectedDept.id)}
              />
            }
          />
          <div className="p-4">{renderTreeNodes(null)}</div>
        </div>

        {/* Right Department Profile + Member Roster */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          {selectedDept ? (
            <div className="bg-white rounded-[8px] border border-[#E3E0D8] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EBE8E1]">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-[16px] font-semibold text-[#141F33]">
                      {selectedDept.name}
                    </h2>
                    <StatusIndicator meta={getOperationalStatusMeta(selectedDept.status)} />
                  </div>
                  <p className="mt-1 text-[13px] text-[#5A6578]">{selectedDept.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => openEdit(selectedDept)}>
                    编辑部门
                  </Button>
                  {selectedDept.parentId !== null && !hasChildDepts && members.length === 0 ? (
                    <IconActionButton
                      icon="trash"
                      label="删除空部门"
                      tooltip="删除空部门（需确认）"
                      variant="danger"
                      onClick={() => setDeleteTarget(selectedDept)}
                    />
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 text-[13px]">
                <div>
                  <div className="text-[12px] text-[#828B9B]">部门编码</div>
                  <div className="mt-0.5 font-mono-data font-medium text-[#141F33]">
                    {selectedDept.code}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#828B9B]">部门负责人</div>
                  <div className="mt-0.5 font-medium text-[#141F33]">
                    {selectedDept.leaderName}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#828B9B]">负责人电话</div>
                  <div className="mt-0.5 font-mono-data text-[#141F33]">
                    {selectedDept.leaderPhone}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          <div className="flex-1 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[14px] font-semibold text-[#141F33]">
                归属及下级部门人员 ({members.length})
              </div>
              <span className="text-[12px] text-[#828B9B]">点击人员行可跳转查看完整档案</span>
            </div>
            <DataTable
              columns={memberColumns}
              data={members}
              rowKey={(p) => p.id}
              onRowClick={(p) => jumpToEntity('personnel', p.id)}
              emptyTitle="该部门下暂无在册人员"
              emptyDescription="可在「人员管理」模块中为人员分配所属部门。"
            />
          </div>
        </div>
      </div>

      <FormModal
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) setFormError('');
        }}
        title={editingId ? '编辑部门信息' : '新增下级部门'}
        submitLabel="保存部门"
        validationError={formError || null}
        onSubmit={handleSave}
      >
        <FormField label="上级部门" htmlFor="dept-parent">
          <SelectInput
            id="dept-parent"
            disabled={editingId === 'dept-root'}
            value={parentId || ''}
            onChange={(e) => setParentId(e.target.value || null)}
          >
            {state.departments
              .filter((d) => d.id !== editingId)
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
          </SelectInput>
        </FormField>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="部门名称" required htmlFor="dept-name">
            <TextInput
              id="dept-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (formError) setFormError('');
              }}
            />
          </FormField>
          <FormField label="部门编码" htmlFor="dept-code">
            <TextInput id="dept-code" value={code} onChange={(e) => setCode(e.target.value)} />
          </FormField>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="负责人姓名" required htmlFor="dept-leader">
            <TextInput
              id="dept-leader"
              value={leaderName}
              onChange={(e) => {
                setLeaderName(e.target.value);
                if (formError) setFormError('');
              }}
            />
          </FormField>
          <FormField label="联系电话" htmlFor="dept-phone">
            <TextInput
              id="dept-phone"
              value={leaderPhone}
              onChange={(e) => setLeaderPhone(e.target.value)}
            />
          </FormField>
        </div>
        <FormField label="职能描述" htmlFor="dept-desc">
          <TextArea
            id="dept-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
      </FormModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="确认删除部门"
        message={`确定删除部门「${deleteTarget?.name}」吗？`}
        danger
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteDepartment(deleteTarget.id);
          setSelectedDeptId('dept-root');
          notify({ title: `已删除部门 ${deleteTarget.name}`, variant: 'success' });
        }}
      />
    </div>
  );
};
