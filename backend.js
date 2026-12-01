// 내 채팅 앱 (my_chat) - 백엔드
// 화면(frontend)의 요청을 받아 Lumiverse 데이터를 읽고, 메시지 전송과 응답 스트리밍을 중계합니다.
// 답장마다 사용 모델, 토큰 수, 추론 내용, 예상 금액을 기록합니다.

let lastUserId

// [수정] 운영자 범위로 설치된 경우 모든 데이터 호출에 사용자 ID를 함께 전달
const U = () => lastUserId
async function withUser(a, b) {
  try { return await a() } catch (e) {
    if (/userId|operator/i.test(String(e && e.message || e)) || !b) throw e
    return await b()
  }
}
const api = {
  charList: o => withUser(() => spindle.characters.list({ ...o, userId: U() }), () => spindle.characters.list(o)),
  charGet: id => withUser(() => spindle.characters.get(id, U()), () => spindle.characters.get(id)),
  chatList: o => withUser(() => spindle.chats.list({ ...o, userId: U() }, U()), () => spindle.chats.list(o)),
  chatGet: id => withUser(() => spindle.chats.get(id, U()), () => spindle.chats.get(id)),
  chatActive: () => withUser(() => spindle.chats.getActive(U()), () => spindle.chats.getActive()),
  chatUpdate: (id, i) => spindle.chats.update(id, i, U()),
  msgs: (id, o) => withUser(() => spindle.chat.getMessages(id, { ...(o || {}), userId: U() }, U()), () => (o ? spindle.chat.getMessages(id, o) : spindle.chat.getMessages(id))),
  append: (id, m, o) => spindle.chat.appendMessage(id, m, { ...(o || {}), userId: U() }, U()),
  update: (id, mid, patch) => spindle.chat.updateMessage(id, mid, patch, U()),
  del: (id, mid) => spindle.chat.deleteMessage(id, mid, U()),
  observe: id => spindle.generate.observe(id, U())
}
const observers = new Map() // chatId -> { ob, startedAt, model }

const DEFAULT_PRICES = [ // 미화 달러 / 100만 토큰 (2026-12 기준, 변동 가능)
  { match: 'flash', input: 0.75, output: 3.75 },
  { match: 'argon', input: 2, output: 10 }
]
const FALLBACK = { input: 4, output: 24 }

function send(payload) {
  try {
    lastUserId ? spindle.sendToFrontend(payload, lastUserId) : spindle.sendToFrontend(payload)
  } catch (e) {}
}

async function getSettings() {
  return await spindle.storage.getJson('settings.json', { fallback: {} }).catch(() => ({}))
}
function priceFor(model, settings) {
  const m = (model || '').toLowerCase()
  const list = Array.isArray(settings.prices) ? settings.prices : DEFAULT_PRICES
  for (const p of list) if (p.match && m.includes(String(p.match).toLowerCase())) return { ...p, known: true }
  return { ...(settings.fallback || FALLBACK), known: false }
}
function estTokens(text) {
  if (!text) return 0
  let a = 0, o = 0
  for (const ch of text) (ch.charCodeAt(0) < 128 ? a++ : o++)
  return Math.ceil(a / 4 + o)
}
const metaFile = chatId => 'meta_' + String(chatId).replace(/[^A-Za-z0-9_-]/g, '_') + '.json'
async function loadMeta(chatId) { return await spindle.storage.getJson(metaFile(chatId), { fallback: {} }).catch(() => ({})) }
async function saveMeta(chatId, meta) { await spindle.storage.setJson(metaFile(chatId), meta).catch(e => spindle.log.warn('기록 저장 실패: ' + e)) }

