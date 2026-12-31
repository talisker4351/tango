/* ============================================================
   app.js … アプリ全体の土台とホーム画面
   ・S      … 今のデータ（単語・記録・設定）
   ・VIEWS  … 画面の名前 → HTMLを作る関数
   ・ACTIONS … ボタンの data-act="名前" → 押した時の処理
   ============================================================ */

const S = {
  words: new Map(),   // id → 単語
  days: new Map(),    // 日付 → 1日の記録
  settings: { ...DEFAULT_SETTINGS },
};
const VIEWS = {};
const ACTIONS = {};
const PREVIEW = !!window.TANGO_PREVIEW; // お試し版かどうか

const $ = (sel) => document.querySelector(sel);
const wordList = () => [...S.words.values()];
const todayRecord = () => S.days.get(ymd()) || newDay(ymd());

// 単語の文字を画面に出す時は必ずこれを通す（記号がHTMLとして動くのを防ぐ）
const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- 保存 ---------- */

async function save(ops) {
  try {
    await Store.write(ops);
    return true;
  } catch (e) {
    toast('保存できませんでした。iPhoneの空き容量を確認し、アプリを開き直してください。', 6000);
    return false;
  }
}
function saveSettings(changes) {
  Object.assign(S.settings, changes);
  return save([{ store: 'kv', put: { key: 'settings', value: { ...S.settings } } }]);
}

// 端末内の自動バックアップ（新しい順に5つまで残す）
async function takeSnapshot(reason) {
  if (!S.words.size && !S.days.size) return;
  const old = (await Store.all('snaps')).map((s) => s.at).sort((a, b) => b - a);
  await save([
    { store: 'snaps', put: { at: Date.now(), reason, count: S.words.size, data: backupData() } },
    ...old.slice(4).map((at) => ({ store: 'snaps', del: at })),
  ]);
}
function backupData() {
  return { app: 'tango-marker', version: 1, exportedAt: new Date().toISOString(), settings: { ...S.settings }, words: wordList(), days: [...S.days.values()] };
}
// すべてのデータを入れ替える（復元の時に使う）
async function replaceAll({ words, days, settings }) {
  const ok = await save([
    { store: 'words', clear: true }, { store: 'days', clear: true },
    ...words.map((w) => ({ store: 'words', put: w })),
    ...days.map((d) => ({ store: 'days', put: d })),
    { store: 'kv', put: { key: 'settings', value: settings } },
  ]);
  if (!ok) return false;
  S.words = new Map(words.map((w) => [w.id, w]));
  S.days = new Map(days.map((d) => [d.date, d]));
  S.settings = settings;
  applyTheme();
  return true;
}

/* ---------- 画面の切り替え ---------- */

const TAB_OF = { word: 'words', edit: 'words', new: 'words', import: 'words', backup: 'config', result: 'study' };
const scrollMemo = {};
let currentRoute = '';

function route() {
  const [name, id] = (location.hash.slice(1) || 'home').split('-');
  return VIEWS[name] ? { name, id } : { name: 'home' };
}
function go(name) {
  if (location.hash === '#' + name) render(); else location.hash = name;
}
function render() {
  const r = route();
  const key = location.hash;
  const app = $('#app');
  if (currentRoute && currentRoute !== key) scrollMemo[currentRoute] = window.scrollY;
  const changed = currentRoute !== key;
  const y = window.scrollY;
  currentRoute = key;
  app.className = r.name === 'session' ? 'session' : '';
  app.innerHTML = VIEWS[r.name](r.id);
  if (app.querySelector('.dock')) app.classList.add('has-dock');
  $('#tabs').hidden = r.name === 'session';
  document.querySelectorAll('#tabs a').forEach((a) => {
    const on = a.hash === '#' + (TAB_OF[r.name] || r.name);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  if (changed) app.focus({ preventScroll: true });
  window.scrollTo(0, changed ? (r.name === 'words' ? scrollMemo[key] || 0 : 0) : y);
  if (VIEWS[r.name].after) VIEWS[r.name].after(r.id);
}

/* ---------- ボタンや入力の受け付け ---------- */

function listen() {
  window.addEventListener('hashchange', render);
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (el && !el.disabled && !['INPUT', 'SELECT', 'TEXTAREA', 'FORM'].includes(el.tagName)) ACTIONS[el.dataset.act](el, e);
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset?.act && ['INPUT', 'SELECT'].includes(el.tagName)) ACTIONS[el.dataset.act](el, e);
  });
  document.addEventListener('input', (e) => {
    if (e.target.dataset?.live) ACTIONS[e.target.dataset.live](e.target, e);
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (e.target.dataset.act) ACTIONS[e.target.dataset.act](e.target, e);
  });
}

