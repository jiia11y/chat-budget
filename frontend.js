// 내 채팅 앱 (my_chat) - 화면
// Lumiverse 화면 전체를 덮는 레이어에 홈/채팅/캐릭터/대화/이야기 설정/설정 화면을 그립니다.
// 테마: 다크(보라 포인트), 라이트(파랑 포인트), 위장(메신저형)

export function setup(ctx) {
  const cleanups = []

  // ---------- 백엔드 요청 ----------
  let seq = 0
  const waiting = new Map()
  const listeners = new Set()
  cleanups.push(ctx.onBackendMessage(p => {
    if (!p) return
    if (p.type === 'res' && waiting.has(p.reqId)) {
      const w = waiting.get(p.reqId); waiting.delete(p.reqId); clearTimeout(w.t)
      p.ok ? w.resolve(p.data) : w.reject(new Error(p.error))
      return
    }
    for (const fn of listeners) fn(p)
  }))
  function rpc(op, args, timeout = 30000) {
    return new Promise((resolve, reject) => {
      const reqId = ++seq
      const t = setTimeout(() => { waiting.delete(reqId); reject(new Error('응답 시간이 초과되었습니다. 잠시 후 다시 시도하시기 바랍니다.')) }, timeout)
      waiting.set(reqId, { resolve, reject, t })
      ctx.sendToBackend({ type: 'req', reqId, op, args })
    })
  }

  // ---------- 스타일 ----------
  cleanups.push(ctx.dom.addStyle(`
    .mc{--bg:#111214;--card:#1a1b1f;--chip:#26272c;--line:#2a2b31;--ink:#ececee;--sub:#a4a6ad;--muted:#7e8088;
      --on:#1a1214;--nav:rgba(26,27,31,.94);--bubble:#cddcb0;--edge:#4a473d;
      position:fixed;inset:0;z-index:2147483000;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;
      font-family:"IBM Plex Sans KR",Pretendard,-apple-system,"Noto Sans KR",sans-serif;font-size:15px;-webkit-tap-highlight-color:transparent}
    .mc[data-theme=light]{--bg:#f6f6f4;--card:#fff;--chip:#ecece9;--line:#e4e4e0;--ink:#18181b;--sub:#55575e;--muted:#6e7077;--on:#fff;--nav:rgba(255,255,255,.94)}
    .mc[data-theme=messenger]{--bg:#fbf5ea;--card:#fff;--chip:#efe7d6;--line:#e3d9c4;--ink:#2b2a24;--sub:#5c574b;--muted:#7d776a;--on:#fff;--nav:#fbf5ea;
      --accent:#4a5a3a;font-family:"Noto Sans KR",-apple-system,sans-serif}
    .mc *{box-sizing:border-box}
    .mc button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
    .mc input,.mc textarea{font:inherit;color:var(--ink)}
    .mc-hidden{display:none!important}
    .mc .ib{width:40px;height:40px;border-radius:20px;background:var(--card);display:grid;place-items:center;flex:none;color:var(--ink)}
    .mc .ib svg,.mc .ab svg{width:19px;height:19px}
    .mc-top{display:flex;align-items:center;gap:10px;padding:16px 16px 10px;min-height:64px}
    .mc-top h1{font-size:24px;font-weight:700;margin:0;flex:1;letter-spacing:-.4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mc-body{flex:1;overflow-y:auto;padding:0 18px 110px}
    .mc-label{font-size:13px;color:var(--muted);margin:18px 0 10px;display:flex;justify-content:space-between;align-items:baseline}
    .mc-month{margin-top:2px;padding:12px 16px;border-radius:16px;border:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px}
    .mc-month b{font-size:20px}
    .mc-bar{height:4px;border-radius:2px;background:var(--chip);margin-top:4px;width:110px;overflow:hidden}
    .mc-bar i{display:block;height:100%;background:var(--accent)}
    .mc .mc-cont{display:flex;gap:14px;padding:14px;border-radius:20px;background:var(--card);width:100%;text-align:left}
    .mc-cover{border-radius:16px;background:var(--line);display:grid;place-items:center;font-weight:700;color:var(--accent);overflow:hidden;flex:none}
    .mc-cover img{width:100%;height:100%;object-fit:cover}
    .mc-clamp{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .mc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:12px}
    .mc-card{display:flex;flex-direction:column;gap:6px;text-align:left;min-width:0}
    .mc-card .mc-cover{width:100%;aspect-ratio:1;font-size:32px}
    .mc-card b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mc-card span{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mc .mc-row{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--line);width:100%;text-align:left}
    .mc-row>div{flex:1;min-width:0}
    .mc-row b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mc-row small{color:var(--muted)}
    .mc-empty{color:var(--muted);text-align:center;padding:50px 0;line-height:1.7;white-space:pre-line}
    .mc-nav{position:absolute;left:14px;right:14px;bottom:16px;height:70px;border-radius:35px;background:var(--nav);border:1px solid var(--line);display:flex;padding:6px;backdrop-filter:blur(12px)}
    .mc .mc-nav button{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:11px;color:var(--muted);border-radius:29px}
    .mc .mc-nav button svg{width:22px;height:22px}
    .mc .mc-nav button.on{color:var(--accent);background:var(--chip);font-weight:700}
    .mc[data-theme=messenger] .mc-nav{left:0;right:0;bottom:0;border-radius:0;border-width:1px 0 0;height:64px}
    .mc[data-theme=messenger] .mc .mc-nav button.on,.mc[data-theme=messenger] .mc-nav button.on{background:none;color:var(--ink)}
    .mc-hero{display:flex;flex-direction:column;align-items:center;gap:10px;padding:6px 0 18px;text-align:center}
    .mc-hero .mc-cover{width:150px;height:150px;border-radius:28px;font-size:56px}
    .mc-hero h2{margin:4px 0 0;font-size:22px}
    .mc-hero p{margin:0;color:var(--muted);font-size:13px;line-height:1.6}
    .mc .mc-cta{width:100%;padding:15px;border-radius:28px;background:var(--accent);color:var(--on);font-weight:700;font-size:16px}
    .mc .mc-chipbtn{flex:none;white-space:nowrap;display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:16px;background:var(--card);font-size:13px;color:var(--sub);max-width:60%}
    .mc .mc-chipbtn b{color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mc .mc-chipbtn svg{width:15px;height:15px;flex:none;color:var(--muted)}
    .mc .mc-pill{padding:6px 12px;border-radius:14px;background:var(--card);font-size:12px;color:var(--sub)}
    .mc .mc-pill.on{background:var(--accent);color:var(--on);font-weight:700}
    /* 대화 */
    .mc-head{display:flex;align-items:center;gap:10px;padding:14px 16px 10px;border-bottom:1px solid var(--line)}
    .mc-head .mc-cover{width:36px;height:36px;border-radius:12px;font-size:15px}
    .mc-head>div:nth-child(3){flex:1;min-width:0}
    .mc-head b{font-size:16px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mc-head small{font-size:11px;color:var(--muted)}
    .mc-msgs{flex:1;overflow-y:auto;padding:16px 18px 12px;display:flex;flex-direction:column;gap:10px}
    .mc-text{font-size:var(--fs,15.5px);line-height:var(--lh,1.85);word-break:keep-all;overflow-wrap:anywhere}
    .mc-text p{margin:0 0 8px}
    .mc-msg.assistant .mc-text{color:var(--ink)}
    .mc-msg.assistant .mc-text q{quotes:none;color:var(--accent)}
    .mc-msg.user .mc-text{color:var(--muted)}
    .mc-msg.user .mc-text q{quotes:none;color:inherit}
    .mc-name{font-size:12px;color:var(--sub);font-weight:700;margin-bottom:4px}
    .mc-acts{display:flex;align-items:center;color:var(--muted)}
    .mc-msg.user .mc-acts{justify-content:flex-end}
    .mc .ab{width:36px;height:36px;border-radius:18px;display:grid;place-items:center;color:var(--muted)}
    .mc .ab.on{background:var(--card);color:var(--accent)}
    .mc-acts .sp{flex:1}
    .mc-swipe{font-size:12px;color:var(--muted);min-width:34px;text-align:center}
    .mc-receipt{background:var(--card);border-radius:18px;padding:14px 16px;display:flex;flex-direction:column;gap:10px;font-size:13px;margin-top:4px}
    .mc-receipt .top{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
    .mc-receipt .top b{font-size:22px}
    .mc-stack{display:flex;height:6px;border-radius:3px;overflow:hidden;gap:2px}
    .mc-legend{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 14px;color:var(--sub);font-size:12px}
    .mc-legend span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mc-three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;border-top:1px solid var(--line);padding-top:10px}
    .mc-three small{display:block;color:var(--muted);font-size:11px}
    .mc-receipt .foot{color:var(--muted);font-size:12px}
    .mc-receipt pre{white-space:pre-wrap;font:inherit;color:var(--sub);max-height:280px;overflow:auto;margin:0}
    .mc-receipt .link{color:var(--accent);padding:0}
    .mc-edit{width:100%;min-height:150px;padding:10px;border-radius:12px;border:1px solid var(--line);background:var(--card);font-size:var(--fs,15.5px);line-height:1.7}
    .mc-editbar{display:flex;gap:8px;justify-content:flex-end;margin-top:6px}
    .mc .mc-editbar button{padding:8px 14px;border-radius:16px;background:var(--chip)}
    .mc .mc-editbar button.pri{background:var(--accent);color:var(--on)}
    .mc-composer{padding:10px 12px 14px;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:8px;background:var(--bg)}
    .mc-chips{display:flex;gap:8px;align-items:center;overflow-x:auto}
    .mc-inrow{display:flex;gap:8px;align-items:flex-end}
    .mc-inrow textarea{flex:1;resize:none;max-height:140px;min-height:46px;padding:12px 16px;border-radius:23px;border:0;background:var(--card);font-size:16px;outline:none}
    .mc .mc-send{width:46px;height:46px;border-radius:23px;background:var(--accent);color:var(--on);display:grid;place-items:center;flex:none}
    .mc .mc-send svg{width:20px;height:20px}
    .mc .mc-send:disabled{opacity:.4}
    .mc-live{font-size:12px;color:var(--muted);white-space:nowrap}
    .mc-err{background:#3a1d22;color:#ffb3bf;padding:10px 14px;border-radius:12px;font-size:13px;margin:8px 16px}
    /* 위장(메신저형) */
    .mc[data-theme=messenger] .mc-msgs{gap:8px;padding:10px 14px}
    .mc-mgroup{display:flex;gap:8px;align-items:flex-start}
    .mc-mgroup .mc-cover{width:40px;height:40px;border-radius:15px;border:2px solid var(--edge);background:#e6dcc8;color:var(--edge);font-size:15px}
    .mc-bubbles{display:flex;flex-direction:column;gap:5px;max-width:76%}
    .mc-bub{background:#fff;border:2px solid var(--edge);padding:8px 12px;border-radius:16px;font-size:var(--fs,15px);line-height:1.6;word-break:keep-all;overflow-wrap:anywhere}
    .mc-bub.first{border-radius:4px 16px 16px 16px}
    .mc-bub.mine{background:var(--bubble);border-radius:16px 4px 16px 16px;align-self:flex-end;max-width:80%}
    .mc[data-theme=messenger] .mc-inrow{background:color-mix(in srgb,var(--bubble) 70%,#fff);border-radius:30px;padding:6px}
    .mc[data-theme=messenger] .mc-inrow textarea{background:none;padding:11px 8px}
    .mc[data-theme=messenger] .mc-send{background:rgba(255,255,255,.5);color:#4a5a3a}
    /* 설정 */
    .mc-sec{background:var(--card);border-radius:18px;padding:12px 16px;margin-bottom:12px}
    .mc-sec h3{margin:2px 0 8px;font-size:15px}
    .mc-sec p.note{margin:6px 0 0;font-size:12px;color:var(--muted);line-height:1.5}
    .mc .mc-radio{display:flex;align-items:center;gap:12px;padding:9px 0;border-top:1px solid var(--chip);width:100%;text-align:left}
    .mc-radio>div{flex:1;min-width:0}
    .mc-radio small{display:block;font-size:12px;color:var(--muted)}
    .mc-radio i{width:20px;height:20px;border-radius:10px;border:2px solid var(--line);display:grid;place-items:center;flex:none}
    .mc-radio.on i{border-color:var(--accent)}
    .mc-radio.on i::after{content:"";width:10px;height:10px;border-radius:5px;background:var(--accent)}
    .mc-seg{display:grid;gap:4px;background:var(--chip);border-radius:14px;padding:4px}
    .mc .mc-seg button{padding:8px 0;font-size:12px;border-radius:10px;color:var(--sub)}
    .mc .mc-seg button.on{background:var(--accent);color:var(--on);font-weight:700}
    .mc-line{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:48px;border-top:1px solid var(--chip)}
    .mc-line:first-of-type{border-top:0}
    .mc-line small{display:block;font-size:12px;color:var(--muted)}
    .mc-line input[type=number]{width:84px;padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--bg);text-align:right;font-size:15px}
    .mc-sec textarea{width:100%;min-height:90px;padding:10px;border-radius:12px;border:1px solid var(--line);background:var(--bg);font-size:14px;line-height:1.6;margin:6px 0 4px}
    .mc .mc-toggle{width:46px;height:28px;border-radius:14px;background:var(--chip);position:relative;flex:none}
    .mc .mc-toggle::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:11px;background:#fff;transition:left .2s;box-shadow:0 1px 3px rgba(0,0,0,.3)}
    .mc .mc-toggle.on{background:var(--accent)}
    .mc .mc-toggle.on::after{left:21px}
    .mc-swatches{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:4px 0}
    .mc .mc-sw{width:34px;height:34px;border-radius:17px;box-shadow:0 0 0 1px var(--line)}
    .mc .mc-sw.on{box-shadow:0 0 0 2px var(--bg),0 0 0 4px var(--ink)}
    .mc-custom{position:relative;width:34px;height:34px;border-radius:17px;overflow:hidden;background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red)}
    .mc-custom input{position:absolute;inset:-8px;width:50px;height:50px;opacity:0}
    .mc-step{display:flex;align-items:center;gap:6px}
    .mc .mc-step button{width:34px;height:34px;border-radius:17px;background:var(--chip);font-size:18px}
    .mc-step span{min-width:52px;text-align:center}
    .mc .mc-recall{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:16px;border:1px solid var(--line);font-size:12px;color:var(--sub);margin-top:4px}
    .mc .mc-recall svg{width:15px;height:15px}
    .mc-recalls{background:var(--card);border-radius:16px;padding:10px 14px;margin-top:6px;font-size:13px;line-height:1.65;color:var(--sub)}
    .mc-recalls div{padding:6px 0;border-top:1px solid var(--chip)}
    .mc-recalls div:first-child{border-top:0}
    .mc-recalls b{color:var(--ink);margin-right:6px}
    .mc-ep{padding:10px 0;border-top:1px solid var(--chip);font-size:14px;line-height:1.7}
    .mc-ep b{font-size:13px;margin-right:6px}
    .mc-ep small{display:block;color:var(--muted);font-size:11px;margin-top:2px}
    .mc-ep .row{display:flex;justify-content:flex-end;gap:2px}
    .mc .mc-btn{padding:10px 14px;border-radius:14px;background:var(--chip);font-size:14px}
    .mc .mc-btn.pri{background:var(--accent);color:var(--on);font-weight:700}
    .mc-sheet{position:absolute;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;z-index:5}
    .mc-sheet>div{width:100%;max-height:75%;overflow:auto;background:var(--bg);border-radius:20px 20px 0 0;padding:18px 16px 24px}
    .mc-sheet h3{margin:0 0 4px;font-size:17px}
    .mc .mc-opt{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:12px;border-radius:14px;margin-top:6px;background:var(--card);border:2px solid transparent}
    .mc .mc-opt.on{border-color:var(--accent)}
    .mc-opt>div{flex:1;min-width:0}
    .mc-opt b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .mc-opt small{color:var(--muted)}
    .mc-opt span{font-size:12px;color:var(--muted);white-space:nowrap}
  `))

  // Lucide 아이콘(ISC 라이선스) 모양을 따른 선 아이콘
  const I = (d, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
  const ICON = {
    home: I('<path d="M4 10.5 12 4l8 6.5V20H4z"/>'),
    chat: I('<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z"/>'),
    plus: I('<path d="M12 5v14M5 12h14"/>'),
    user: I('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
    users: I('<circle cx="9" cy="8" r="3.5"/><path d="M3 20c1-3.5 3.5-5 6-5s5 1.5 6 5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 15c1.6.6 2.6 2.2 3 5"/>'),
    gear: I('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'),
    back: I('<path d="M15 5l-7 7 7 7"/>', 2),
    send: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 20.5 21 12 3 3.5 3 10l12 2-12 2z"/></svg>',
    exit: I('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 4v16"/>'),
    sliders: I('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
    regen: I('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
    edit: I('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
    copy: I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5H5v11h3"/>'),
    branch: I('<circle cx="6" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="12" cy="18" r="2"/><path d="M6 8v2a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8M12 12v4"/>'),
    info: I('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
    trash: I('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
    left: I('<path d="M15 6l-6 6 6 6"/>'),
    right: I('<path d="M9 6l6 6-6 6"/>'),
    play: I('<path d="M7 5l12 7-12 7z"/>'),
    book: I('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 7h6"/>'),
    swap: I('<path d="M4 8h14l-3-3M20 16H6l3 3"/>')
  }

  // ---------- 설정 ----------
  const DEFAULTS = { theme: 'dark', accentDark: '#9d8cff', accentLight: '#2f6fb5', bubble: '#cddcb0', fontSize: 15.5, lineHeight: 1.85,
    hideCovers: false, monthLimit: 0, connectionId: null }
  const SW = { dark: ['#9d8cff', '#6fc1b4', '#7aa2ff', '#e0b46a'], light: ['#2f6fb5', '#1f7a6b', '#7a55c7', '#b5651d'], messenger: ['#cddcb0', '#f4d9a8', '#d8d3ee', '#c9e0e6'] }
  let S = { ...DEFAULTS }
  const MSG = () => S.theme === 'messenger'
  const T = () => MSG()
    ? { home: '친구', chats: '채팅', settings: '더보기', newChat: '새 대화', cont: '대화 목록', placeholder: '메시지 입력', start: '대화를 시작하시기 바랍니다.' }
    : { home: '홈', chats: '채팅', settings: '설정', newChat: '새 대화 시작', cont: '이어서 하기', placeholder: '메시지 입력', start: '메시지를 입력하여 대화를 시작하시기 바랍니다.' }
  function applyTheme() {
    app.dataset.theme = S.theme
    const acc = S.theme === 'light' ? S.accentLight : S.theme === 'dark' ? S.accentDark : null
    if (acc) app.style.setProperty('--accent', acc); else app.style.removeProperty('--accent')
    app.style.setProperty('--bubble', S.bubble)
    app.style.setProperty('--fs', S.fontSize + 'px')
    app.style.setProperty('--lh', String(S.lineHeight))
  }
  let saveTimer = null
  function setS(patch) {
    Object.assign(S, patch); applyTheme()
    clearTimeout(saveTimer); saveTimer = setTimeout(() => rpc('setSettings', { settings: S }).catch(() => {}), 400)
  }

  // ---------- 도우미 ----------
  function h(tag, props, ...kids) {
    const e = document.createElement(tag)
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue
      if (k === 'class') e.className = v
      else if (k === 'html') e.innerHTML = v
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
      else e.setAttribute(k, v)
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k instanceof Node ? k : String(k))
    return e
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const won = n => (n == null ? '-' : n < 10 ? (Math.round(n * 10) / 10).toString() : Math.round(n).toLocaleString('ko-KR'))
  const num = n => (n == null ? '-' : Number(n).toLocaleString('ko-KR'))
  function cover(name, url, extra) {
    const box = h('div', { class: 'mc-cover' + (extra ? ' ' + extra : '') }, (name || '?').slice(0, 1))
    if (url && !S.hideCovers && !MSG()) { const img = h('img', { src: url, alt: '', loading: 'lazy' }); img.onload = () => box.replaceChildren(img) }
    return box
  }
  // 나레이션은 본문색, "대사"는 포인트 색
  function format(text) {
    return esc(text).split(/\n+/).filter(s => s.trim()).map(line =>
      '<p>' + line.replace(/\*([^*]+)\*/g, '$1').replace(/(&quot;|“)([^"“”]*?)(&quot;|”)/g, '<q>“$2”</q>') + '</p>').join('')
  }
  // 위장 모드: 문단을 말풍선으로, *지문*은 (괄호)로
  function bubbles(text) {
    return String(text).split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => s.replace(/^\*([^*]+)\*$/, '($1)').replace(/\*([^*]+)\*/g, '($1)'))
  }
  function ago(sec) {
    if (!sec) return ''
    const d = Date.now() / 1000 - sec
    if (d < 3600) return Math.max(1, Math.floor(d / 60)) + '분 전'
    if (d < 86400) return Math.floor(d / 3600) + '시간 전'
    return Math.floor(d / 86400) + '일 전'
  }

  // ---------- 레이어 ----------
  if (!ctx.ui.mountApp) {
    const tab = ctx.ui.registerDrawerTab({ id: 'mc', title: '내 채팅 앱' })
    tab.root.textContent = '현재 Lumiverse 버전에서는 전체 화면 기능(mountApp)을 지원하지 않습니다.'
    return () => tab.destroy()
  }
  const layer = ctx.ui.mountApp({ className: 'mc-layer', position: 'end' })
  const app = h('div', { class: 'mc' })
  layer.root.appendChild(app)
  applyTheme()
  function show(v) { app.classList.toggle('mc-hidden', !v); layer.setVisible(v) }
  const tab = ctx.ui.registerDrawerTab({ id: 'mc', title: '내 채팅 앱', shortName: '내 앱', iconSvg: ICON.home })
  tab.root.append(h('div', { style: 'padding:16px' },
    h('button', { style: 'border:0;border-radius:24px;padding:14px;width:100%;background:#9d8cff;color:#1a1214;font-weight:700;font-size:16px', onclick: () => show(true) }, '내 앱 열기')))

  // ---------- Lumiverse 명령 ----------
  const surfaces = () => ctx.host && ctx.host.surfaces
  function waitSwitch(chatId, ms = 8000) {
    return new Promise(res => {
      const fn = p => { if (p.type === 'chat_switched' && p.chatId === chatId) { listeners.delete(fn); res(true) } }
      listeners.add(fn); setTimeout(() => { listeners.delete(fn); res(false) }, ms)
    })
  }
  // Lumiverse의 현재 채팅방을 이 대화로 맞춘 뒤 명령 실행 (다시 생성, 이어서, 스와이프)
  async function runCommand(chatId, id) {
    const sf = surfaces()
    if (!sf) throw new Error('현재 Lumiverse 버전에서는 지원하지 않는 기능입니다.')
    const active = await rpc('active').catch(() => null)
    if (active !== chatId) {
      const routes = await Promise.resolve(sf.list(['route'])).catch(() => [])
      const r = (routes || []).find(x => /chat/i.test(String(x.id)) && !/character/i.test(String(x.id)))
      if (!r) throw new Error('대화방으로 이동할 수 없습니다.')
      const wait = waitSwitch(chatId)
      await sf.invoke({ kind: 'route', id: r.id }, { chatId })
      await wait
    }
    await rpc('watch', { chatId })
    await sf.invoke({ kind: 'command', id })
  }

  // ---------- 화면 상태 ----------
  const state = { tab: 'home', chars: null }
  let streamHandler = null
  let rerender = () => go(state.tab)
  function nav() {
    const t = T()
    const item = (id, label, icon) => h('button', { class: state.tab === id ? 'on' : '', html: ICON[icon] + `<span>${label}</span>`, onclick: () => go(id) })
    return MSG()
      ? h('nav', { class: 'mc-nav' }, item('home', t.home, 'users'), item('chats', t.chats, 'chat'), item('profile', t.settings, 'gear'))
      : h('nav', { class: 'mc-nav' }, item('home', t.home, 'home'), item('chats', t.chats, 'chat'), item('studio', '작업실', 'plus'), item('profile', t.settings, 'user'))
  }
  function top(title, { back, right } = {}) {
    return h('div', { class: 'mc-top' },
      back ? h('button', { class: 'ib', html: ICON.back, 'aria-label': '뒤로', onclick: back }) : null,
      h('h1', {}, title), right || null,
      h('button', { class: 'ib', html: ICON.exit, 'aria-label': 'Lumiverse 화면으로', onclick: () => show(false) }))
  }
  function screen(...kids) { streamHandler = null; app.replaceChildren(...kids) }
  function errBox(e) { return h('div', { class: 'mc-err', onclick: ev => ev.currentTarget.remove() }, '오류: ' + (e && e.message || e)) }
  function alertBox(msg) { app.prepend(errBox(msg)) }
  async function loadChars(force) { if (!state.chars || force) state.chars = await rpc('characters'); return state.chars }
  function go(tabId) {
    state.tab = tabId; rerender = () => go(tabId)
    ;({ home, chats: chatsTab, studio, profile: settings }[tabId] || home)()
  }

  // 홈
  async function home() {
    const body = h('div', { class: 'mc-body' }, h('div', { class: 'mc-empty' }, '조회 중입니다.'))
    screen(top(T().home), body, nav())
    try {
      const [chars, hm] = await Promise.all([loadChars(true), MSG() ? null : rpc('home')])
      const grid = chars.length
        ? h('div', { class: 'mc-grid' }, chars.map(c => h('button', { class: 'mc-card', onclick: () => character(c.id) },
            cover(c.name, c.avatar), h('b', {}, c.name), c.desc ? h('span', {}, c.desc) : null)))
        : h('div', { class: 'mc-empty' }, '등록된 캐릭터가 없습니다.\nLumiverse에서 캐릭터를 생성하거나 가져오시기 바랍니다.')
      if (MSG()) { body.replaceChildren(h('div', {}, chars.map(c => h('button', { class: 'mc-row', onclick: () => character(c.id) },
        cover(c.name, null, ''), h('div', {}, h('b', {}, c.name), h('small', {}, c.desc || '')))))); return }
      const kids = []
      const lim = Number(S.monthLimit) || 0
      kids.push(h('div', { class: 'mc-month' },
        h('div', {}, h('div', { style: 'font-size:12px;color:var(--muted)' }, hm.monthLabel + ' 사용 금액'), h('b', {}, '약 ' + won(hm.month) + '원')),
        lim > 0 ? h('div', { style: 'text-align:right;font-size:12px;color:var(--muted);line-height:1.6' },
          `한도 ${won(lim)}원 중 ${Math.round(hm.month / lim * 100)}%`, h('div', { class: 'mc-bar' }, h('i', { style: `width:${Math.min(100, hm.month / lim * 100)}%` }))) : null))
      if (hm.recent) {
        const r = hm.recent, ch = chars.find(x => x.id === r.characterId) || { name: '?' }
        const cv = cover(ch.name, ch.avatar); cv.style.cssText = 'width:64px;height:84px;font-size:26px;border-radius:14px'
        kids.push(h('div', { class: 'mc-label' }, '이어서 진행하기'),
          h('button', { class: 'mc-cont', onclick: () => openChat(r.id) }, cv,
            h('div', { style: 'display:flex;flex-direction:column;gap:6px;min-width:0' },
              h('b', { style: 'font-size:16px' }, ch.name),
              h('div', { class: 'mc-clamp', style: 'font-size:13px;line-height:1.5;color:var(--sub)' }, r.last.replace(/\*/g, '')),
              h('div', { style: 'font-size:12px;color:var(--muted)' }, `${ago(r.updated)} · 누적 약 ${won(r.krw)}원`))))
      }
      kids.push(h('div', { class: 'mc-label' }, `내 캐릭터 ${chars.length}`), grid)
      body.replaceChildren(...kids)
    } catch (e) { body.replaceChildren(errBox(e)) }
  }

  async function chatsTab() {
    const body = h('div', { class: 'mc-body' }, h('div', { class: 'mc-empty' }, '조회 중입니다.'))
    screen(top(T().chats), body, nav())
    try {
      const [list, chars] = await Promise.all([rpc('chats', {}), loadChars()])
      const byId = Object.fromEntries(chars.map(c => [c.id, c]))
      body.replaceChildren(list.length
        ? h('div', {}, list.map(c => { const ch = byId[c.characterId] || { name: '?' }
            return h('button', { class: 'mc-row', onclick: () => openChat(c.id) }, cover(ch.name, ch.avatar),
              h('div', {}, h('b', {}, ch.name), h('small', {}, (c.name || '') + ' · ' + ago(c.updated)))) }))
        : h('div', { class: 'mc-empty' }, '진행 중인 대화가 없습니다.'))
    } catch (e) { body.replaceChildren(errBox(e)) }
  }

  function studio() {
    screen(top('작업실'), h('div', { class: 'mc-body' }, h('div', { class: 'mc-empty' }, '캐릭터 및 세계관 편집 기능은 준비 중입니다.')), nav())
  }

  // 앱 설정
  function settings() {
    const seg = (opts, cur, onPick) => h('div', { class: 'mc-seg', style: `grid-template-columns:repeat(${opts.length},minmax(0,1fr))` },
      opts.map(([v, l]) => h('button', { class: cur === v ? 'on' : '', onclick: () => onPick(v) }, l)))
    const key = S.theme === 'light' ? 'accentLight' : S.theme === 'dark' ? 'accentDark' : 'bubble'
    const stepper = (label, k, step, min, max, fmt) => h('div', { class: 'mc-line' }, h('span', {}, label), h('div', { class: 'mc-step' },
      h('button', { onclick: () => { setS({ [k]: Math.max(min, +(S[k] - step).toFixed(2)) }); rerender() } }, '−'), h('span', {}, fmt(S[k])),
      h('button', { onclick: () => { setS({ [k]: Math.min(max, +(S[k] + step).toFixed(2)) }); rerender() } }, '+')))
    const limit = h('input', { type: 'number', inputmode: 'numeric', min: '0', step: '1000', value: String(S.monthLimit || 0), onchange: e => setS({ monthLimit: Math.max(0, Number(e.target.value) || 0) }) })
    screen(top(T().settings), h('div', { class: 'mc-body' },
      h('div', { class: 'mc-sec' }, h('h3', {}, '화면 모드'),
        seg([['dark', '다크'], ['light', '라이트'], ['messenger', '위장']], S.theme, v => { setS({ theme: v }); rerender() }),
        h('p', { class: 'note' }, '위장 모드에서는 화면이 일반 메신저 형태로 표시되며, 답장은 문단별 말풍선으로 나뉩니다.')),
      h('div', { class: 'mc-sec' }, h('h3', {}, S.theme === 'messenger' ? '내 말풍선 색' : '포인트 색'),
        h('div', { class: 'mc-swatches' },
          SW[S.theme].map(c => h('button', { class: 'mc-sw' + (String(S[key]).toLowerCase() === c ? ' on' : ''), style: `background:${c}`, 'aria-label': c, onclick: () => { setS({ [key]: c }); rerender() } })),
          h('label', { class: 'mc-custom', title: '직접 지정' }, h('input', { type: 'color', value: S[key], onchange: e => { setS({ [key]: e.target.value }); rerender() } }))),
        h('p', { class: 'note' }, S.theme === 'messenger' ? '내가 보낸 말풍선과 입력창에 적용됩니다.' : '대사, 버튼, 선택된 메뉴에 적용됩니다. 다크와 라이트는 각각 따로 저장됩니다.')),
      h('div', { class: 'mc-sec' }, h('h3', {}, '읽기'),
        stepper('글자 크기', 'fontSize', 0.5, 13, 22, v => v + 'px'),
        stepper('줄 간격', 'lineHeight', 0.05, 1.3, 2.4, v => v.toFixed(2))),
      h('div', { class: 'mc-sec' }, h('h3', {}, '이용 금액'),
        h('div', { class: 'mc-line' }, h('div', {}, '월 한도', h('small', {}, '홈 화면에 사용 비율이 표시됩니다. 0 입력 시 표시하지 않습니다.')), limit)),
      h('div', { class: 'mc-sec' },
        h('div', { class: 'mc-line' }, h('div', {}, '캐릭터 그림 숨기기', h('small', {}, '그림 대신 이름 첫 글자만 표시합니다.')),
          h('button', { class: 'mc-toggle' + (S.hideCovers ? ' on' : ''), 'aria-label': '캐릭터 그림 숨기기', onclick: () => { setS({ hideCovers: !S.hideCovers }); rerender() } })))
    ), nav())
  }

  async function character(id) {
    const chars = await loadChars()
    const c = chars.find(x => x.id === id)
    if (!c) return go('home')
    rerender = () => character(id)
    const list = h('div', {}, h('div', { class: 'mc-empty' }, '조회 중입니다.'))
    screen(top(c.name, { back: () => go(state.tab) }), h('div', { class: 'mc-body' },
      h('div', { class: 'mc-hero' }, cover(c.name, c.avatar), h('h2', {}, c.name), c.desc ? h('p', {}, c.desc) : null),
      h('button', { class: 'mc-cta', onclick: () => newChat(c.id) }, T().newChat),
      h('div', { class: 'mc-label' }, T().cont), list))
    try {
      const chats = await rpc('chats', { characterId: id })
      list.replaceChildren(chats.length
        ? h('div', {}, chats.map(x => h('button', { class: 'mc-row', onclick: () => openChat(x.id) }, h('div', {}, h('b', {}, x.name || '대화'), h('small', {}, ago(x.updated))))))
        : h('div', { class: 'mc-empty' }, '진행 중인 대화가 없습니다.'))
    } catch (e) { list.replaceChildren(errBox(e)) }
  }

  // 새 대화 / 분기: Lumiverse에 채팅 생성을 맡기고(인사말 선택 화면이 뜰 수 있어 잠시 숨김), 채팅방이 바뀌면 다시 열기
  let pendingNew = null
  async function newChat(characterId, branch) {
    const sf = surfaces()
    if (!sf) return alertBox('현재 Lumiverse 버전에서는 새 대화를 생성할 수 없습니다.')
    pendingNew = { at: Date.now(), branch }
    show(false)
    try { await sf.invoke({ kind: 'entity_action', id: 'character_chat' }, { characterId, mode: 'new' }) }
    catch (e) { pendingNew = null; show(true); alertBox('새 대화를 생성하지 못하였습니다: ' + e.message) }
  }
  listeners.add(async p => {
    if (p.type !== 'chat_switched' || !pendingNew || !p.chatId || Date.now() - pendingNew.at > 120000) return
    const job = pendingNew; pendingNew = null
    show(true)
    if (job.branch) {
      try { await rpc('branchFill', { newChatId: p.chatId, ...job.branch }, 120000) }
      catch (e) { alertBox('분기를 생성하지 못하였습니다: ' + e.message) }
    }
    openChat(p.chatId)
  })

  // ---------- 모델 ----------
  let prices = null
  async function getPrices() { if (!prices) prices = await rpc('defaultPrices').catch(() => ({ prices: [] })); return prices }
  async function listModels() {
    const c = ctx.connections
    if (!c || !c.list) return []
    try { const l = await c.list(); return (Array.isArray(l) ? l : []).filter(x => !x.kind || x.kind === 'llm') } catch (e) { return [] }
  }
  async function modelName() {
    if (S.connectionId) { const c = (await listModels()).find(x => x.id === S.connectionId); if (c) return c.name || c.model; setS({ connectionId: null }) }
    try { const a = ctx.connections && ctx.connections.getActive && await ctx.connections.getActive(); return (a && a.model) || '기본 연결' } catch (e) { return '기본 연결' }
  }
  async function pickModel(after, target) {
    const [list, pr] = await Promise.all([listModels(), getPrices()])
    const label = m => { const hit = (pr.prices || []).find(p => p.match && String(m || '').toLowerCase().includes(String(p.match).toLowerCase())); return hit ? `$${hit.input} / $${hit.output}` : '요금표 미등록' }
    const box = h('div', {}, h('h3', {}, target ? target.title : '이번 턴에 사용할 모델'),
      h('p', { style: 'margin:4px 0 6px;font-size:12px;color:var(--muted);line-height:1.5' }, '선택하신 모델은 변경 전까지 계속 적용됩니다. 금액은 100만 토큰당 입력/출력 단가(미화 달러)입니다.'))
    const sheet = h('div', { class: 'mc-sheet', onclick: e => { if (e.target === sheet) sheet.remove() } }, box)
    const cur = target ? target.current : (S.connectionId || null)
    const opt = (id, name, sub, right, model) => h('button', { class: 'mc-opt' + (cur === id ? ' on' : ''), onclick: () => { if (target) target.pick(id, name, model); else setS({ connectionId: id }); sheet.remove(); after() } },
      h('div', {}, h('b', {}, name), sub ? h('small', {}, sub) : null), right ? h('span', {}, right) : null)
    box.append(opt(null, 'Lumiverse 기본 연결', '현재 활성화된 연결 프로필을 사용합니다.', ''))
    if (!list.length) box.append(h('p', { class: 'mc-empty', style: 'padding:16px 0' }, '연결 프로필 목록을 조회할 수 없습니다.'))
    for (const c of list) box.append(opt(c.id, c.name || c.model || '이름 없음', [c.model, c.provider].filter(Boolean).join(' · '), label(c.model), c.model))
    app.append(sheet)
  }

  // ---------- 기억 ----------
  async function memoryScreen(chatId) {
    rerender = () => memoryScreen(chatId)
    const body = h('div', { class: 'mc-body', style: 'padding-bottom:30px' }, h('div', { class: 'mc-empty' }, '조회 중입니다.'))
    screen(top('기억', { back: () => openChat(chatId) }), body)
    let m
    try { m = await rpc('getMemory', { chatId }) } catch (e) { return body.replaceChildren(errBox(e)) }
    const setCfg = patch => { Object.assign(m.cfg, patch); rpc('setMemory', { chatId, cfg: patch }).catch(e => alertBox(e.message)); draw() }
    const stepper = (label, note, k, step, min, max, unit) => h('div', { class: 'mc-line' }, h('div', {}, label, h('small', {}, note)), h('div', { class: 'mc-step' },
      h('button', { onclick: () => setCfg({ [k]: Math.max(min, m.cfg[k] - step) }) }, '−'), h('span', {}, m.cfg[k] + unit),
      h('button', { onclick: () => setCfg({ [k]: Math.min(max, m.cfg[k] + step) }) }, '+')))
    const FACTS = [['people', '인물', '등장인물의 설정과 현재 상태'], ['relations', '관계', '인물 사이의 관계, 호칭, 말투'], ['now', '지금', '현재 장면의 시간, 장소, 분위기'], ['ongoing', '진행 중', '해결되지 않은 사건과 약속']]
    function episode(e) {
      const txt = h('div', {}, h('b', {}, `T${e.from}-${e.to}`), e.text)
      const wrap = h('div', { class: 'mc-ep' }, txt, h('small', {}, e.manual ? '직접 추가함' : new Date(e.at).toLocaleString('ko-KR')))
      const row = h('div', { class: 'row' },
        h('button', { class: 'ab', html: ICON.edit, 'aria-label': '기억 수정', onclick: () => {
          const ta = h('textarea'); ta.value = e.text
          wrap.replaceChildren(h('b', { style: 'font-size:13px' }, `T${e.from}-${e.to}`), ta, h('div', { class: 'mc-editbar' }, h('button', { onclick: draw }, '취소'),
            h('button', { class: 'pri', onclick: async () => { await rpc('saveEpisode', { chatId, id: e.id, text: ta.value }).catch(er => alertBox(er.message)); e.text = ta.value; draw() } }, '저장')))
        } }),
        h('button', { class: 'ab', html: ICON.trash, 'aria-label': '기억 삭제', onclick: async () => {
          let ok = true
          if (ctx.ui.showConfirm) ok = (await ctx.ui.showConfirm({ title: '기억 삭제', message: '선택하신 기억을 삭제합니다.', variant: 'danger', confirmLabel: '삭제', cancelLabel: '취소' })).confirmed
          if (!ok) return
          await rpc('deleteEpisode', { chatId, id: e.id }).catch(er => alertBox(er.message)); m.episodes = m.episodes.filter(x => x.id !== e.id); draw()
        } }))
      wrap.append(row)
      return wrap
    }
    function draw() {
      const status = h('span', { style: 'font-size:12px;color:var(--muted)' }, m.doneTurns ? `T${m.doneTurns}까지 정리되었습니다.` : '아직 정리된 대화가 없습니다.')
      const runBtn = h('button', { class: 'mc-btn pri', onclick: async () => {
        runBtn.disabled = true; runBtn.textContent = '정리 중입니다.'
        try { const r = await rpc('summarizeNow', { chatId }, 120000); if (r && r.skipped) alertBox(r.skipped) } catch (e) { alertBox('정리하지 못하였습니다: ' + e.message) }
        memoryScreen(chatId)
      } }, '지금 정리하기')
      const modelBtn = h('button', { class: 'mc-chipbtn', onclick: () => pickModel(() => {}, { title: '기억 정리에 사용할 모델', current: m.cfg.connectionId || null,
        pick: (id, name, model) => setCfg({ connectionId: id, modelName: id ? (model || name || '') : '' }) }) }, h('b', {}, m.cfg.connectionId ? (m.cfg.modelName || '지정됨') : '기본 연결'), h('i', { html: ICON.swap, style: 'display:flex' }))
      body.replaceChildren(
        h('div', { class: 'mc-sec' },
          h('div', { class: 'mc-line' }, h('div', {}, '자동 기억', h('small', {}, '정리 주기마다 AI가 대화를 요약하여 기억합니다. 정리할 때마다 요금이 발생합니다.')),
            h('button', { class: 'mc-toggle' + (m.cfg.enabled ? ' on' : ''), 'aria-label': '자동 기억', onclick: () => setCfg({ enabled: !m.cfg.enabled }) })),
          stepper('정리 주기', '몇 턴마다 정리할지 정합니다.', 'every', 1, 1, 20, '턴'),
          stepper('최근 원문 유지', '정리된 대화도 최근 이만큼은 원문 그대로 보냅니다.', 'keepRecent', 1, 2, 30, '턴'),
          stepper('요약 글자 수', '한 번 정리할 때의 분량입니다.', 'chars', 50, 100, 800, '자'),
          stepper('참고할 기억 수', '답장마다 함께 보낼 지난 기억의 개수입니다.', 'recall', 1, 1, 40, '개'),
          h('div', { class: 'mc-line' }, h('div', {}, '정리용 모델', h('small', {}, '저렴한 모델을 지정하시면 비용이 줄어듭니다.')), modelBtn)),
        h('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 2px 12px' }, status, runBtn),
        h('div', { class: 'mc-sec' }, h('h3', {}, '핵심 기억'),
          FACTS.map(([k, label, note]) => {
            const ta = h('textarea', { placeholder: note, onchange: e => { m.facts[k] = e.target.value; rpc('setMemory', { chatId, facts: { [k]: e.target.value } }).catch(er => alertBox(er.message)) } }); ta.value = m.facts[k] || ''
            return h('div', { style: 'margin-top:6px' }, h('div', { style: 'font-size:13px;font-weight:700' }, label), ta)
          })),
        h('div', { class: 'mc-sec' }, h('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, h('h3', {}, `대화 기억 ${m.episodes.length}`),
            h('button', { class: 'mc-chipbtn', onclick: () => {
              const ta = h('textarea', { placeholder: '기억할 내용을 입력하시기 바랍니다.' })
              add.replaceChildren(ta, h('div', { class: 'mc-editbar' }, h('button', { onclick: draw }, '취소'),
                h('button', { class: 'pri', onclick: async () => { if (!ta.value.trim()) return; await rpc('saveEpisode', { chatId, text: ta.value.trim() }).catch(er => alertBox(er.message)); memoryScreen(chatId) } }, '저장')))
            } }, h('b', {}, '+ 기억 추가'))),
          (add = h('div')),
          m.episodes.length ? [...m.episodes].reverse().map(episode) : h('div', { class: 'mc-empty', style: 'padding:20px 0' }, '아직 기억이 없습니다. 대화가 쌓이면 이곳에 정리됩니다.')))
    }
    let add
    draw()
  }

  // ---------- 이야기 설정 ----------
  const STYLES = [['lightnovel', '라이트노벨', '짧은 문단, 대사와 지문 혼합'], ['novel', '일반 소설', '묘사가 풍부한 소설체'], ['classic', '전통 소설', '격식 있고 무게감 있는 문체'], ['webnovel', '웹소설', '직설적이고 속도감 있는 전개'], ['custom', '직접 입력', '원하는 문체를 직접 지정']]
  const INIT = ['직접', '반응', '행동', '대사', '위임']
  const INIT_NOTE = ['AI가 내 캐릭터의 대사와 행동을 쓰지 않습니다.', 'AI가 내 캐릭터의 표정과 짧은 반응까지만 작성합니다.', 'AI가 내 캐릭터의 간단한 행동까지 작성하며, 대사는 쓰지 않습니다.', 'AI가 필요에 따라 내 캐릭터의 행동과 짧은 대사를 작성합니다.', 'AI가 내 캐릭터의 행동과 대사까지 정하여 이야기를 이끕니다.']
  async function storySettings(chatId) {
    rerender = () => storySettings(chatId)
    let st
    try { st = await rpc('getStory', { chatId }) } catch (e) { return alertBox(e.message) }
    let t = null
    const save = () => { clearTimeout(t); t = setTimeout(() => rpc('setStory', { chatId, story: st }).catch(e => alertBox(e.message)), 300) }
    const set = (patch, redraw = true) => { Object.assign(st, patch); save(); if (redraw) draw() }
    const body = h('div', { class: 'mc-body', style: 'padding-bottom:30px' })
    function draw() {
      const seg = (opts, cur, onPick) => h('div', { class: 'mc-seg', style: `grid-template-columns:repeat(${opts.length},minmax(0,1fr))` },
        opts.map(([v, l]) => h('button', { class: cur === v ? 'on' : '', onclick: () => onPick(v) }, l)))
      const custom = h('textarea', { placeholder: '예: 건조하고 담담한 1인칭 문체', onchange: e => set({ customStyle: e.target.value }, false) }); custom.value = st.customStyle || ''
      const guide = h('textarea', { placeholder: '비워 두시면 기본 지침이 적용됩니다.', onchange: e => set({ extrasGuide: e.target.value }, false) }); guide.value = st.extrasGuide || ''
      const minI = h('input', { type: 'number', inputmode: 'numeric', min: '0', step: '100', value: String(st.minLen || 0), onchange: e => set({ minLen: Math.max(0, Number(e.target.value) || 0) }, false) })
      const maxI = h('input', { type: 'number', inputmode: 'numeric', min: '0', step: '100', value: String(st.maxLen || 0), onchange: e => set({ maxLen: Math.max(0, Number(e.target.value) || 0) }, false) })
      body.replaceChildren(
        h('div', { class: 'mc-sec' }, h('h3', {}, '문체'),
          STYLES.map(([v, l, d]) => h('button', { class: 'mc-radio' + (st.style === v ? ' on' : ''), onclick: () => set({ style: v }) }, h('div', {}, l, h('small', {}, d)), h('i'))),
          st.style === 'custom' ? custom : null),
        h('div', { class: 'mc-sec' }, h('h3', {}, '내 캐릭터 주도권'),
          seg(INIT.map((l, i) => [i, l]), st.initiative, v => set({ initiative: v })),
          h('p', { class: 'note' }, INIT_NOTE[st.initiative])),
        h('div', { class: 'mc-sec' },
          h('div', { class: 'mc-line' }, h('span', {}, '전개 방향'), h('div', { style: 'width:190px' }, seg([['light', '라이트'], ['normal', '기본'], ['serious', '시리어스']], st.direction, v => set({ direction: v })))),
          h('div', { class: 'mc-line' }, h('div', {}, '출력 길이', h('small', {}, '자 단위, 0 입력 시 지정하지 않습니다.')), h('div', { style: 'display:flex;align-items:center;gap:6px' }, minI, '~', maxI)),
          h('div', { class: 'mc-line' }, h('div', {}, '추론 길이', h('small', {}, '짧게 하면 출력 요금이 줄어듭니다.')), h('div', { style: 'width:190px' }, seg([['short', '짧게'], ['default', '기본'], ['long', '길게']], st.reasoning, v => set({ reasoning: v })))),
          h('div', { class: 'mc-line' }, h('div', {}, '장면 보조 인물 허용', h('small', {}, '경비, 점원 등 필요한 인물을 잠시 등장시킵니다.')),
            h('button', { class: 'mc-toggle' + (st.extras ? ' on' : ''), 'aria-label': '장면 보조 인물 허용', onclick: () => set({ extras: !st.extras }) })),
          st.extras ? guide : null),
        h('p', { class: 'note', style: 'font-size:12px;color:var(--muted);line-height:1.6;margin:4px 4px 0' }, '이 설정은 이 대화에만 적용되며, 다음 메시지부터 반영됩니다.'))
    }
    draw()
    screen(top('이야기 설정', { back: () => openChat(chatId) }), body)
  }

  // ---------- 대화 화면 ----------
  async function openChat(chatId) {
    rerender = () => openChat(chatId)
    const msgsEl = h('div', { class: 'mc-msgs' }, h('div', { class: 'mc-empty' }, '조회 중입니다.'))
    const input = h('textarea', { rows: '1', placeholder: T().placeholder })
    const sendBtn = h('button', { class: 'mc-send', html: ICON.send, 'aria-label': '보내기' })
    const chipName = h('b', {}, '…')
    const live = h('span', { class: 'mc-live' })
    const refreshChip = () => modelName().then(n => { chipName.textContent = n })
    const headCover = h('div'), headName = h('b', {}, ''), headSub = h('small', {}, '')
    let charName = '', busy = false, liveEl = null, story = null
    input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(140, input.scrollHeight) + 'px' })
    const bottom = () => { msgsEl.scrollTop = msgsEl.scrollHeight }
    const setBusy = v => { busy = v; sendBtn.disabled = v }

    const PART_COLORS = ['var(--accent)', '#5ab0ff', '#f2a65a', '#6fd1a0', '#e57373', '#b39ddb', '#7e8088']
    function receipt(info) {
      if (!info) return h('div', { class: 'mc-receipt' }, '이 답장의 사용 정보가 기록되어 있지 않습니다. 앱에서 보낸 메시지의 답장부터 기록됩니다.')
      const parts = Array.isArray(info.parts) && info.parts.length ? info.parts : null
      const pt = parts ? (info.promptTotal || parts.reduce((a, x) => a + x.tokens, 0)) : 0
      const note = !info.exact ? '실제 사용량을 받지 못하여 글자 수로 추정하였습니다.' : !info.priceKnown ? '요금표에 없는 모델이어서 기본 단가로 산정하였습니다.' : ''
      let reasonBox = null
      const toggleReason = () => { if (reasonBox) { reasonBox.remove(); reasonBox = null } else { reasonBox = h('pre', {}, info.reasoningText); box.append(reasonBox) } }
      const box = h('div', { class: 'mc-receipt' },
        h('div', { class: 'top' }, h('span', { style: 'color:var(--muted)' }, '이번 답장 · ', h('span', { style: 'color:var(--ink)' }, info.model || '-')), h('b', {}, '약 ' + won(info.krw) + '원')),
        parts ? [h('div', { class: 'mc-stack' }, parts.map((x, i) => h('div', { style: `width:${(x.tokens / pt * 100).toFixed(2)}%;background:${PART_COLORS[i % PART_COLORS.length]}` }))),
          h('div', { class: 'mc-legend' }, parts.map((x, i) => h('span', {}, h('b', { style: `color:${PART_COLORS[i % PART_COLORS.length]}` }, '● '), `${x.name} ${Math.round(x.tokens / pt * 100)}%`)))] : null,
        h('div', { class: 'mc-three' },
          h('div', {}, h('small', {}, '입력'), h('b', {}, num(info.input))),
          h('div', {}, h('small', {}, '출력+추론'), h('b', {}, num(info.output))),
          h('div', {}, h('small', {}, '소요'), h('b', {}, (info.ms / 1000).toFixed(1) + '초'))),
        h('div', { class: 'foot' }, `${num(info.chars)}자 · 공백 제외 ${num(info.charsNoSpace)}자 · 추론 ${num(info.reasoning)}토큰`,
          info.reasoningText ? [' · ', h('button', { class: 'link', onclick: toggleReason }, '추론 보기')] : null),
        note ? h('div', { class: 'foot' }, '※ ' + note) : null)
      return box
    }

    function msgEl(m, isLast) {
      const mine = m.role === 'user'
      const body = MSG()
        ? h('div', { class: 'mc-bubbles', style: mine ? 'align-self:flex-end;max-width:84%' : '' },
            bubbles(m.content).map((t, i) => h('div', { class: 'mc-bub' + (mine ? ' mine' : i === 0 ? ' first' : '') }, t)))
        : h('div', { class: 'mc-text', html: format(m.content) })
      const el = h('div', { class: 'mc-msg ' + m.role })
      if (MSG() && !mine) el.append(h('div', { class: 'mc-mgroup' }, cover(charName, null), h('div', { style: 'display:flex;flex-direction:column;gap:5px;min-width:0' }, h('span', { style: 'font-size:12px;color:var(--sub)' }, charName), body)))
      else { if (!mine && !MSG()) el.append(h('div', { class: 'mc-name' }, charName)); el.append(body) }
      if (!m.id) return el
      let panel = null
      const ab = (icon, label, fn, cls) => h('button', { class: 'ab' + (cls ? ' ' + cls : ''), html: ICON[icon], title: label, 'aria-label': label, onclick: fn })
      const copy = () => navigator.clipboard && navigator.clipboard.writeText(m.content).catch(() => {})
      const branch = () => newChatFrom(m.id)
      const acts = mine
        ? h('div', { class: 'mc-acts' }, ab('copy', '복사', copy), ab('branch', '분기', branch), ab('edit', '수정', () => startEdit()), ab('trash', '삭제', () => remove()))
        : h('div', { class: 'mc-acts' },
            isLast ? ab('regen', '다시 생성', () => command('action-regenerate')) : null,
            ab('edit', '수정', () => startEdit()), ab('copy', '복사', copy), ab('branch', '분기', branch),
            h('span', { class: 'sp' }),
            isLast && m.swipes > 1 ? [ab('left', '이전 답장', () => command('action-swipe-left')), h('span', { class: 'mc-swipe' }, `${m.swipeId + 1}/${m.swipes}`), ab('right', '다음 답장', () => command('action-swipe-right'))] : null,
            ab('info', '사용 정보', () => { if (panel) { panel.remove(); panel = null; infoBtn.classList.remove('on') } else { panel = receipt(m.info); el.append(panel); infoBtn.classList.add('on') } }),
            ab('trash', '삭제', () => remove()))
      const infoBtn = acts.querySelector('[aria-label="사용 정보"]')
      if (!mine && m.info && Array.isArray(m.info.recalled) && m.info.recalled.length && !MSG()) {
        let list = null
        const rb = h('button', { class: 'mc-recall', onclick: () => { if (list) { list.remove(); list = null } else { list = h('div', { class: 'mc-recalls' }, m.info.recalled.map(r => h('div', {}, h('b', {}, `T${r.from}-${r.to}`), r.text))); rb.after(list) } } },
          h('i', { html: ICON.book, style: 'display:flex' }), `떠올린 기억 ${m.info.recalled.length}`)
        el.append(rb)
      }
      el.append(acts)

      function startEdit() {
        const ta = h('textarea', { class: 'mc-edit' }); ta.value = m.content
        const done = () => { ed.replaceWith(body); acts.style.display = '' }
        const ed = h('div', {}, ta, h('div', { class: 'mc-editbar' }, h('button', { onclick: done }, '취소'),
          h('button', { class: 'pri', onclick: async () => {
            try { await rpc('editMessage', { chatId, messageId: m.id, content: ta.value }); m.content = ta.value; reload() }
            catch (e) { alertBox('수정하지 못하였습니다: ' + e.message) } } }, '저장')))
        body.replaceWith(ed); acts.style.display = 'none'; ta.focus()
      }
      async function remove() {
        let ok = true
        if (ctx.ui.showConfirm) ok = (await ctx.ui.showConfirm({ title: '메시지 삭제', message: '선택하신 메시지를 삭제합니다. 삭제한 메시지는 복구할 수 없습니다.', variant: 'danger', confirmLabel: '삭제', cancelLabel: '취소' })).confirmed
        if (!ok) return
        try { await rpc('deleteMessage', { chatId, messageId: m.id }); reload() } catch (e) { alertBox('삭제하지 못하였습니다: ' + e.message) }
      }
      return el
    }

    let characterId = null
    async function newChatFrom(messageId) {
      let ok = true
      if (ctx.ui.showConfirm) ok = (await ctx.ui.showConfirm({ title: '분기 생성', message: '선택하신 메시지까지의 내용을 복사하여 새 대화를 생성합니다. 원래 대화는 그대로 유지됩니다.', variant: 'info', confirmLabel: '생성', cancelLabel: '취소' })).confirmed
      if (ok && characterId) newChat(characterId, { fromChatId: chatId, uptoMessageId: messageId })
    }
    async function command(id) {
      if (busy) return
      setBusy(true)
      liveEl = null
      try { await runCommand(chatId, id) } catch (e) { setBusy(false); alertBox(e.message) }
    }

    async function reload() {
      const d = await rpc('chat', { chatId })
      charName = d.character ? d.character.name : ''
      characterId = d.character ? d.character.id : null
      headName.textContent = charName || d.chat.name || '대화'
      headSub.textContent = MSG() ? '' : `${d.turns}턴 · 이 대화 누적 약 ${won(d.totalKrw)}원`
      headCover.replaceChildren(cover(charName, d.character && d.character.avatar))
      let lastA = -1; d.messages.forEach((m, i) => { if (m.role === 'assistant') lastA = i })
      msgsEl.replaceChildren(...(d.messages.length ? d.messages.map((m, i) => msgEl(m, i === lastA && i === d.messages.length - 1)) : [h('div', { class: 'mc-empty' }, T().start)]))
      liveEl = null
      bottom()
    }
    async function loadStoryChips() {
      try { story = await rpc('getStory', { chatId }) } catch (e) { story = null }
      styleChip.textContent = story ? (STYLES.find(s => s[0] === story.style) || STYLES[1])[1] : '문체'
      initChip.textContent = story ? '주도권 · ' + INIT[story.initiative] : '주도권'
    }

    async function doSend() {
      const text = input.value.trim()
      if (!text || busy) return
      setBusy(true)
      input.value = ''; input.style.height = 'auto'
      msgsEl.querySelector('.mc-empty')?.remove()
      msgsEl.append(msgEl({ role: 'user', content: text }))
      liveEl = h('div', { class: 'mc-msg assistant' }, MSG() ? null : h('div', { class: 'mc-name' }, charName), h('div', { class: 'mc-text', style: 'color:var(--muted)' }, '작성 중입니다.'))
      msgsEl.append(liveEl); bottom()
      try { await rpc('send', { chatId, text, connectionId: S.connectionId || null }) }
      catch (e) { liveEl?.remove(); liveEl = null; msgsEl.append(errBox(e)); setBusy(false); input.value = text }
    }
    sendBtn.onclick = doSend
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.innerWidth > 900) { e.preventDefault(); doSend() } })

    const styleChip = h('span', {}, '문체'), initChip = h('span', {}, '주도권')
    const chips = MSG() ? null : h('div', { class: 'mc-chips' },
      h('button', { class: 'mc-chipbtn', onclick: () => pickModel(refreshChip) }, chipName, h('i', { html: ICON.swap, style: 'display:flex' })),
      h('button', { class: 'mc-chipbtn', onclick: () => storySettings(chatId) }, styleChip),
      h('button', { class: 'mc-chipbtn', onclick: () => storySettings(chatId) }, initChip),
      live)
    refreshChip(); loadStoryChips()
    screen(
      h('div', { class: 'mc-head' },
        h('button', { class: 'ib', html: ICON.back, 'aria-label': '뒤로', onclick: () => go(state.tab) }),
        headCover, h('div', {}, headName, headSub),
        h('button', { class: 'ib', html: ICON.book, 'aria-label': '기억', onclick: () => memoryScreen(chatId) }),
        h('button', { class: 'ib', html: ICON.sliders, 'aria-label': '이야기 설정', onclick: () => storySettings(chatId) })),
      msgsEl,
      h('div', { class: 'mc-composer' }, chips, h('div', { class: 'mc-inrow' }, MSG() ? h('button', { class: 'mc-send', html: ICON.swap, 'aria-label': '모델 선택', style: 'background:rgba(255,255,255,.5)', onclick: () => pickModel(refreshChip) }) : null, input, sendBtn)))

    streamHandler = p => {
      if (p.chatId !== chatId) return
      if (p.type === 'stream_start') {
        live.textContent = (p.model ? p.model + ' ' : '') + '생성 중'
        if (!liveEl) { liveEl = h('div', { class: 'mc-msg assistant' }, MSG() ? null : h('div', { class: 'mc-name' }, charName), h('div', { class: 'mc-text', style: 'color:var(--muted)' }, '작성 중입니다.')); msgsEl.append(liveEl); bottom() }
      } else if (p.type === 'stream' && liveEl) {
        const t = liveEl.lastChild
        if (p.content) { t.removeAttribute('style'); t.innerHTML = MSG() ? bubbles(p.content).map(x => `<div class="mc-bub">${esc(x)}</div>`).join('') : format(p.content); if (MSG()) t.className = 'mc-bubbles' }
        else if (p.reasoning) t.textContent = '추론 중입니다. (' + num(p.reasoning) + '자)'
        bottom()
      } else if (p.type === 'memory_updated') {
        live.textContent = `기억을 정리하였습니다 (약 ${won(p.krw)}원)`
      } else if (p.type === 'stream_end') {
        setBusy(false)
        live.textContent = p.info ? `방금 답장 약 ${won(p.info.krw)}원` : ''
        if (p.error) msgsEl.append(errBox(p.error))
        reload().catch(() => {})
      }
    }
    try { await reload() } catch (e) { msgsEl.replaceChildren(errBox(e)) }
  }
  listeners.add(p => { if (streamHandler) streamHandler(p) })

  // 시작
  show(true)
  rpc('getSettings').then(saved => { S = { ...DEFAULTS, ...(saved || {}) }; if (!SW[S.theme]) S.theme = 'dark'; applyTheme() }).catch(() => {}).finally(() => go('home'))

  return () => { for (const c of cleanups) try { c() } catch (e) {} ; tab.destroy(); layer.destroy() }
}
