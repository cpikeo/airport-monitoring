import React, { useEffect, useMemo, useState } from 'react';
import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/common/Button';
import { FilePicker, FormField, TextArea, TextInput } from '../../components/common/FormControls';
import { Select, type SelectOption } from '../../components/common/Select';
import { AppIcon } from '../../design-system/icons';
import { StatusTag, mapStatusToTone } from '../../components/common/StatusTag';
import { useAirportStore } from '../../stores/AirportStoreContext';
import { useToast } from '../../components/common/ToastProvider';
import { ALERT_ACTIONS, CATEGORY_META } from '../../services/alertRules';
import type { AlertActionKey, AlertEvent, RiskLevel } from '../../types/domain';
import { RiskBadge } from './alertUi';

interface Props {
  alert: AlertEvent;
  action: AlertActionKey;
  onClose: () => void;
  onDone: (action: AlertActionKey) => void;
}

const RISK_OPTIONS: SelectOption[] = [
  { value: '高', label: '高风险', icon: 'alertTriangle', description: '需要立即处置并通报运行指挥' },
  { value: '中', label: '中风险', icon: 'alertCircle', description: '需尽快处置，持续关注' },
  { value: '低', label: '低风险', icon: 'info', description: '按常规流程处置' },
];

/** yyyy-MM-ddTHH:mm → yyyy-MM-dd HH:mm */
const fmtDue = (v: string) => (v ? v.replace('T', ' ') : null);

/**
 * 统一处置弹窗：按动作定义渲染所需字段（责任人 / 时限 / 风险调整 / 处置措施 / 附件 / 说明），
 * 校验未通过时就近提示并聚焦；提交后由 store 做权限、状态机校验，失败原因原样反馈。
 */