// 사용량 해석: 제공처마다 필드 이름이 달라 여러 형태를 확인
function readUsage(u) {
  if (!u) return null
  const num = v => (typeof v === 'number' ? v : null)
  const input = num(u.prompt_tokens) ?? num(u.input_tokens) ?? num(u.promptTokenCount)
  let reasoning = num(u.completion_tokens_details && u.completion_tokens_details.reasoning_tokens) ??
    num(u.output_tokens_details && u.output_tokens_details.reasoning_tokens) ?? num(u.thoughtsTokenCount) ?? num(u.reasoning_tokens)
  let output = null
  if (num(u.completion_tokens) != null) output = u.completion_tokens        // 추론 포함
  else if (num(u.output_tokens) != null) output = u.output_tokens          // 추론 포함
  else if (num(u.candidatesTokenCount) != null) output = u.candidatesTokenCount + (reasoning || 0)
  const cached = num(u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) ?? num(u.cachedContentTokenCount) ?? num(u.cache_read_input_tokens)
  if (input == null || output == null) return null
  return { input, output, reasoning: reasoning || 0, cached: cached || 0 }
}

// [추가] 입력 토큰 구성: Lumiverse 프롬프트 스냅샷의 블록별 토큰 수를 이름별로 합산
function readParts(b) {
  const list = Array.isArray(b.entries) ? b.entries : []
  const sum = new Map()
  for (const e of list) {
    const t = Number(e.tokens ?? e.tokenCount ?? e.token_count ?? e.tokens_count) || 0
    if (!t) continue
    const name = String(e.name || e.label || e.type || '기타').slice(0, 40)
    sum.set(name, (sum.get(name) || 0) + t)
  }
  if (typeof b.chatHistoryTokens === 'number' && b.chatHistoryTokens > 0 && ![...sum.keys()].some(k => /history|chat|대화/i.test(k))) sum.set('대화 기록', b.chatHistoryTokens)
  const arr = [...sum].map(([name, tokens]) => ({ name, tokens })).sort((a, b) => b.tokens - a.tokens)
  if (arr.length > 8) { const rest = arr.splice(7); arr.push({ name: '기타', tokens: rest.reduce((a, x) => a + x.tokens, 0) }) }
  return arr.length ? arr : null
}

// [추가] 월별 사용액
const monthKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') }
async function addMonthly(krw) {
  const u = await spindle.storage.getJson('usage.json', { fallback: {} }).catch(() => ({}))
  const k = monthKey()
  u[k] = Math.round(((u[k] || 0) + (krw || 0)) * 10) / 10
  await spindle.storage.setJson('usage.json', u).catch(() => {})
}

// [추가] 이야기 설정 (대화방별)
const DEFAULT_STORY = { style: 'novel', customStyle: '', initiative: 1, direction: 'normal', minLen: 0, maxLen: 0, reasoning: 'default', extras: false, extrasGuide: '' }
const storyFile = chatId => 'story_' + String(chatId).replace(/[^A-Za-z0-9_-]/g, '_') + '.json'
async function loadStory(chatId) {
  const st = await spindle.storage.getJson(storyFile(chatId), { fallback: null }).catch(() => null)
  return { ...DEFAULT_STORY, ...(st || {}) }
}
const STYLE_TEXT = {
  lightnovel: '짧은 문단으로 대사와 지문을 섞어 경쾌하게 서술한다.',
  novel: '묘사가 풍부한 소설체로 분위기와 장면을 섬세하게 서술한다.',
  classic: '격식 있고 무게감 있는 문어체로 서술한다. 시대극에 어울리는 어휘와 호흡을 쓴다.',
  webnovel: '직설적이고 속도감 있게, 짧은 문장 위주로 전개한다.'
}
const INITIATIVE_TEXT = [
  '사용자 캐릭터의 대사, 행동, 생각을 절대 대신 쓰지 않는다. 사용자가 쓴 내용에만 반응한다.',
  '사용자 캐릭터는 짧은 표정이나 반응까지만 묘사하고, 대사와 결정은 쓰지 않는다.',
  '사용자 캐릭터의 간단한 행동은 묘사할 수 있으나 대사는 쓰지 않는다.',
  '필요하면 사용자 캐릭터의 행동과 짧은 대사도 쓸 수 있다.',
  '사용자 캐릭터의 행동, 대사, 결정까지 적극적으로 써서 이야기를 이끈다. 사용자의 입력은 방향 참고로만 삼는다.'
]
const EXTRAS_DEFAULT = '장면을 풍부하게 하기 위해 상황상 필요할 때만 경비, 점원, 행인 같은 보조 인물을 잠시 등장시킬 수 있다. 보조 인물은 주요 인물보다 존재감을 크게 갖지 않으며, 장면이 지나면 자연스럽게 퇴장시킨다.'
function storyNote(st) {
  const lines = []
  const style = st.style === 'custom' ? (st.customStyle || '').trim() : STYLE_TEXT[st.style]
  if (style) lines.push('문체: ' + style)
  if (INITIATIVE_TEXT[st.initiative] != null) lines.push('주도권: ' + INITIATIVE_TEXT[st.initiative])
  if (st.direction === 'light') lines.push('전개: 가볍고 유쾌한 분위기로 전개한다.')
  if (st.direction === 'serious') lines.push('전개: 진지하고 긴장감 있는 분위기로 전개한다.')
  if (st.minLen > 0 && st.maxLen >= st.minLen) lines.push(`분량: 응답은 공백 포함 약 ${st.minLen}~${st.maxLen}자로 쓴다.`)
  lines.push(st.extras ? '보조 인물: ' + ((st.extrasGuide || '').trim() || EXTRAS_DEFAULT) : '보조 인물: 새로운 인물을 임의로 등장시키지 않는다.')
  return '[이야기 지침]\n' + lines.map(l => '- ' + l).join('\n')
}
// ================= 기억 =================
const DEFAULT_MEM = { cfg: { enabled: true, every: 2, keepRecent: 6, chars: 200, recall: 8, connectionId: null, modelName: '' },
  facts: { people: '', relations: '', now: '', ongoing: '' }, episodes: [], doneTurns: 0, lastId: null }
