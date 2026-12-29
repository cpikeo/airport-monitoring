export const permissions = {
  apply: '跑道进出办理',
  direct: '直接申请',
  patrol: '场务巡检办理',
  view: '跑道进出查询',
  inspections: '巡检查询',
  all: '跨人员查询',
  pre: '预申请审批',
  entry: '进入跑道申请确认',
  exit: '退出确认',
  track: '查看定位轨迹',
  status: '跑道状态查看',
} as const
export type Right = keyof typeof permissions
export const reviews = { pre: '预申请审批', entry: '进入跑道申请确认', exit: '退出确认' }
export type Review = keyof typeof reviews
export const units = ['场务', '变电站', '车队', '其他']
export const reasons = ['例行检查', '助航灯光巡检', '航前检查', '其他']
export const patrolReasons = ['巡视', '驱鸟', '应急检查']
export const positions = ['A', 'B', 'C', 'D']
export const species = ['麻雀', '家燕', '白鹭', '鸽子', '喜鹊', '乌鸦', '其他']
export const checks = ['道面正常、无异物', '助航灯光正常', '其他']
export const codes = ['6/6/6', '5/5/5', '2/2/2']
export const entryChecks = ['航空器动态', '明确占用跑道时间', '明确进跑道路线', '打开跑道占用标识灯']
export const exitChecks = ['关闭跑道占用标识灯']
// Reserved for an external indicator adapter. Only manual confirmations are recorded.
export interface RunwayIndicatorPort {
  recordConfirmation(event: {
    occupied: boolean
    at: string
    operator: string
    operationId: string
  }): Promise<void>
}
export const questions = ['航班间隙时间是否大于30分钟', '跑道是否有航空器活动', '场务车辆、通信及应急设备是否正常']
export const guidance =
  '人工核对航班间隙与航空器活动。车辆检查包括冷却液、机油、动能储量、螺丝线位、胎压、胎面清洁与 FOD、警示灯、刹车、转向、雨刮、卫生及证件。检查灭火器、应急救援方格网图、巡视路线图、车载与手持对讲机、应急手机及 VHF 收音机。'
