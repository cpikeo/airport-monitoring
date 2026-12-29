import {
  emptyForm,
  entryChecks,
  exitChecks,
  transition,
  type Action,
  type Actor,
  type Catalog,
  type Form,
  type Job,
} from '@/domain/runway'

// Only the bundled local directory is eligible. Never substitute unrelated staff or vehicles.
const tasks = {
  field: {
    unit: '场务',
    reason: '例行检查',
    causes: ['巡视'],
    people: ['EMP-001', 'EMP-027'],
    vehicles: ['CAR-001'],
    note: '复核道面、标志线和排水设施。',
  },
  birds: {
    unit: '场务',
    reason: '航前检查',
    causes: ['巡视', '驱鸟'],
    people: ['EMP-001', 'EMP-056'],
    vehicles: ['CAR-001'],
    note: '巡视草地区域，记录鸟类种类及数量。',
  },
  light: {
    unit: '变电站',
    reason: '助航灯光巡检',
    people: ['EMP-036', 'EMP-001'],
    vehicles: ['CAR-012'],
    note: '核对灯具外观及维护台账。',
  },
  support: {
    unit: '场务',
    reason: '其他',
    otherReason: '道面清扫及复查',
    people: ['EMP-001', 'EMP-041'],
    vehicles: ['CAR-023'],
    note: '清扫道面并复查异物清理情况。',
  },
}
type Task = keyof typeof tasks
type Phase = 'pending' | 'rejected' | 'approved' | 'submitted' | 'handover' | 'completed'
type Plan = [task: Task, phase: Phase, startMinutes: number, duration: number]

// Start times relative to the first login. No active entry approvals, occupancy or live permits.
const plans: Plan[] = [
  ['field', 'submitted', 30, 45],
  ['light', 'approved', 105, 60],
  ['birds', 'approved', 210, 45],
  ['support', 'pending', 320, 60],
  ['field', 'pending', 480, 50],
  ['light', 'rejected', 490, 45],
  ['birds', 'rejected', 320, 50],
  ['field', 'handover', -55, 50],
  ['support', 'completed', -270, 60],
  ['birds', 'completed', -610, 45],
  ['light', 'completed', -1310, 55],
  ['field', 'completed', -1580, 45],
  ['birds', 'completed', -1940, 50],
  ['field', 'completed', -2770, 45],
  ['support', 'completed', -3060, 60],
  ['light', 'completed', -3530, 55],
  ['field', 'completed', -4230, 45],
  ['birds', 'completed', -4690, 50],
]

const shift = (now: string, minutes: number) =>
  new Date(Date.parse(now + 'Z') + minutes * 60000).toISOString().slice(0, 16)

export function initialRunwayJobs(owner: Actor, directory: Catalog, now: string): Job[] {
  const matches = Object.values(tasks).every(
    (task) =>
      task.people.every((id) => directory.people.some((p) => p.id === id)) &&
      task.vehicles.every((id) => directory.vehicles.some((v) => v.id === id))
  )
  if (!matches) return []

  // A historical duty desk for local fixtures only. No login, grants or extra roster entries.
  const desk: Actor = {
    id: 'tower-duty',
    person: 'tower-duty',
    name: '塔台值班员',
    account: 'tower-duty',
    admin: false,
    rights: ['all', 'pre', 'entry', 'exit'],
  }
  const catalog = {
    people: [...directory.people, { id: desk.person, name: desk.name, unit: '塔台' }],
    vehicles: directory.vehicles,
  }
  const jobs = plans.map(([task, phase, start, duration], i) => {
    const patrol = task === 'field' || task === 'birds'
    const at = (n: number) => shift(now, start + n)
    let job: Job
    function step(action: Action, time: string, patch: Partial<Form> = {}) {
      const cmd = {
        action,
        id: job?.id,
        version: job?.history.length,
        key: crypto.randomUUID(),
        form: { ...emptyForm(), ...patch },
      }
      job = transition(job ? [job] : [], action === 'review' ? desk : owner, catalog, cmd, time)
      return job
    }
    const filed = Math.min(-18 - i * 6, start - 52)
    if (patrol) {
      step('create', shift(now, filed - 7))
      step('prep', shift(now, filed - 3), { answers: ['是', '否', '是'], note: '已核对车辆和通信设备。' })
    }
    const pre = step('pre', shift(now, filed), { ...tasks[task], start: at(0), end: at(duration) })
    if (phase === 'pending') return pre
    const decision = step(
      'review',
      shift(now, filed + 5),
      phase === 'rejected'
        ? { result: '不同意', note: '申请时段与其他保障计划重叠，请调整时段后重新提交。' }
        : { result: '同意', note: '作业计划已核对。' }
    )
    if (phase === 'rejected' || phase === 'approved') return decision
    const linked = step('linked', shift(now, Math.min(-4, start - 16)), {
      time: at(1),
      note: '作业人员及车辆与预申请一致。',
    })
    if (phase === 'submitted') return linked
    step('review', at(-8), { result: '同意', items: entryChecks, people: [desk.person] })
    step('instruction', at(2), {
      time: at(2),
      ...(patrol ? { direction: i % 2 ? '01' : '19', position: i % 2 ? 'B' : 'A' } : {}),
    })
    if (patrol) {
      step('first', at(8), { result: '是' })
      step('second', at(14), { result: '是' })
      step('birds', at(25), {
        seen: task === 'birds' ? [{ name: i % 2 ? '麻雀' : '家燕', count: 2 + (i % 5), note: '草地短暂停留' }] : [],
        killed: [],
        result: '是',
        note: task === 'birds' ? '鸟群已离开。' : '未发现鸟类活动。',
      })
    }
    const end = duration - 12
    step('exit', at(end + 1), {
      items: ['道面正常、无异物', '助航灯光正常'], result: '是', code: '6/6/6',
      time: at(end),
      note: '本次作业人员及车辆均已退出。',
    })
    const released = step('review', at(end + 4), {
      result: '确认退出',
      items: exitChecks,
      people: [desk.person],
    })
    if (!patrol || phase === 'handover') return released
    return step('handover', at(end + 8), {
      time: at(end + 8),
      result: '移交',
      note: '地面保护区交接记录已核对。',
    })
  })
  const preparing = transition(
    [],
    owner,
    directory,
    {
      action: 'create',
      key: crypto.randomUUID(),
      form: emptyForm(),
    },
    shift(now, -8)
  )
  return [...jobs, preparing].sort((a, b) => a.updated.localeCompare(b.updated))
}