const memFile = chatId => 'memory_' + String(chatId).replace(/[^A-Za-z0-9_-]/g, '_') + '.json'
async function loadMem(chatId) {
  const m = await spindle.storage.getJson(memFile(chatId), { fallback: null }).catch(() => null)
  const d = JSON.parse(JSON.stringify(DEFAULT_MEM))
  if (!m) return d
  return { ...d, ...m, cfg: { ...d.cfg, ...(m.cfg || {}) }, facts: { ...d.facts, ...(m.facts || {}) }, episodes: Array.isArray(m.episodes) ? m.episodes : [] }
}
async function saveMem(chatId, m) { await spindle.storage.setJson(memFile(chatId), m) }
const pendingRecall = new Map()
const summarizing = new Set()
const plain = t => String(t || '').replace(/\s+/g, ' ').trim()

async function summarize(chatId, force) {
  if (summarizing.has(chatId)) return { skipped: '정리가 이미 진행 중입니다.' }
  summarizing.add(chatId)
  try {
    const mem = await loadMem(chatId)
    if (!mem.cfg.enabled && !force) return { skipped: '자동 기억이 꺼져 있습니다.' }
    const all = (await api.msgs(chatId)).filter(m => !m.hidden && m.role !== 'system')
    const userCount = all.filter(m => m.role === 'user').length
    let start = 0
    if (mem.lastId) { const i = all.findIndex(m => m.id === mem.lastId); start = i >= 0 ? i + 1 : 0 }
    const fresh = all.slice(start)
    if (!fresh.length) return { skipped: '새로 정리할 대화가 없습니다.' }
    if (!force && userCount - mem.doneTurns < mem.cfg.every) return { skipped: '정리 주기에 도달하지 않았습니다.' }
    const chat = await api.chatGet(chatId)
    const ch = chat && await api.charGet(chat.character_id).catch(() => null)
    const cname = (ch && ch.name) || '캐릭터'
    const log = fresh.map(m => (m.role === 'user' ? '[사용자] ' : '[' + cname + '] ') + plain(m.content).slice(0, 4000)).join('\n')
    const sys = '너는 롤플레이 대화의 기억을 정리하는 담당자다. 주어진 기존 기억과 새 대화를 읽고, 아래 JSON 하나만 출력한다. 설명이나 코드 블록 표시는 쓰지 않는다.\n' +
      '{"episode":"새 대화에서 일어난 일을 ' + mem.cfg.chars + '자 안팎으로 요약. 시간, 장소, 중요한 사건, 약속, 감정과 호칭 변화를 포함한다",' +
      '"people":"등장인물별 핵심 설정과 현재 상태(기존 내용 유지, 바뀐 점만 반영)","relations":"인물 사이의 관계와 호칭, 말투 변화","now":"지금 장면의 시간, 장소, 분위기, 상황","ongoing":"아직 해결되지 않은 사건, 약속, 떡밥"}'
    const usr = '[기존 기억]\n인물: ' + mem.facts.people + '\n관계: ' + mem.facts.relations + '\n지금: ' + mem.facts.now + '\n진행 중: ' + mem.facts.ongoing +
      '\n\n[새 대화]\n' + log
    const req = { messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }], parameters: { temperature: 0.3, max_tokens: 2000 } }
    if (mem.cfg.connectionId) req.connection_id = mem.cfg.connectionId
    const t0 = Date.now()
    const r = mem.cfg.connectionId ? await spindle.generate.raw(req) : await spindle.generate.quiet(req)
    const text = String((r && r.content) || '')
    const a = text.indexOf('{'), b = text.lastIndexOf('}')
    let out
    try { out = JSON.parse(text.slice(a, b + 1)) } catch (e) { throw new Error('정리 결과를 해석하지 못하였습니다.') }
    const cur = await loadMem(chatId) // 정리 중 사용자가 고친 내용 보존
    for (const k of ['people', 'relations', 'now', 'ongoing']) if (typeof out[k] === 'string' && out[k].trim()) cur.facts[k] = out[k].trim()
    if (typeof out.episode === 'string' && out.episode.trim()) {
      cur.episodes.push({ id: 'e' + Date.now(), from: cur.doneTurns + 1, to: userCount, text: out.episode.trim(), at: Date.now() })
    }
    cur.doneTurns = userCount
    cur.lastId = fresh[fresh.length - 1].id
    // 분기용 스냅샷: 정리 시점의 핵심 기억
    cur.history = (Array.isArray(cur.history) ? cur.history : []).concat([{ turn: userCount, lastId: cur.lastId, facts: { ...cur.facts } }]).slice(-40)
    await saveMem(chatId, cur)
    // 정리 비용 기록
    const settings = await getSettings()
    const u = readUsage(r && r.usage)
    const inTok = u ? u.input : estTokens(sys + usr), outTok = u ? u.output : estTokens(text)
    const price = priceFor(mem.cfg.modelName || 'flash', settings)
    const rate = Number(settings.rate) > 0 ? Number(settings.rate) : 1400
    const krw = Math.round(((inTok / 1e6) * price.input + (outTok / 1e6) * price.output) * rate * 10) / 10
    const meta = await loadMeta(chatId)
    meta['mem_' + Date.now()] = { kind: 'memory', krw, input: inTok, output: outTok, ms: Date.now() - t0 }
    await saveMeta(chatId, meta)
    await addMonthly(krw)
    await pushCharge({ id: 'm' + Date.now(), chatId, input: inTok, output: outTok, model: mem.cfg.modelName || '', exact: !!u, at: Date.now() })
    send({ type: 'memory_updated', chatId, krw })
    return { ok: true, krw }
  } finally { summarizing.delete(chatId) }
}