/* ---------- お知らせ・確認画面 ---------- */

let toastTimer;
function toast(text, ms = 2600, button) {
  const t = $('#toast');
  t.innerHTML = h(text) + (button ? `<button data-act="${button.act}">${h(button.text)}</button>` : '');
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// 「はい／やめる」を聞く。押された結果を true / false で返す
function ask({ title, body = '', yes, no = 'やめる', danger = false }) {
  const d = $('#dialog');
  d.innerHTML = `<form method="dialog"><h2>${h(title)}</h2><p>${h(body)}</p>
    <div class="btns"><button class="btn ${danger ? 'danger' : 'main'}" value="yes">${h(yes)}</button>
    <button class="btn" value="no">${h(no)}</button></div></form>`;
  d.returnValue = 'no';
  return new Promise((resolve) => {
    d.querySelectorAll('button').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); d.close(b.value); }));
    d.addEventListener('close', () => resolve(d.returnValue === 'yes'), { once: true });
    d.showModal();
  });
}

/* ---------- 部品 ---------- */

const minutes = (ms) => Math.floor(ms / 60000);
function timeText(ms) {
  const m = minutes(ms);
  return m < 60 ? `${m}<small>分</small>` : `${Math.floor(m / 60)}<small>時間</small>${m % 60}<small>分</small>`;
}
const dateText = (s) => { const d = toDate(s); return `${d.getMonth() + 1}月${d.getDate()}日`; };
function dueText(w) {
  if (!w.due) return '未学習';
  const n = diffDays(ymd(), w.due);
  return n < 0 ? `${-n}日超過` : n === 0 ? '今日復習' : n === 1 ? '明日復習' : `${n}日後`;
}
const meter = (w) => `<span class="meter" style="--c:var(--l${w.level})" role="img" aria-label="${isNew(w) ? '未学習' : '習得度' + w.level}">${[1, 2, 3, 4, 5].map((n) => `<i class="${!isNew(w) && n <= w.level ? 'on' : ''}"></i>`).join('')}</span>`;
const seg = (act, list, now) => `<div class="seg">${list.map(([v, t]) => `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${String(v) === String(now)}">${t}</button>`).join('')}</div>`;
const options = (list, now) => list.map(([v, t]) => `<option value="${v}" ${String(v) === String(now) ? 'selected' : ''}>${t}</option>`).join('');
// 章を選ぶメニュー（all: 先頭に出す「すべて」などの項目）
const chapterOptions = (now, all) => options([[0, all]], now) + ['本編', 'Supplement', 'Column'].map((g) => `<optgroup label="${g}">${options(CHAPTERS.filter((c) => c.group === g).map((c) => [c.id, c.from ? `${c.name}（${c.from}〜${c.to}）` : `${c.short.slice(1)}. ${c.name}`]), now)}</optgroup>`).join('');
const speakButton = (id, part = 'word') => `<button type="button" class="speak" data-act="speak" data-id="${id}" data-part="${part}" aria-label="${part === 'ex' ? '例文' : '単語'}の発音を聞く"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg></button>`;

/* ---------- 発音（iPhoneに入っている読み上げを使うので無料・通信不要） ---------- */