export const steps = ['准备流程', '检查流程', '退出流程', '地面保护区移交']
export const states = [
  '准备中',
  '待预申请审批',
  '预申请不同意',
  '待进入申请',
  '待进入审批',
  '进入申请不同意',
  '待进入',
  '占用中',
  '待退出确认',
  '退出申请不同意',
  '预申请已撤回', '进入申请已撤回', '退出申请已撤回',
  '未进入已结束', '预申请已结束', '进入申请已结束', '退出申请已结束', '已重提',
  '待保护区移交',
  '已完成',
  '已失效',
]
export const actions = {
  create: '新建巡检',
  prep: '巡检准备',
  pre: '跑道预申请',
  linked: '进入跑道申请',
  direct: '直接申请',
  review: '审批',
  withdraw: '撤回申请',
  acknowledge: '确认结束',
  terminate: '未进入终止',
  supersede: '修改重提',
  direction: '申请进入跑道跑道运行方向',
  instruction: '进入跑道',
  actual: '进入跑道',
  first: '首次通过中心圆报告',
  second: '二次通过中心圆报告',
  birds: '驱鸟检查',
  drive: '驱鸟检查',
  exit: '退出适航报告',
  handover: '地面保护区移交',
}
export type Action = keyof typeof actions
export interface Member {
  id: string
  name: string
  unit?: string
  device?: string
}
export interface Actor extends Member {
  rights: Right[]
  admin: boolean
  person: string
  account: string
  logs?: boolean
}
export interface Bird {
  name: string
  count: number | string
  note: string
}
export interface Form {
  unit: string
  otherUnit: string
  reason: string
  otherReason: string
  causes: string[]
  start: string
  end: string
  people: string[]
  vehicles: string[]
  time: string
  note: string
  result: string
  items: string[]
  detail: string
  code: string
  unsafe: string
  direction: string
  position: string
  answers: string[]
  seen: Bird[]
  killed: Bird[]
}
export const emptyForm = (): Form => ({
  unit: '',
  otherUnit: '',
  reason: '',
  otherReason: '',
  causes: [],
  start: '',
  end: '',
  people: [],
  vehicles: [],
  time: '',
  note: '',
  result: '',
  items: [],
  detail: '',
  code: '',
  unsafe: '',
  direction: '',
  position: '',
  answers: ['', '', ''],
  seen: [],
  killed: [],
})
export interface Step {
  action: Action
  label: string
  at: string
  by: string
  account: string
  from: string
  to: string
  data: Partial<Form>
  names?: string
  vehicles?: string
}
export interface Job {
  id: string
  retryOf?: string
  replacedBy?: string
  owner: string
  applicant: string
  patrol: boolean
  state: string
  way: string
  unit: string
  reason: string
  start: string
  end: string
  people: Member[]
  vehicles: Member[]
  history: Step[]
  created: string
  updated: string
  entered?: string
  left?: string
  released?: string
  approved?: string
  authorized?: string
}
export interface Catalog {
  people: Member[]
  vehicles: Member[]
}
export interface Board extends Catalog {
  actor: Actor
  jobs: Job[]
  lock?: Job
  busy: string
  now: string
  grants: Right[]
  permit?: RunwayPermit
  boundDevices?: string[]
  runwayReport?: { code: string; at: string }
}
// 仅采纳仍在等待确认或已经确认退出的巡检报告，撤回、驳回及被重提的原件均不适用。
export function latestRunwayReport(jobs: readonly Job[]) {
  let report: Board['runwayReport']
  for (const job of jobs) {
    if (!job.patrol || !job.left || job.replacedBy || (!job.released && job.state !== '待退出确认')) continue
    const exit = last(job, 'exit')
    const code = exit?.data.code
    if (exit && code && codes.includes(code) && (!report || exit.at > report.at)) report = { code, at: exit.at }
  }
  return report
}
export interface RunwayPermit {
  start: string
  end: string
  bindings: string[]
}
export function boundDevices(job: Job, dir: Catalog) {
  const bindings: string[] = []
  for (const key of ['people', 'vehicles'] as const)
    for (const m of job[key]) {
      const device = dir[key].find((x) => x.id === m.id)?.device
      if (device && device === m.device) bindings.push((key === 'people' ? '人员' : '车辆') + ':' + device)
    }
  return bindings
}
export function permitSnapshot(job: Job | undefined, dir: Catalog, now: string): RunwayPermit | undefined {
  if (!job?.authorized || !validPermit(job, now)) return
  return {
    start: job.authorized > job.start ? job.authorized : job.start,
    end: job.end,
    bindings: boundDevices(job, dir),
  }
}
export function matchesPermit(
  permit: RunwayPermit | undefined,
  device: string,
  zone: string | undefined,
  at: string
) {
  return (
    !!permit && zone === '跑道禁区' && at >= permit.start && at < permit.end && permit.bindings.includes(device)
  )
}
export const minute = (time = Date.now()) => new Date(time + 28800000).toISOString().slice(0, 16)
export const display = (s?: string) => s?.replace('T', ' ') || '—'
export const names = (ms: Member[]) => ms.map((m) => m.name).join('、') || '—'
export const last = (j: Job, a: Action) => [...j.history].reverse().find((e) => e.action === a)
export function entryConfirmation(job: Job) {
  const event = last(job, 'review')
  return event?.from === '待进入审批' ? event : undefined
}
// 合并登记的实际进入不能早于本次确认、运行方向登记或最近的塔台指令。
export function earliestEntry(job: Job) {
  return [job.start, job.approved, job.authorized, last(job, 'direction')?.at, last(job, 'instruction')?.at]
    .reduce<string>((latest, time) => time && time > latest ? time : latest, job.start)
}
export const review = (j: Job): Review | undefined =>
  j.state === '待预申请审批'
    ? 'pre'
    : j.state === '待进入审批'
      ? 'entry'
      : j.state === '待退出确认'
        ? 'exit'
        : undefined