// [추가] 이용금액 확장(chat_budget)에 넘길 기억 정리 비용 목록
async function pushCharge(c) {
  const list = await spindle.storage.getJson('charges.json', { fallback: [] }).catch(() => [])
  list.push(c)
  await spindle.storage.setJson('charges.json', list.slice(-300)).catch(() => {})
}
try {
  if (spindle.rpcPool && spindle.rpcPool.handle) {
    spindle.rpcPool.handle('memory.charges', async () => await spindle.storage.getJson('charges.json', { fallback: [] }).catch(() => []), { requires: [] })
  }
} catch (e) { spindle.log.warn('비용 목록 공개 실패: ' + e) }

// 답장 생성 전: 기억 넣기 + 정리된 오래된 원문 덜어내기
async function applyMemory(chatId, messages) {
  const mem = await loadMem(chatId)
  if (!mem.cfg.enabled) return messages
  const f = mem.facts
  const hasFacts = [f.people, f.relations, f.now, f.ongoing].some(x => x && x.trim())
  if (!hasFacts && !mem.episodes.length) return messages
  // 떠올릴 기억 고르기: 최근 사용자 입력과 겹치는 단어 + 최신순 가산
  const lastUser = [...messages].reverse().find(m => m.role === 'user')
  const words = new Set((plain(lastUser && (typeof lastUser.content === 'string' ? lastUser.content : '')).match(/[가-힣A-Za-z0-9]{2,}/g) || []))
  const scored = mem.episodes.map((e, i) => {
    let hit = 0
    for (const w of words) if (e.text.includes(w)) hit++
    return { e, score: hit * 2 + (i + 1) / mem.episodes.length }
  }).sort((a, b) => b.score - a.score).slice(0, mem.cfg.recall).map(x => x.e).sort((a, b) => a.from - b.from)
  const lines = ['[기억] 지금까지의 이야기에서 기억해야 할 내용이다. 이와 어긋나지 않게 이어 쓴다.']
  if (f.people) lines.push('인물: ' + f.people)
  if (f.relations) lines.push('관계: ' + f.relations)
  if (f.now) lines.push('지금: ' + f.now)
  if (f.ongoing) lines.push('진행 중: ' + f.ongoing)
  if (scored.length) { lines.push('지난 이야기:'); for (const e of scored) lines.push(`- T${e.from}-${e.to}: ${e.text}`) }
  pendingRecall.set(chatId, scored.map(e => ({ id: e.id, from: e.from, to: e.to, text: e.text })))
  let out = messages.slice()
  // 오래된 원문 덜어내기: 정리가 끝난 메시지 중 최근 N턴 이전 것만
  try {
    if (mem.lastId) {
      const all = (await api.msgs(chatId)).filter(m => !m.hidden && m.role !== 'system')
      const li = all.findIndex(m => m.id === mem.lastId)
      let seen = 0, boundary = all.length
      for (let i = all.length - 1; i >= 0; i--) { if (all[i].role === 'user' && ++seen >= mem.cfg.keepRecent) { boundary = i; break } }
      if (seen < mem.cfg.keepRecent) boundary = 0
      const drop = new Map()
      for (let i = 0; i <= Math.min(li, boundary - 1); i++) { const k = plain(all[i].content); if (k) drop.set(k, (drop.get(k) || 0) + 1) }
      if (drop.size) out = out.filter(m => {
        if (m.role !== 'user' && m.role !== 'assistant') return true
        const k = plain(typeof m.content === 'string' ? m.content : '')
        if (drop.get(k)) { drop.set(k, drop.get(k) - 1); return false }
        return true
      })
    }
  } catch (e) { spindle.log.warn('원문 덜어내기 생략: ' + e) }
  const head = out.findIndex(m => m.role !== 'system')
  out.splice(head < 0 ? out.length : head, 0, { role: 'system', content: lines.join('\n') })
  return out
}