export const AlertActionDialog: React.FC<Props> = ({ alert, action, onClose, onDone }) => {
  const def = ALERT_ACTIONS[action];
  const { state, handleAlertAction } = useAirportStore();
  const { notify } = useToast();

  const [note, setNote] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [riskLevel, setRiskLevel] = useState<RiskLevel>(alert.risk.level);
  const [riskReason, setRiskReason] = useState('');
  const [measures, setMeasures] = useState<string[]>([]);
  const [files, setFiles] = useState<Array<{ name: string; size: number }>>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setNote('');
    setAssigneeId('');
    setDueAt('');
    setRiskLevel(alert.risk.level);
    setRiskReason('');
    setMeasures([]);
    setFiles([]);
    setErrors({});
  }, [action, alert.id, alert.risk.level]);

  const personOptions = useMemo<SelectOption[]>(
    () =>
      state.personnel
        .filter((p) => p.status === '在岗')
        .filter((p) => !(action === 'transfer' && p.id === alert.assigneeId))
        .map((p) => ({
          value: p.id,
          label: p.name,
          icon: 'personnel' as const,
          description: `${state.departments.find((d) => d.id === p.departmentId)?.name ?? '未分配部门'} · ${p.post}`,
          keywords: `${p.empNo} ${p.phone}`,
          meta: p.empNo,
          group: state.departments.find((d) => d.id === p.departmentId)?.name,
        })),
    [state.personnel, state.departments, action, alert.assigneeId],
  );

  const measureOptions = useMemo<SelectOption[]>(
    () => CATEGORY_META[alert.category].measures.map((m) => ({ value: m, label: m })),
    [alert.category],
  );

  const currentAssignee = state.personnel.find((p) => p.id === alert.assigneeId);
  const riskChanged = def.allowRiskAdjust && riskLevel !== alert.risk.level;

  const validate = () => {
    const e: Record<string, string> = {};
    if (def.needsAssignee && !assigneeId) e.assignee = '请选择责任人';
    if (def.needsMeasures && measures.length === 0) e.measures = '请至少选择一项已采取的处置措施';
    if (riskChanged && !riskReason.trim()) e.riskReason = '调整风险等级必须填写原因';
    if (def.noteRequired && !note.trim()) e.note = `请填写${def.noteLabel}`;
    if (dueAt && dueAt < new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) && action === 'dispatch') {
      e.dueAt = '要求完成时间不能早于当前时间';
    }
    setErrors(e);
    return e;
  };

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = validate();
    if (Object.keys(e).length > 0) {
      const first = Object.keys(e)[0];
      (document.getElementById(`alert-act-${first}`) as HTMLElement | null)?.focus();
      return;
    }
    setSubmitting(true);
    const result = handleAlertAction({
      alertId: alert.id,
      action,
      note,
      assigneeId: def.needsAssignee ? assigneeId : undefined,
      dueAt: def.needsDueAt ? fmtDue(dueAt) : undefined,
      riskLevel: def.allowRiskAdjust ? riskLevel : undefined,
      riskReason: riskChanged ? riskReason : undefined,
      measures: def.needsMeasures ? measures : undefined,
      attachments: def.allowAttachments ? files : undefined,
    });
    setSubmitting(false);
    if (!result.ok) {
      notify({ title: `「${def.label}」未能执行`, description: result.error, variant: 'error' });
      return;
    }
    notify({ title: `${alert.alertNo}：${def.label}成功`, description: `状态：${alert.status} → ${def.to}`, variant: 'success' });
    onDone(action);
    onClose();
  };

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={def.label}
      description={`${alert.alertNo} · ${alert.category} · ${alert.title}`}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            variant={def.tone === 'danger' ? 'danger' : 'primary'}
            icon={def.icon}
            loading={submitting}
            onClick={() => (document.getElementById('alert-action-form') as HTMLFormElement | null)?.requestSubmit()}
          >
            {def.label}
          </Button>
        </>
      }
    >
      <form id="alert-action-form" onSubmit={submit} noValidate className="space-y-4">
        <div className="flex items-center gap-2 rounded-[6px] border border-[#E3E0D8] bg-[#FAF9F6] px-3 py-2 text-[12.5px] text-[#5A6578]">
          <StatusTag label={alert.status} tone={mapStatusToTone(alert.status)} />
          <AppIcon name="arrowRight" size={14} className="text-[#828B9B]" />
          <StatusTag label={def.to} tone={mapStatusToTone(def.to)} />
          {action === 'transfer' ? <span className="ml-1">状态不变，责任人变更</span> : null}
          <span className="ml-auto"><RiskBadge level={alert.risk.level} adjusted={!!alert.risk.overrideReason} /></span>
        </div>
        <p className="text-[12.5px] leading-relaxed text-[#5A6578]">{def.description}</p>

        {def.allowRiskAdjust ? (
          <div className="space-y-3 rounded-[6px] border border-[#E3E0D8] p-3">
            <FormField label="风险等级" hint={`系统建议：${alert.risk.autoLevel}风险（规则 ${alert.risk.ruleVersion}，待运行部门确认）。人工调整将留痕。`}>
              <Select id="alert-act-risk" options={RISK_OPTIONS} value={riskLevel} onChange={(v) => setRiskLevel(v as RiskLevel)} />
            </FormField>
            {riskChanged ? (
              <FormField label="调整原因" required error={errors.riskReason} htmlFor="alert-act-riskReason">
                <TextInput
                  id="alert-act-riskReason"
                  value={riskReason}
                  maxLength={120}
                  aria-invalid={!!errors.riskReason}
                  onChange={(e) => setRiskReason(e.target.value)}
                  placeholder="例如：现场确认跑道正有航空器滑行，上调风险"
                  className={errors.riskReason ? '!border-[#C13A3A]' : ''}
                />
              </FormField>
            ) : null}
          </div>
        ) : null}

        {def.needsAssignee ? (
          <FormField
            label={action === 'transfer' ? '转交给' : '处置责任人'}
            required
            error={errors.assignee}
            hint={action === 'transfer' && currentAssignee ? `当前责任人：${currentAssignee.name}` : '仅列出「在岗」人员，可按姓名 / 工号 / 部门搜索'}
          >
            <Select
              id="alert-act-assignee"
              options={personOptions}
              value={assigneeId}
              onChange={setAssigneeId}
              searchable
              searchPlaceholder="搜索姓名、工号、部门…"
              placeholder="请选择责任人"
              invalid={!!errors.assignee}
              clearable
            />
          </FormField>
        ) : null}

        {def.needsDueAt ? (
          <FormField label="要求完成时间" hint="可选。处置时限属机场运行制度，系统不预设默认时限。" error={errors.dueAt} htmlFor="alert-act-dueAt">
            <input
              id="alert-act-dueAt"
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="h-[34px] w-full rounded-[5px] border border-[#D6D2C8] bg-white px-3 text-[13px] tabular-nums text-[#141F33] transition-all hover:border-[#B8B3A5] focus:border-[#2457B8] focus:outline-none focus:ring-2 focus:ring-[#2457B8]/12"
            />
          </FormField>
        ) : null}

        {def.needsMeasures ? (
          <FormField label="已采取的处置措施" required error={errors.measures} hint="选项来自该事件类型的措施清单（可配置）">
            <Select
              id="alert-act-measures"
              multiple
              options={measureOptions}
              value={measures}
              onChange={setMeasures}
              placeholder="请选择处置措施（可多选）"
              invalid={!!errors.measures}
              searchable={false}
            />
          </FormField>
        ) : null}

        <FormField label={def.noteLabel} required={def.noteRequired} error={errors.note} htmlFor="alert-act-note" hint={`${note.length}/500`}>
          <TextArea
            id="alert-act-note"
            rows={4}
            maxLength={500}
            value={note}
            aria-invalid={!!errors.note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={`请填写${def.noteLabel}`}
            className={errors.note ? '!border-[#C13A3A]' : ''}
          />
        </FormField>

        {def.allowAttachments ? (
          <FormField label="现场照片 / 附件">
            <FilePicker files={files} onChange={setFiles} onReject={(m) => notify({ title: m, variant: 'warning' })} />
          </FormField>
        ) : null}

        <div className="flex items-start gap-2 rounded-[6px] bg-[#EAF0FA]/70 px-3 py-2 text-[12px] leading-relaxed text-[#1B4698]">
          <AppIcon name="info" size={14} className="mt-0.5" />
          {def.confirmText}操作将写入不可改写的处理记录。
        </div>
      </form>
    </Modal>
  );
};