export const screenReviews = { pre: '预申请进入跑道审批', entry: reviews.entry, exit: '退出跑道确认' }
// 状态码仍用于存量记录、流程判断和查询，界面统一使用办理节点名称。
export function stateLabel(state: string) {
  if (state === '待进入审批') return '待进入跑道申请确认'
  if (state === '待退出确认') return '待退出跑道确认'
  if (state === '待进入') return '待进入跑道'
  return state.replace('进入申请', '进入跑道申请').replace('退出申请', '退出跑道申请')
}
export function screenState(state: string) {
  return ({ '待预申请审批': screenReviews.pre, '待进入审批': screenReviews.entry,
    '待退出确认': screenReviews.exit } as Record<string, string>)[state] ?? stateLabel(state)
}
export const refused = (j: Job) => j.state.endsWith('不同意')
export const withdrawn = (j: Job) => j.state.endsWith('已撤回')
export const retryable = (j: Job) => refused(j) || withdrawn(j)
// 结束退出申请不能解除实际占用。新申请接续占用后，旧记录不再持有锁。
export const locked = (j: Job) => !j.replacedBy && !j.released &&
  (j.state === '待进入' || !!j.entered)
export const canTerminate = (j: Job, now: string) =>
  j.state === '待进入' && !!j.approved && !j.entered && !last(j, 'actual') && locked(j) && !!j.end && now >= j.end
export const done = (j: Job) => ['已完成', '已失效', '已重提'].includes(j.state) || withdrawn(j) || j.state.endsWith('已结束')
export function busyState(job: Job | undefined, now: string) {
  if (!job) return '空闲'
  if (overdue(job, now)) return '占用超时'
  return job.entered && !review(job) ? '占用中' : job.state
}
export const duration = (a?: string, b?: string) =>
  a && b ? Math.max(0, Math.round((Date.parse(b + 'Z') - Date.parse(a + 'Z')) / 60000)) : 0
export const overdue = (j: Job, now: string) => (j.approved && !j.replacedBy ? duration(j.end, j.released || now) : 0)
export const validPermit = (j: Job, now: string) => !!(locked(j) && j.authorized && now >= j.start && now < j.end)
export const usage = (j: Job) =>
  j.way !== '预申请'
    ? '不适用'
    : j.released
      ? (j.entered ? '已使用' : '已终止')
      : j.approved
        ? '使用中'
        : j.state === '已失效'
          ? '已失效'
          : '未使用'