const hasPerm = n => { try { return !spindle.permissions || spindle.permissions.has(n) } catch (e) { return true } }
let interceptorOn = false
function registerInterceptor() {
  if (interceptorOn || !hasPerm('interceptor')) return
  interceptorOn = true
  spindle.registerInterceptor(async (messages, context) => {
    try {
      if (context && context.userId) lastUserId = context.userId
      const chatId = context && context.chatId
      if (!chatId || (context.generationType === 'quiet')) return messages
      const st = await loadStory(chatId)
      const note = { role: 'system', content: storyNote(st) }
      let out = messages.slice()
      try { out = await applyMemory(chatId, out) } catch (e) { spindle.log.warn('기억 적용 실패: ' + e) }
      out.splice(Math.max(0, out.length - 1), 0, note) // 마지막 메시지 바로 앞에 삽입
      if (st.reasoning !== 'default' && hasPerm('generation_parameters')) {
        return { messages: out, parameters: { reasoning_effort: st.reasoning === 'short' ? 'low' : 'high' } }
      }
      return out
    } catch (e) { spindle.log.warn('이야기 지침 적용 실패: ' + e); return messages }
  }, 900)
}
registerInterceptor()
spindle.on('PERMISSION_CHANGED', p => { if (p && p.granted && p.permission === 'interceptor') registerInterceptor() })