let player = null;
function speakText(text, rate = 0.92) {
  if (!('speechSynthesis' in window)) return toast('この環境では発音を再生できません。');
  const wasSpeaking = speechSynthesis.speaking || speechSynthesis.pending;
  if (wasSpeaking) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[()]/g, '').replace(/\//g, ', '));
  u.lang = S.settings.accent;
  const voice = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-') === u.lang);
  if (voice) u.voice = voice;
  u.rate = rate;
  // 止めた直後に話し始めると音が出ないことがあるので、少しだけ待つ
  if (wasSpeaking) setTimeout(() => speechSynthesis.speak(u), 80); else speechSynthesis.speak(u);
}
function stopSpeaking() {
  if (player) player.pause();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
function speakWord(w) {
  if (player) player.pause();
  if (!w.audio) return speakText(w.en);
  player = new Audio(w.audio);
  player.play().catch(() => speakText(w.en)); // 音声ファイルが使えない時は読み上げに切り替え
}
ACTIONS.speak = (el) => {
  const w = S.words.get(el.dataset.id);
  if (!w) return;
  if (el.dataset.part === 'word') return speakWord(w);
  speakText(w.ex || w.en, el.dataset.part === 'slow' ? 0.65 : undefined);
};

/* ---------- ホーム画面 ---------- */

VIEWS.home = () => {
  const today = ymd(), day = todayRecord(), words = wordList();
  const now = new Date();
  const title = `${now.getMonth() + 1}月${now.getDate()}日（${'日月火水木金土'[now.getDay()]}）`;
  if (!words.length) return welcome(title);

  const goal = S.settings.goalMin, done = minutes(day.ms), left = Math.max(0, goal - done);
  const due = words.filter((w) => isDue(w, today)).length;
  const fresh = newList(words, day, S.settings.newPerDay, S.settings.chapter, S.settings.part).length;
  const mastered = words.filter(isMastered).length;
  const all = totals(S.days), r = rate(all), run = streak(S.days, today);
  const levels = [['未学習', words.filter(isNew).length, 0], ...[1, 2, 3, 4, 5].map((n) => [`${n}　${LEVELS[n]}`, words.filter((w) => !isNew(w) && w.level === n).length, n])];

  return `
  <div class="head"><h1>${title}</h1></div>
  ${notices()}
  <div class="today">
    <p class="goal num">${left ? `あと${left}<small>分</small>` : '目標達成'}</p>
    <div class="track" role="img" aria-label="目標${goal}分のうち${done}分"><i style="width:${Math.min(100, (day.ms / 60000 / goal) * 100)}%"></i></div>
    <p class="sub num">今日 ${done}分 ／ 目標 ${goal}分</p>
    <dl class="todo num">
      <div><dt>復習</dt><dd>${due}<small>語</small></dd></div>
      <div><dt>新規${S.settings.chapter ? ` ${chapterById(S.settings.chapter).short}` : ''}</dt><dd>${fresh}<small>語</small></dd></div>
      <div><dt>今日の解答</dt><dd>${day.answered}<small>問</small></dd></div>
    </dl>
  </div>
  ${chapterPanel(words)}
  <section class="panel">
    <h2>覚えた単語</h2>
    <dl class="counts num">
      <div><dt>習得済み</dt><dd><span class="stroke">${mastered}</span></dd></div>
      <div><dt>未習得</dt><dd>${words.length - mastered}</dd></div>
      <div><dt>登録</dt><dd>${words.length}</dd></div>
    </dl>
    <div class="stack" aria-hidden="true">${levels.filter((l) => l[1]).sort((a, b) => b[2] - a[2]).map((l) => `<i style="flex:${l[1]};background:var(--l${l[2]})"></i>`).join('')}</div>
    <ul class="legend">${levels.map((l) => `<li><span class="key" style="background:var(--l${l[2]})"></span>${l[0]}<b>${l[1]}</b></li>`).join('')}</ul>
  </section>
  <section class="panel">
    <h2>これまでの記録</h2>
    <dl class="facts num">
      <div><dt>連続学習</dt><dd>${run}<small>日</small></dd></div>
      <div><dt>正答率</dt><dd>${r === null ? '—' : `${r}<small>%</small>`}</dd></div>
      <div><dt>累計学習時間</dt><dd>${timeText(all.ms)}</dd></div>
      <div><dt>累計解答数</dt><dd>${all.answered.toLocaleString()}<small>問</small></dd></div>
    </dl>
  </section>
  <div class="dock">${due + fresh
    ? `<button class="btn main" data-act="startToday">今日の学習を始める</button>`
    : `<a class="btn main" href="#study">今日の分は完了。もっと学習する</a>`}</div>`;
};

// 章ごとの進み具合。タップするとその章の学習へ進む
function chapterPanel(words) {
  const row = (c) => {
    const list = words.filter((w) => inChapter(w, c.id)), done = list.filter(isMastered).length;
    const size = c.from ? c.to - c.from + 1 : list.length || 1;
    return `<li><button class="item chapter" data-act="openChapter" data-v="${c.id}">
      <span><b>${c.name}</b><small>${c.sub || `${c.group} ${c.short.slice(1)}`}</small></span>
      <span class="side num">${list.length ? `習得 ${done} / ${list.length}語` : '未登録'}</span>
      <span class="track" aria-hidden="true"><i style="width:${(done / size) * 100}%"></i></span></button></li>`;
  };
  return `<section><h2>章ごとに学習</h2><ul class="list">${CHAPTERS.filter((c) => c.from).map(row).join('')}</ul>
    <details class="more" ${homeMore ? 'open' : ''}><summary data-act="homeMore">SupplementとColumn</summary><ul class="list">${CHAPTERS.filter((c) => !c.from).map(row).join('')}</ul></details></section>`;
}
let homeMore = false; // 「SupplementとColumn」を開いているか
ACTIONS.homeMore = (el) => { homeMore = !el.parentNode.open; };
ACTIONS.openChapter = async (el) => { await saveSettings({ chapter: Number(el.dataset.v), part: 0 }); go('study'); };

function welcome(title) {
  return `<div class="head"><h1>${title}</h1></div>${notices()}
  <div class="today">
    <h2>覚えたい単語を入れましょう</h2>
    <p class="sub" style="margin:6px 0 20px">単語はこのiPhoneの中だけに保存されます。まず試したい時は、サンプル単語で始められます。</p>
    <div class="btns">
      <a class="btn main" href="#import">CSVや表から取り込む</a>
      <a class="btn" href="#new">1語ずつ入力する</a>
      <button class="btn" data-act="addSamples">サンプル60語で試す</button>
      <a class="btn" href="#backup">バックアップから復元する</a>
    </div>
  </div>`;
}

function notices() {
  const out = [];
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (PREVIEW) out.push('これはお試し版です。学習の記録が残らないことがあるため、毎日使う時はホーム画面に追加した本番のアプリで学習してください。');
  else if (!Store.persistent) out.push('この環境ではデータを保存できません。プライベートブラウズを解除して開き直してください。');
  else if (/iPhone|iPad/.test(navigator.userAgent) && !standalone) out.push('先にホーム画面へ追加してください。Safariで入れた単語は、ホーム画面のアプリには引き継がれません。<br>共有ボタン →「ホーム画面に追加」');
  if (!PREVIEW && Store.persistent) {
    const base = S.settings.lastBackup || [...S.days.keys()].sort()[0];
    if (base && diffDays(base, ymd()) >= 7) out.push(`${S.settings.lastBackup ? `最後のバックアップから${diffDays(base, ymd())}日たちました。` : 'まだバックアップがありません。'}<br><a href="#backup">バックアップを保存する</a>`);
  }
  return out.map((t) => `<div class="note">${t}</div>`).join('');
}

ACTIONS.addSamples = async () => {
  const items = SAMPLE_WORDS.map(([en, pos, ja, ex, exJa, ipa]) => ({ no: null, en, pos, ja, ex, exJa, ipa, audio: '' }));
  const add = planImport(items, wordList(), false).add.map((w) => ({ ...w, sample: true }));
  if (await save(add.map((w) => ({ store: 'words', put: w })))) {
    add.forEach((w) => S.words.set(w.id, w));
    toast(`サンプル単語を${add.length}語追加しました`);
    render();
  }
};
ACTIONS.startToday = () => startSession({ mode: S.settings.mode === 'weak' ? 'train' : S.settings.mode, scope: 'today', count: S.settings.count });

function applyTheme() {
  const t = S.settings.theme;
  if (t !== 'auto') document.documentElement.dataset.theme = t;
}