// 旧版单独保存的观察明细没有 result 字段。新版允许明确留空，仍算已完成检查。
const birdCheckDone = (j: Job) => !!last(j, 'drive') || last(j, 'birds')?.data.result !== undefined
export const stage = (j: Job) => (j.released && j.entered ? 3 : birdCheckDone(j) ? 2 : j.approved ? 1 : 0)
export const total = (rows?: Bird[]) => rows?.reduce((n, b) => n + Number(b.count), 0)
export function next(j: Job): Action | undefined {
  switch (j.state) {
    case '准备中':
      return last(j, 'prep') ? 'pre' : 'prep'
    case '预申请已撤回':
    case '预申请不同意':
      return 'pre'
    case '退出申请不同意':
    case '退出申请已撤回':
    case '退出申请已结束':
      return 'exit'
    case '待进入申请':
    case '进入申请已撤回':
    case '进入申请不同意':
      return j.way === '直接申请' ? 'direct' : 'linked'
    case '待进入':
      return j.authorized ? 'actual' : 'instruction'
    case '占用中':
      if (j.patrol && !birdCheckDone(j)) {
        for (const a of ['first', 'second', 'birds'] as const) if (!last(j, a)) return a
        return 'drive' // 旧版已单独保存鸟类明细
      }
      return 'exit'
    case '待保护区移交':
      return 'handover'
  }
}
export function expire(j: Job, now: string) {
  if (j.way === '预申请' && ['待进入申请', '待进入审批'].includes(j.state) && j.end <= now) {
    j.history.push({
      action: 'linked',
      label: '预申请失效',
      by: '系统',
      account: '',
      from: j.state,
      to: '已失效',
      data: {},
      at: j.end,
    })
    j.updated = j.end
    j.state = '已失效'
  }
}
export function canRead(j: Job, u: Actor) {
  const has = (r: Right) => u.rights.includes(r)
  return (
    (j.owner === u.id || has('all')) &&
    ((has('view') && !!j.way) ||
      (has('inspections') && j.patrol) ||
      (j.owner === u.id && has(j.patrol ? 'patrol' : 'apply')) ||
      !!(review(j) && has(review(j)!)))
  )
}
export function requireThat(value: unknown, message: string): asserts value {
  if (!value) throw Error(message)
}
function pick(list: Member[], ids: string[], required = true) {
  requireThat(
    Array.isArray(ids) && (!required || ids.length) && new Set(ids).size === ids.length,
    '请选择有效人员或车辆'
  )
  return ids.map((id) => {
    const m = list.find((item) => item.id === id)
    requireThat(m, '人员或车辆已不可用，请重新选择')
    return { ...m }
  })
}
function choice(v: string, list: string[], label: string) {
  requireThat(list.includes(v), '请选择' + label)
  return v
}
function multi(values: string[], list: string[], label: string) {
  requireThat(
    Array.isArray(values) &&
      values.length &&
      values.every((v) => list.includes(v)) &&
      new Set(values).size === values.length,
    '请选择' + label
  )
  return values
}
function txt(v: string, required = false) {
  requireThat(typeof v === 'string' && v.length <= 200 && (!required || v.trim()), '请填写必要的说明，限 200 字')
  return v.trim()
}
function date(s: string) {
  requireThat(
    typeof s === 'string' &&
      /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s) &&
      Number.isFinite(Date.parse(s + 'Z')) &&
      new Date(s + 'Z').toISOString().slice(0, 16) === s,
    '请选择有效日期和时间'
  )
  return s
}
function birds(rows: Bird[]) {
  requireThat(Array.isArray(rows), '鸟类明细格式不正确')
  return rows.map(({ name, count, note }) => {
    choice(name, species, '鸟类')
    requireThat(
      typeof count === 'number' &&
        Number.isSafeInteger(count) &&
        count >= 0 &&
        (count > 0 || (name === '其他' && rows.length === 1)),
      '请填写有效的鸟类数量'
    )
    return { name, count, note: txt(note, name === '其他' && count > 0) }
  })
}
export interface Command {
  id?: string
  version?: number
  action: Action
  form: Form
  key: string
}
export function transition(
  jobs: Job[],
  u: Actor,
  catalog: Catalog,
  cmd: Command,
  now: string
): Job {
  const { action: a, form: f } = cmd
  const has = (r: Right) => u.rights.includes(r)
  const current = jobs.find((x) => x.id === cmd.id)
  if (cmd.id)
    requireThat(
      current && canRead(current, u) && current.history.length === cmd.version,
      '记录已更新或无权访问，请刷新'
    )
  else requireThat(['pre', 'direct', 'create'].includes(a), '请选择业务')
  const j: Job = current
    ? structuredClone(current)
    : {
        id: crypto.randomUUID(),
        owner: u.id,
        applicant: u.name,
        patrol: a === 'create',
        state: '',
        way: '',
        unit: '',
        reason: '',
        start: '',
        end: '',
        people: [],
        vehicles: [],
        created: now,
        updated: now,
        history: [],
      }
  const from = j.state,
    lock = jobs.find(locked)
  const d: Partial<Form> = { note: txt(f.note) }
  let recordedAction = a
  let label: string = actions[a],
    people = '',
    vehicles = ''
  if (a !== 'review' && a !== 'terminate') {
    requireThat(u.id === j.owner && has(j.patrol ? 'patrol' : 'apply'), '无办理权限')
    if (current)
      requireThat(
        (a === 'withdraw' && !!review(j)) || (a === 'acknowledge' && refused(j)) ||
        next(j) === a || (a === 'direct' && j.state === '准备中' && next(j) === 'pre'),
        '当前状态不可办理该操作'
      )
  }
  if (['pre', 'linked', 'direct'].includes(a)) requireThat(!lock, '跑道已锁定，暂不能提交新申请')
  const reapply = current && (retryable(current) || current.state === '退出申请已结束') && next(current) === a
  if (reapply) {
    // 仅复制本次申请之前的流程，旧的申请表和审批意见留在原业务。
    const index = j.history.findIndex(event => event.action === a)
    requireThat(index >= 0, '缺少原申请，无法重提')
    j.history = j.history.slice(0, index)
    j.id = crypto.randomUUID()
    j.retryOf = current.id
    j.created = now
    j.applicant = u.name
    label = actions[a] + '（重新申请）'
  }
  switch (a) {
    case 'terminate':
      requireThat(has('entry') && lock?.id === j.id && canTerminate(j, now), '仅进入确认人员可终止逾期未进入作业')
      requireThat(f.result === '已核实未进入', '请核实所有人员和车辆均未进入跑道')
      d.result = f.result
      d.note = txt(f.note, true)
      j.state = '未进入已结束'
      j.released = now
      break
    case 'withdraw':
    case 'acknowledge': {
      const prefix = review(j) === 'pre' || j.state === '预申请不同意' ? '预申请'
        : review(j) === 'entry' || j.state === '进入申请不同意' ? '进入申请' : '退出申请'
      j.state = prefix + (a === 'withdraw' ? '已撤回' : '已结束')
      if (prefix === '退出申请') delete j.left
      break
    }
    case 'create':
      j.state = '准备中'
      break
    case 'prep':
      requireThat(
        Array.isArray(f.answers) && f.answers.length === 3 && f.answers.every((x) => ['是', '否'].includes(x)),
        '请完成全部三项检查'
      )
      d.answers = f.answers
      break
    case 'pre':
    case 'direct':
      if (a === 'direct') requireThat(has('direct') && has('apply'), '未授予直接申请权限')
      d.unit = choice(f.unit, units, '申请单位')
      j.unit = d.unit === '其他' ? (d.otherUnit = txt(f.otherUnit, true)) : d.unit
      if (j.patrol) j.reason = (d.causes = multi(f.causes, patrolReasons, '巡检原因')).join('、')
      else {
        d.reason = choice(f.reason, reasons, '申请原因')
        j.reason = d.reason === '其他' ? (d.otherReason = txt(f.otherReason, true)) : d.reason
      }
      j.start = d.start = date(f.start)
      j.end = d.end = date(f.end)
      requireThat(j.start >= now, '开始时间不能早于当前时间')
      requireThat(j.end > j.start, '结束时间须晚于开始时间')
      j.people = pick(catalog.people, f.people)
      j.vehicles = pick(catalog.vehicles, f.vehicles, false)
      d.people = f.people
      d.vehicles = f.vehicles
      people = names(j.people)
      vehicles = names(j.vehicles)
      j.way = a === 'pre' ? '预申请' : '直接申请'
      j.state = a === 'pre' ? '待预申请审批' : '待进入审批'
      break
    case 'linked':
      d.time = date(f.time)
      requireThat(d.time >= now && d.time >= j.start && d.time < j.end, '申请进入时间不能早于当前时间，且须在批准时段内')
      j.state = '待进入审批'
      break
    case 'review': {
      const r = review(j)
      requireThat(r && has(r), '没有对应审批权限或已办理')
      label = reviews[r]
      d.result = choice(f.result, r === 'exit' ? ['确认退出', '不同意'] : ['同意', '不同意'], '审批结果')
      if (d.result === '不同意') {
        txt(f.note, true)
        j.state = r === 'pre' ? '预申请不同意' : r === 'entry' ? '进入申请不同意' : '退出申请不同意'
        if (r === 'exit') delete j.left
        break
      }
      if (r !== 'exit') requireThat(j.end > now, '申请时段已结束，请退回修改')
      if (r === 'pre') {
        j.state = '待进入申请'
        break
      }
      const required = r === 'entry' ? entryChecks : exitChecks
      requireThat(
        required.every((v) => f.items.includes(v)),
        '请逐项完成人工确认'
      )
      d.items = multi(f.items, required, '确认事项')
      people = names(pick(catalog.people, f.people))
      d.people = f.people
      if (r === 'entry') {
        requireThat(!lock, '已有作业锁定跑道，不能并行批准')
        j.approved = now
        j.state = '待进入'
      } else {
        requireThat(lock?.id === j.id, '当前占用业务已更新')
        j.released = now
        j.state = j.patrol ? '待保护区移交' : '已完成'
      }
      break
    }
    case 'instruction':
    case 'actual': {
      const result = entryConfirmation(j)?.data.result
      requireThat(j.approved && result === '同意', '未取得进入跑道申请确认')
      requireThat(!f.result || f.result === result, '塔台进入指令须与审批确认结果一致')
      d.time = date(f.time)
      requireThat(d.time >= earliestEntry(j) && d.time <= now && d.time < j.end,
        '实际进入时间应在批准时段内，不早于确认、已有方向登记和塔台指令，且不晚于当前时间')
      // 同一笔进入登记保留分项历史，旧版已登记的方向与指令不重复写入。
      if (j.patrol && !last(j, 'direction')) {
        const direction = choice(f.direction, ['19', '01'], '运行方向')
        const position = choice(f.position, positions, '等待位置')
        j.history.push({ action: 'direction', label: actions.direction, at: now, by: u.name,
          account: u.account, from, to: from, data: { direction, position } })
      }
      if (a === 'instruction') {
        j.authorized = d.time
        j.history.push({ action: 'instruction', label: '塔台进入指令', at: now, by: u.name,
          account: u.account, from, to: from, data: { result } })
        recordedAction = 'actual'
        label = actions.actual
      }
      j.entered = d.time
      j.state = '占用中'
      break
    }
    case 'first':
    case 'second':
      d.result = choice(f.result, ['是', '否'], '记录结果')
      break
    case 'drive':
    case 'birds':
      d.result = f.result == null || f.result === '' ? '' : choice(f.result, ['是', '否'], '是否将鸟类驱赶出飞行区')
      d.seen = birds(f.seen ?? [])
      d.killed = birds(f.killed ?? [])
      break
    case 'exit':
      requireThat(lock?.id === current?.id, '当前占用业务已更新')
      // 功能清单 2.5：普通作业与巡检退出均须填写检查结果、适航与跑道状况代码
      d.items = multi(f.items, checks, '检查结果')
      if (d.items.includes('其他')) d.detail = txt(f.detail, true)
      d.result = choice(f.result, ['是', '否'], '适航情况')
      if (d.result === '否') d.unsafe = txt(f.unsafe, true)
      d.code = choice(f.code, codes, '跑道状况代码')
      d.time = date(f.time)
      requireThat(j.entered && d.time >= j.entered && d.time <= now, '退出时间不得早于进入或晚于当前时间')
      j.left = d.time
      j.state = '待退出确认'
      break
    case 'handover':
      d.result = choice(f.result, ['移交', '接收'], '移交或接收')
      d.time = date(f.time)
      requireThat(j.released && d.time >= j.released && d.time <= now, '移交时间不得早于退出确认或晚于当前时间')
      j.state = '已完成'
      break
    default:
      throw Error('无效操作')
  }
  j.history.push({
    action: recordedAction,
    label,
    at: now,
    by: u.name,
    account: u.account,
    from: reapply ? (j.history[j.history.length - 1]?.to ?? '') : from,
    to: j.state,
    data: d,
    names: people,
    vehicles,
  })
  j.updated = now
  return j
}

// 与新申请在同一个数据库事务中保存，防止重复重提。
export function supersede(original: Job, replacement: Job, actor: Actor, now: string): Job {
  requireThat(replacement.retryOf === original.id && !original.replacedBy, '原申请已更新')
  const state = '已重提'
  return { ...original, state, updated: now, replacedBy: replacement.id,
    history: [...original.history, { action: 'supersede', label: actions.supersede,
      at: now, by: actor.name, account: actor.account, from: original.state, to: state, data: {} }] }
}