const handlers = {
  async characters() {
    const out = []
    for (let offset = 0; offset < 1000; offset += 200) {
      const r = await api.charList({ limit: 200, offset })
      const list = (r && r.data) || []
      for (const c of list) out.push({ id: c.id, name: c.name, avatar: c.avatar_url || null, desc: (c.description || '').slice(0, 80), updated: c.updated_at || 0 })
      if (list.length < 200) break
    }
    out.sort((a, b) => b.updated - a.updated)
    return out
  },

  async chats({ characterId }) {
    const opt = { limit: 100 }
    if (characterId) opt.characterId = characterId
    const r = await api.chatList(opt)
    const list = ((r && r.data) || []).map(c => ({ id: c.id, characterId: c.character_id, name: c.name, updated: c.updated_at || 0 }))
    list.sort((a, b) => b.updated - a.updated)
    return list
  },

  async chat({ chatId }) {
    const chat = await api.chatGet(chatId)
    if (!chat) throw new Error('해당 채팅을 찾을 수 없습니다.')
    const ch = await api.charGet(chat.character_id).catch(() => null)
    let msgs
    try { msgs = await api.msgs(chatId, { tail: 200, light: true, includeExtra: false }) }
    catch (e) { msgs = await api.msgs(chatId) } // 옵션 미지원 호스트
    if (msgs.length > 200) msgs = msgs.slice(-200)
    const meta = await loadMeta(chatId)
    const list = msgs.filter(m => !m.hidden && m.role !== 'system')
    return {
      chat: { id: chat.id, name: chat.name },
      character: ch ? { id: ch.id, name: ch.name, avatar: ch.avatar_url || null } : null,
      turns: list.filter(m => m.role === 'user').length,
      totalKrw: Object.values(meta).reduce((a, x) => a + ((x && x.krw) || 0), 0),
      messages: list.map(m => ({ id: m.id, role: m.role, content: m.content || '', info: meta[m.id] || null,
        swipes: Array.isArray(m.swipes) ? m.swipes.length : 1, swipeId: m.swipe_id || 0 }))
    }
  },

  async active() {
    const c = await api.chatActive()
    return c ? c.id : null
  },

  // [추가] connectionId를 주면 이번 턴만 해당 연결 프로필(모델)로 생성
  async send({ chatId, text, connectionId }) {
    watch(chatId)
    const opts = connectionId ? { triggerGeneration: true, generation: { connection_id: connectionId } } : { triggerGeneration: true }
    return await api.append(chatId, { role: 'user', content: text }, opts)
  },

  async editMessage({ chatId, messageId, content }) {
    await api.update(chatId, messageId, { content })
    return true
  },

  async deleteMessage({ chatId, messageId }) {
    await api.del(chatId, messageId)
    const meta = await loadMeta(chatId)
    if (meta[messageId]) { delete meta[messageId]; await saveMeta(chatId, meta) }
    return true
  },

  async home() {
    const u = await spindle.storage.getJson('usage.json', { fallback: {} }).catch(() => ({}))
    const r = await api.chatList({ limit: 1 })
    const c = r && r.data && r.data[0]
    let recent = null
    if (c) {
      let last = ''
      try { const t = await api.msgs(c.id, { tail: 1, light: true, includeExtra: false }); last = (t[0] && t[0].content) || '' } catch (e) {}
      const meta = await loadMeta(c.id)
      recent = { id: c.id, characterId: c.character_id, name: c.name, updated: c.updated_at || 0, last: last.replace(/\s+/g, ' ').slice(0, 120),
        krw: Object.values(meta).reduce((a, x) => a + ((x && x.krw) || 0), 0) }
    }
    return { month: u[monthKey()] || 0, monthLabel: (new Date().getMonth() + 1) + '월', recent }
  },
  async getMemory({ chatId }) { return await loadMem(chatId) },
  async setMemory({ chatId, cfg, facts }) {
    const m = await loadMem(chatId)
    if (cfg) m.cfg = { ...m.cfg, ...cfg }
    if (facts) m.facts = { ...m.facts, ...facts }
    await saveMem(chatId, m); return true
  },
  async saveEpisode({ chatId, id, text, from, to }) {
    const m = await loadMem(chatId)
    const e = m.episodes.find(x => x.id === id)
    if (e) e.text = text
    else m.episodes.push({ id: 'e' + Date.now(), from: from || m.doneTurns, to: to || m.doneTurns, text, at: Date.now(), manual: true })
    m.episodes.sort((a, b) => a.from - b.from)
    await saveMem(chatId, m); return true
  },
  async deleteEpisode({ chatId, id }) {
    const m = await loadMem(chatId)
    m.episodes = m.episodes.filter(x => x.id !== id)
    await saveMem(chatId, m); return true
  },
  async resetMemory({ chatId }) { await saveMem(chatId, JSON.parse(JSON.stringify({ ...DEFAULT_MEM, cfg: (await loadMem(chatId)).cfg }))); return true },
  async summarizeNow({ chatId }) { return await summarize(chatId, true) },
  async getStory({ chatId }) { return await loadStory(chatId) },
  async setStory({ chatId, story }) { await spindle.storage.setJson(storyFile(chatId), { ...DEFAULT_STORY, ...(story || {}) }); return true },
  async watch({ chatId }) { watch(chatId); return true },
  // [추가] 분기: 새로 만든 대화방을 비우고, 원래 대화의 지정 메시지까지 복사
  async branchFill({ newChatId, fromChatId, uptoMessageId }) {
    const src = await api.msgs(fromChatId)
    const idx = src.findIndex(m => m.id === uptoMessageId)
    if (idx < 0) throw new Error('분기 기준 메시지를 찾을 수 없습니다.')
    const cur = await api.msgs(newChatId)
    for (const m of cur) await api.del(newChatId, m.id)
    const idMap = {}
    for (const m of src.slice(0, idx + 1)) {
      if (m.hidden) continue
      const r = await api.append(newChatId, { role: m.role, content: m.content || '' })
      if (r && r.id) idMap[m.id] = r.id
    }
    // [추가] 기억 복사: 분기 시점까지의 기억만
    try {
      const mem = await loadMem(fromChatId)
      const vis = src.filter(m => !m.hidden && m.role !== 'system')
      const posOf = id => vis.findIndex(m => m.id === id)
      const cut = posOf(uptoMessageId)
      const turns = vis.slice(0, cut + 1).filter(m => m.role === 'user').length
      const snaps = (mem.history || []).filter(h => { const i = posOf(h.lastId); return i >= 0 && i <= cut })
      const snap = snaps[snaps.length - 1]
      const fullyBefore = mem.lastId && posOf(mem.lastId) >= 0 && posOf(mem.lastId) <= cut
      const next = JSON.parse(JSON.stringify(DEFAULT_MEM))
      next.cfg = { ...mem.cfg }
      next.facts = fullyBefore ? { ...mem.facts } : snap ? { ...snap.facts } : next.facts
      next.episodes = mem.episodes.filter(e => e.to <= turns)
      next.doneTurns = fullyBefore ? mem.doneTurns : snap ? snap.turn : 0
      const lastSrc = fullyBefore ? mem.lastId : snap ? snap.lastId : null
      next.lastId = lastSrc ? (idMap[lastSrc] || null) : null
      next.history = (mem.history || []).filter(h => h.turn <= next.doneTurns).map(h => ({ ...h, lastId: idMap[h.lastId] || null }))
      await saveMem(newChatId, next)
      const st = await loadStory(fromChatId)
      await spindle.storage.setJson(storyFile(newChatId), st)
    } catch (e) { spindle.log.warn('기억 복사 실패: ' + e) }
    const from = await api.chatGet(fromChatId)
    await api.chatUpdate(newChatId, { name: ((from && from.name) || '대화') + ' (분기)' }).catch(() => {})
    return true
  },
  async getSettings() { return await getSettings() },
  async setSettings({ settings }) {
    await spindle.storage.setJson('settings.json', settings || {})
    return true
  },
  async defaultPrices() { return { prices: DEFAULT_PRICES, fallback: FALLBACK } }
}

// 답장 정보 기록
async function record(chatId, w, p) {
  const settings = await getSettings()
  let model = w.model || null, provider = null, usage = null, parts = null
  if (p.messageId && spindle.generate && spindle.generate.getBreakdown) {
    try {
      const b = await spindle.generate.getBreakdown(p.messageId, lastUserId)
      if (b) { model = b.model || model; provider = b.provider || null; usage = readUsage(b.usage); parts = readParts(b) }
      if (!usage && b && typeof b.totalTokens === 'number') usage = { input: b.totalTokens, output: null, reasoning: 0, cached: 0, partial: true }
    } catch (e) { spindle.log.warn('사용량 조회 실패: ' + e) }
  }
  const content = p.content || ''
  const reasoningText = w.ob.reasoning || ''
  const exact = !!(usage && !usage.partial)
  const input = usage ? usage.input : 0
  const output = exact ? usage.output : estTokens(content) + estTokens(reasoningText)
  const reasoning = exact ? usage.reasoning : estTokens(reasoningText)
  const price = priceFor(model, settings)
  const usd = (input / 1e6) * price.input + (output / 1e6) * price.output
  const rate = Number(settings.rate) > 0 ? Number(settings.rate) : 1400
  const info = {
    model, provider,
    chars: content.length, charsNoSpace: content.replace(/\s/g, '').length,
    input, output, reasoning, cached: usage ? usage.cached : 0,
    exact, priceKnown: price.known,
    krw: Math.round(usd * rate * 10) / 10,
    ms: Date.now() - w.startedAt,
    recalled: pendingRecall.get(chatId) || [],
    parts, promptTotal: parts ? parts.reduce((a, x) => a + x.tokens, 0) : null,
    reasoningText: reasoningText.slice(0, 20000),
    at: Date.now()
  }
  if (p.messageId) {
    const meta = await loadMeta(chatId)
    meta[p.messageId] = info
    await saveMeta(chatId, meta)
  }
  await addMonthly(info.krw)
  pendingRecall.delete(chatId)
  setTimeout(() => summarize(chatId, false).catch(e => spindle.log.warn('자동 정리 실패: ' + e)), 300)
  return info
}

// 응답 스트리밍: 0.1초 간격으로 화면에 전달
function watch(chatId) {
  if (observers.has(chatId)) return
  const ob = api.observe(chatId)
  const w = { ob, startedAt: Date.now(), model: null }
  observers.set(chatId, w)
  let timer = null
  const flush = () => { timer = null; send({ type: 'stream', chatId, content: ob.content, reasoning: ob.reasoning ? ob.reasoning.length : 0 }) }
  const done = async (kind, p) => {
    if (timer) { clearTimeout(timer); timer = null }
    observers.delete(chatId)
    let info = null
    if (kind === 'end' && p && !p.error) { try { info = await record(chatId, w, p) } catch (e) { spindle.log.warn('기록 실패: ' + e) } }
    send({ type: 'stream_end', chatId, kind, error: (p && p.error) || null, messageId: p && p.messageId, info })
    try { ob.dispose() } catch (e) {}
  }
  ob.onStart(p => { w.startedAt = Date.now(); w.model = (p && p.model) || null; send({ type: 'stream_start', chatId, model: w.model }) })
  ob.onToken(() => { if (!timer) timer = setTimeout(flush, 100) })
  ob.onEnd(p => done('end', p))
  ob.onStop(p => done('stop', p))
}

spindle.onFrontendMessage(async (msg, userId) => {
  if (userId) lastUserId = userId
  if (!msg || msg.type !== 'req') return
  const fn = handlers[msg.op]
  try {
    if (!fn) throw new Error('처리할 수 없는 요청입니다: ' + msg.op)
    const data = await fn(msg.args || {})
    send({ type: 'res', reqId: msg.reqId, ok: true, data })
  } catch (e) {
    spindle.log.warn(msg.op + ' 실패: ' + e)
    send({ type: 'res', reqId: msg.reqId, ok: false, error: String((e && e.message) || e) })
  }
})

spindle.on('CHAT_SWITCHED', p => { if (p && p.userId) lastUserId = p.userId })
spindle.on('CHAT_SWITCHED', p => send({ type: 'chat_switched', chatId: (p && p.chatId) || null }))
