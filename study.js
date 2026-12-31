/* ============================================================
   study.js … 学習の準備・出題・結果
   ============================================================ */

let ses = null;        // いま進行中の学習
let lastResult = null; // 直前の結果

/* ---------- 学習の準備 ---------- */

const SCOPES = { today: '今日の分（復習＋新規）', new: '未学習の単語', due: '復習日が来た単語', all: '全単語からランダム', range: '番号で指定' };

VIEWS.study = () => {
  const s = S.settings, day = todayRecord(), words = wordList();
  const weak = s.mode === 'weak';
  const n = pickWords(words, studyOptions(), s, day, ymd()).length;
  const pick = (act, list, now, label) => `<select data-act="${act}" aria-label="${label}">${options(list, now)}</select>`;
  return `<div class="head"><h1>学習</h1></div>
  <select data-act="chapter" aria-label="学習する章">${chapterOptions(s.chapter, 'すべての章')}</select>
  ${partCount(s.chapter) > 1 ? `<div style="margin-top:10px">${seg('part', [[0, '全部'], ...Array.from({ length: partCount(s.chapter) }, (_, i) => [i + 1, `${chapterById(s.chapter).from + i * PART}〜`])], s.part)}</div>` : ''}
  <p class="sub" style="margin:8px 4px 16px">${chapterNote(words)}</p>
  ${[...new Set(Object.values(MODES).map((m) => m.group).filter(Boolean))].map((g) => `<h2 class="group">${g}</h2><div class="modes">${Object.entries(MODES).filter(([, m]) => m.group === g).map(([k, m]) => `<button data-act="mode" data-v="${k}" aria-pressed="${s.mode === k}"><span class="dot"></span><span><b>${m.name}</b><small>${m.desc}</small></span></button>`).join('')}</div>`).join('')}
  <section class="panel">
    ${weak ? `<div class="setting"><p><b>出題形式</b></p>${pick('weakFormat', Object.entries(MODES).filter(([k, m]) => m.group && k !== 'weak').map(([k, m]) => [k, m.name]), s.weakFormat, '出題形式')}</div>`
      : `<div class="setting"><p><b>出題する単語</b></p>${pick('scope', Object.entries(SCOPES), s.scope, '出題する単語')}
      ${s.scope === 'range' ? `<div class="range"><input type="number" inputmode="numeric" min="0" value="${s.rangeFrom}" data-act="rangeFrom" aria-label="開始番号">から<input type="number" inputmode="numeric" min="0" value="${s.rangeTo}" data-act="rangeTo" aria-label="終了番号">まで</div>` : ''}</div>`}
    ${(weak ? s.weakFormat : s.mode) === 'choice' ? `<div class="setting"><p><b>4択の向き</b></p>${seg('choiceDir', [['en', '英語 → 日本語'], ['ja', '日本語 → 英語']], s.choiceDir)}</div>` : ''}
    <div class="setting"><p><b>問題数</b></p>${seg('count', [[10, '10'], [20, '20'], [30, '30'], [50, '50']], s.count)}</div>
  </section>
  <div class="dock"><button class="btn main" data-act="startStudy" ${n ? '' : 'disabled'}>${n ? `${n}問を始める` : emptyReason(words)}</button></div>`;
};
// 選んだ章の説明
function chapterNote(words) {
  const s = S.settings, c = chapterById(s.chapter);
  if (s.scope === 'range' && s.mode !== 'weak') return isExtra(s.chapter) ? 'この章の中の番号で出題します。' : '本編の1〜1000番の中から、指定した番号で出題します。';
  if (!c) return 'すべての章から出題します。';
  const n = words.filter((w) => inChapter(w, c.id, s.part)).length;
  if (!n) return 'ここにはまだ単語が登録されていません。';
  const from = c.from && s.part ? `${c.from + (s.part - 1) * PART}〜${c.from + s.part * PART - 1}番：` : '';
  return `${from}${n}語を登録済み。${s.scope === 'today' && s.mode !== 'weak' ? '復習は、忘れないようにすべての章から出ます。' : ''}`;
}
function emptyReason(words) {
  if (!words.length) return '先に単語を登録してください';
  if (S.settings.mode === 'weak') return '苦手な単語はありません';
  return S.settings.scope === 'today' ? '今日の分は完了しました' : '当てはまる単語がありません';
}
function studyOptions() {
  const s = S.settings;
  return { mode: s.mode, scope: s.mode === 'weak' ? 'weak' : s.scope, count: s.count, from: Math.min(s.rangeFrom, s.rangeTo), to: Math.max(s.rangeFrom, s.rangeTo) };
}
const setAnd = (key, num) => async (el) => {
  const v = el.dataset.v ?? el.value;
  await saveSettings({ [key]: num ? Math.max(0, Number(v) || 0) : v });
  render();
};
ACTIONS.mode = setAnd('mode');
ACTIONS.weakFormat = setAnd('weakFormat');
ACTIONS.scope = setAnd('scope');
ACTIONS.chapter = async (el) => { await saveSettings({ chapter: Number(el.value), part: 0 }); render(); };
ACTIONS.part = setAnd('part', true);
ACTIONS.choiceDir = setAnd('choiceDir');
ACTIONS.count = setAnd('count', true);
ACTIONS.rangeFrom = setAnd('rangeFrom', true);
ACTIONS.rangeTo = setAnd('rangeTo', true);
ACTIONS.startStudy = () => startSession(studyOptions());

/* ---------- 出題の開始 ---------- */

function startSession(o, fixedIds) {
  const list = fixedIds ? fixedIds.map((id) => S.words.get(id)).filter(Boolean) : pickWords(wordList(), o, S.settings, todayRecord(), ymd());
  const format = o.mode === 'weak' ? S.settings.weakFormat : o.mode;
  if (!list.length) return toast('出題できる単語がありません。');
  if (format === 'choice' && makeChoices(list[0], wordList(), S.settings.choiceDir).length < 4) return toast('4択には、意味の違う単語が4語以上必要です。');
  ses = { o, items: list.map((w) => ({ id: w.id, fmt: pickFormat(w, format, S.settings.listen) })), i: 0, results: [], ms: 0 };
  // iPhoneは、ボタンを押した瞬間に一度音声を使っておかないと自動再生できない
  if ('speechSynthesis' in window && ses.items.some((x) => x.fmt === 'listen')) speechSynthesis.speak(new SpeechSynthesisUtterance(' '));
  prepare();
  startClock();
  go('session');
}
// 次の問題の準備
function prepare() {
  const item = ses.items[ses.i];
  const w = S.words.get(item.id);
  if (item.fmt === 'listen' && ses.mute) item.fmt = exMatch(w) ? 'ex' : 'card'; // 「今は音を出せない」を押した後
  Object.assign(ses, { format: item.fmt, phase: 'ask', typed: '', hint: 0, asked: 0, last: null, choices: null });
  if (item.fmt === 'cloze') {
    ses.choices = makeCloze(w, wordList());
    if (ses.choices.length < 4) ses.format = item.fmt = 'ex'; // 単語が少なくて選択肢を作れない時
  }
  if (item.fmt === 'choice') ses.choices = makeChoices(w, wordList(), S.settings.choiceDir);
}

/* ---------- 学習時間の計測 ----------
   画面を閉じている間は数えず、1分以上さわらない時は1分までとする */
let clock = null, pendingMs = 0;
function startClock() { clock = Date.now(); }
function tick() {
  if (clock === null) return;
  const ms = Math.min(Math.max(0, Date.now() - clock), 60000);
  clock = Date.now();
  pendingMs += ms;
  if (ses) { ses.ms += ms; if (ses.phase !== 'done') ses.asked += ms; }
}
function takeTime(day) { const d = { ...day, ms: day.ms + pendingMs }; pendingMs = 0; return d; }
async function flushTime() {
  tick();
  if (pendingMs < 500) return;
  const d = takeTime(todayRecord());
  S.days.set(d.date, d);
  await save([{ store: 'days', put: d }]);
}
document.addEventListener('visibilitychange', () => {
  if (clock === null) return;
  if (document.hidden) flushTime(); else clock = Date.now();
});

/* ---------- 学習中の画面 ---------- */

VIEWS.session = () => {
  if (!ses) return `<div class="ask"><h2>学習は終了しています</h2><a class="btn" href="#home">ホームへ戻る</a></div>`;
  const item = ses.items[ses.i], w = S.words.get(item.id);
  const top = `<div class="bar"><button class="close" data-act="quit" aria-label="学習を終える">×</button>
    <div class="track"><i style="width:${(ses.i / ses.items.length) * 100}%"></i></div><span class="sub num">${ses.i + 1} / ${ses.items.length}</span></div>`;
  const again = item.retry ? '<span class="again">もう一度</span>' : '';
  if (ses.phase === 'done') return top + doneHTML(w, item);
  const en = `<p class="en ${w.en.length > 18 ? 'long' : ''}" lang="en">${h(w.en)}</p>`;
  const jp = `<p class="jp">${h(w.ja)}</p>${w.pos ? `<span class="pos">${h(w.pos)}</span>` : ''}`;

  if (['card', 'ex', 'listen', 'speed'].includes(ses.format)) {
    if (ses.phase === 'ask' && ses.format !== 'card') return top + exAskHTML(w, again);
    if (ses.phase === 'ask') {
      return `${top}<div class="ask tap" data-act="flip" id="focus">${again}${en}<p class="sub">タップで意味を表示</p><div class="sound">${speakButton(w.id)}</div></div>
        <div class="under">${ses.undo ? '<button class="text" data-act="undo">直前の判定を取り消す</button>' : ''}</div>
        <button class="btn main" data-act="flip">意味を見る</button>`;
    }
    const late = ses.format === 'speed' && ses.flipMs > speedLimit(w);
    const sec = (ms) => (ms / 1000).toFixed(1);
    return `${top}<div class="grow" style="padding-top:16px">${again}
      ${ses.format === 'speed' ? `<p class="sub num" style="margin-bottom:8px">${sec(ses.flipMs)}秒で回答（目標 ${sec(speedLimit(w))}秒）${late ? '。目標を超えたので、○は選べません' : ''}</p>` : ''}${detailHTML(w, ses.format !== 'card' && !!w.ex)}</div>
      <div class="foot"><div class="grade"><button class="btn" data-act="grade" data-v="no"><b class="ngc">×</b>${ses.format === 'listen' ? '聞き取れない' : 'わからない'}</button>
      <button class="btn" data-act="grade" data-v="slow"><b class="sub">△</b>迷った</button>
      <button class="btn main" data-act="grade" data-v="fast" ${late ? 'disabled' : ''}><b>○</b>すぐ分かった</button></div></div>`;
  }
  if (ses.format === 'cloze') {
    const c = clozeParts(w);
    return `${top}<div class="ask">${again}<p class="exja">${h(w.exJa)}</p>
      <p class="en sentence" lang="en">${h(c.before)}<span class="blank" role="img" aria-label="空所"></span>${h(c.tail)}${h(c.after)}</p></div>
      <div class="choices ${ses.choices.some((x) => x.text.length > 15) ? '' : 'two'}">${ses.choices.map((x) => `<button class="choice en" lang="en" data-act="choose" data-id="${x.id}">${h(x.text)}</button>`).join('')}</div>
      <div class="under"><button class="text" data-act="giveUp">わからない</button></div>`;
  }
  if (ses.format === 'choice') {
    const e = S.settings.choiceDir === 'en';
    return `${top}<div class="ask">${again}${e ? en + speakButton(w.id) : jp}</div>
      <div class="choices">${ses.choices.map((c) => `<button class="choice ${e ? '' : 'en'}" data-act="choose" data-id="${c.id}">${h(c.text)}</button>`).join('')}</div>
      <div class="under"><button class="text" data-act="giveUp">わからない</button></div>`;
  }
  const e = ses.format === 'en2ja';
  const hint = ses.hint ? `<p class="sub">ヒント：<b class="en" style="font-size:20px">${h(w.en.slice(0, ses.hint))}${h(w.en.slice(ses.hint)).replace(/&[#\w]+;|[^\s-]/g, ' _')}</b></p>` : '';
  return `${top}<div class="ask top">${again}${e ? en + speakButton(w.id) : jp + hint}</div>
    <form class="answer" data-act="answer"><input type="text" id="typed" value="${h(ses.typed)}" aria-label="${e ? '意味' : '英単語'}" placeholder="${e ? '意味を入力' : '英単語を入力'}" ${e ? '' : 'lang="en" autocapitalize="off" autocorrect="off" spellcheck="false"'} autocomplete="off" enterkeyhint="done">
      <div class="pair"><button type="button" class="btn" data-act="giveUp">わからない</button><button class="btn main">答え合わせ</button></div></form>
    ${e ? '' : `<div class="under"><button class="text" data-act="hint">ヒントを見る（最初の文字）</button></div>`}`;
};
// 例文を読む・聞く・速読の、答えを見る前の画面
function exAskHTML(w, again) {
  const undo = ses.undo ? '<button class="text" data-act="undo">直前の判定を取り消す</button>' : '';
  if (ses.format === 'listen') {
    return `<div class="ask">${again}<button class="hear" data-act="speak" data-id="${w.id}" data-part="ex" aria-label="もう一度聞く"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg></button>
        <h2>どんな内容か、聞き取ってください</h2><p class="sub">丸いボタンで、もう一度聞けます</p>
        <button class="btn small" data-act="speak" data-id="${w.id}" data-part="slow">ゆっくり聞く</button></div>
      <div class="under">${undo}<button class="text" data-act="mute">今は音を出せない</button></div>
      <button class="btn main" data-act="flip">答えを見る</button>`;
  }
  const speed = ses.format === 'speed';
  return `${speed ? `<div class="timer" aria-hidden="true"><i style="animation-duration:${speedLimit(w)}ms"></i></div>` : ''}
    <div class="ask tap" data-act="flip" id="focus">${again}<p class="en sentence" lang="en">${markWord(w, true)}</p>
      <p class="sub">${speed ? '線がなくなる前に、文の意味をつかむ' : 'マーカーの単語は、この文でどんな意味？'}</p>
      ${speed ? '' : `<div class="sound">${speakButton(w.id, 'ex')}<button class="btn small" data-act="speak" data-id="${w.id}" data-part="slow">ゆっくり聞く</button></div>`}</div>
    <div class="under">${undo}</div>
    <button class="btn main" data-act="flip">意味を見る</button>`;
}
// 音を出せない時は、この学習の残りの「聞く」問題を「読む」に変える
ACTIONS.mute = () => { stopSpeaking(); ses.mute = true; prepare(); render(); };

VIEWS.session.after = () => {
  if (!ses) return;
  const el = $('#typed') || $('#next');
  if (el) el.focus({ preventScroll: true });
  const w = S.words.get(ses.items[ses.i].id);
  const key = `${ses.i}`;
  if (ses.format === 'listen') { // 聞く問題は、設定に関係なく自動で流す
    if (ses.phase === 'ask' && ses.spoken !== key) { ses.spoken = key; speakText(w.ex || w.en); }
    return;
  }
  // 答えが英語の問題では、先に発音すると答えが分かってしまうので解答後に鳴らす
  const showsEn = ses.phase === 'done' || (ses.phase === 'back' && ses.format === 'speed') || (ses.phase === 'ask' && !(['ja2en', 'cloze', 'speed'].includes(ses.format) || (ses.format === 'choice' && S.settings.choiceDir === 'ja')));
  if (S.settings.autoSpeak && showsEn && ses.spoken !== key) {
    ses.spoken = key;
    ['ex', 'cloze', 'speed'].includes(ses.format) ? speakText(w.ex) : speakWord(w);
  }
};

function doneHTML(w, item) {
  const { ok, mine, close } = ses.last;
  const typed = ['en2ja', 'ja2en'].includes(ses.format);
  const last = ses.i + 1 >= ses.items.length;
  const next = item.retry ? '' : `次の復習：${dateText(w.due)}（${dueText(w).replace('復習', '')}）`;
  return `<div class="verdict ${ok ? 'ok' : 'ng'}" role="status"><b aria-hidden="true">${ok ? '○' : '×'}</b><span>${ok ? '正解' : close ? 'おしい' : '不正解'}
      ${mine && !(ok && !typed) ? `<small>${typed ? 'あなたの答え' : '選んだ答え'}：${h(mine)}</small>` : ''}</span></div>
    ${detailHTML(w, ses.format === 'cloze')}
    <p class="sub" style="margin:12px 4px">${next}</p>
    <div class="grow"></div>
    <div class="foot"><div class="under">${typed && mine && !item.retry ? `<button class="text" data-act="override">${ok ? '不正解に変更する' : '正解に変更する'}</button>` : ''}</div>
    <button class="btn main" id="next" data-act="next">${last && !(S.settings.retry && !ok && !item.retry) ? '結果を見る' : '次へ'}</button></div>`;
}

/* ---------- 解答の処理 ---------- */

// ok: 正解か / fast: すぐに分かったか / mine: 入力した答え
async function commit(ok, fast, extra = {}) {
  tick();
  const item = ses.items[ses.i];
  ses.last = { ok, fast, ms: ses.asked, ...extra };
  if (item.retry) { // もう一度の問題は練習用。成績や復習日には数えない
    if (!ok && item.retry < 3) ses.items.push({ id: item.id, fmt: item.fmt, retry: item.retry + 1 });
    await flushTime();
    return true;
  }
  const before = { word: S.words.get(item.id), day: takeTime(todayRecord()), index: ses.i };
  return record(before, ok, fast);
}
async function record(before, ok, fast) {
  const a = { ok, fast, ms: ses.last.ms, mode: ses.format, today: before.day.date, time: Date.now(), intervals: S.settings.intervals };
  const r = applyAnswer(before.word, before.day, a);
  if (!await save([{ store: 'words', put: r.word }, { store: 'days', put: r.day }])) return false;
  S.words.set(r.word.id, r.word);
  S.days.set(r.day.date, r.day);
  ses.undo = before;
  ses.results[before.index] = { id: r.word.id, ok };
  ses.items = ses.items.filter((x) => x.from !== before.index);
  if (!ok && S.settings.retry) ses.items.push({ id: r.word.id, fmt: ses.format, retry: 1, from: before.index });
  return true;
}
let busy = false; // 二度押し防止
async function once(fn) {
  if (busy) return;
  busy = true;
  try { await fn(); } finally { busy = false; }
}
const finishAnswer = (ok, fast, extra) => once(async () => {
  if (!ses || ses.phase === 'done') return;
  if (await commit(ok, fast, extra)) { ses.phase = 'done'; document.activeElement?.blur(); render(); window.scrollTo(0, 0); }
});
const isFast = () => { tick(); return !ses.hint && ses.asked <= FAST_MS[ses.format]; };

ACTIONS.choose = (el) => finishAnswer(el.dataset.id === ses.items[ses.i].id, isFast(), { mine: el.textContent + (ses.format === 'cloze' ? `（${S.words.get(el.dataset.id).ja}）` : '') });
ACTIONS.giveUp = () => finishAnswer(false, false, {});
ACTIONS.answer = () => {
  const mine = $('#typed').value.trim(), w = S.words.get(ses.items[ses.i].id);
  if (!mine) return toast('答えを入力するか、「わからない」を押してください。');
  const ok = ses.format === 'en2ja' ? judgeJa(mine, w.ja) : judgeEn(mine, w.en)
    // althoughとthoughのように、意味がまったく同じ別の単語で答えた時も正解にする
    || wordList().some((x) => normJa(x.ja) === normJa(w.ja) && judgeEn(mine, x.en));
  finishAnswer(ok, isFast(), { mine, close: !ok && ses.format === 'ja2en' && isClose(mine, w.en) });
};
ACTIONS.hint = () => { ses.typed = $('#typed').value; ses.hint = Math.min(ses.hint + 1, 3); render(); };
ACTIONS.flip = () => { tick(); ses.flipMs = ses.asked; ses.phase = 'back'; render(); window.scrollTo(0, 0); };
ACTIONS.grade = (el) => once(async () => {
  if (!ses || ses.phase !== 'back') return;
  const v = el.dataset.v;
  if (await commit(v !== 'no', v === 'fast')) { await advance(); }
});
// 直前の判定をなかったことにして、同じカードに戻る
ACTIONS.undo = () => once(async () => {
  const u = ses.undo;
  if (!u) return;
  const day = { ...u.day, ms: S.days.get(u.day.date).ms };
  if (!await save([{ store: 'words', put: u.word }, { store: 'days', put: day }])) return;
  S.words.set(u.word.id, u.word);
  S.days.set(day.date, day);
  ses.items = ses.items.filter((x) => x.from !== u.index);
  ses.results.length = u.index;
  ses.i = u.index;
  ses.undo = null;
  prepare();
  render();
});
// 採点の変更（同じ意味の別の言い方で答えた時など）
ACTIONS.override = () => once(async () => {
  const u = ses.undo, day = { ...u.day, ms: S.days.get(u.day.date).ms };
  ses.last.ok = !ses.last.ok;
  ses.last.close = false;
  if (await record({ ...u, day }, ses.last.ok, ses.last.fast)) render();
});
ACTIONS.next = () => once(advance);

async function advance() {
  stopSpeaking();
  await flushTime();
  if (ses.items[ses.i].retry) ses.undo = null;
  ses.i++;
  if (ses.i >= ses.items.length) return finish();
  prepare();
  render();
  window.scrollTo(0, 0);
}
ACTIONS.quit = async () => {
  stopSpeaking();
  if (ses && ses.results.length) return finish(); // 1問ごとに保存済みなので、途中でやめても記録は残る
  const closing = ses;
  await flushTime();
  if (ses !== closing) return; // 閉じている間に次の学習が始まっていたら、そちらは閉じない
  ses = null; clock = null;
  go('home');
};
async function finish() {
  await flushTime();
  clock = null;
  lastResult = { o: ses.o, results: ses.results.filter(Boolean), ms: ses.ms };
  ses = null;
  history.replaceState(null, '', '#result'); // 「戻る」で終わった学習に戻らないようにする
  render();
}

/* ---------- 結果 ---------- */

VIEWS.result = () => {
  if (!lastResult) return `<div class="head"><h1>結果</h1></div><div class="empty"><p>表示できる結果がありません。</p></div>`;
  const { results, ms } = lastResult;
  const right = results.filter((r) => r.ok).length;
  const wrong = results.filter((r) => !r.ok).map((r) => S.words.get(r.id)).filter(Boolean);
  const day = todayRecord(), goal = S.settings.goalMin, left = goal - minutes(day.ms);
  const sec = Math.round(ms / 1000);
  return `<div class="head"><h1>学習の結果</h1></div>
  <div class="today"><p class="score num">${right}<small> / ${results.length}問 正解</small></p>
    <dl class="todo num"><div><dt>正答率</dt><dd>${results.length ? Math.round((right / results.length) * 100) : 0}<small>%</small></dd></div>
    <div><dt>学習時間</dt><dd>${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</dd></div>
    <div><dt>連続学習</dt><dd>${streak(S.days, ymd())}<small>日</small></dd></div></dl>
    <div class="track" style="margin-top:20px" aria-hidden="true"><i style="width:${Math.min(100, (day.ms / 60000 / goal) * 100)}%"></i></div>
    <p class="sub">${left > 0 ? `今日の目標まで、あと${left}分` : `今日の目標${goal}分を達成しました`}</p></div>
  ${wrong.length ? `<section><h2>間違えた単語（明日の復習に入りました）</h2><ul class="list">${wrong.map((w) => `<li><a href="#word-${w.id}"><span><span class="en">${h(w.en)}</span><br><span class="ja">${h(w.ja)}</span></span><span class="side">${meter(w)}</span></a></li>`).join('')}</ul></section>` : ''}
  <section class="btns">${wrong.length ? `<button class="btn" data-act="redo">間違えた${wrong.length}語をもう一度</button>` : ''}
    <a class="btn" href="#study">別の学習をする</a></section>
  <div class="dock"><a class="btn main" href="#home">ホームへ戻る</a></div>`;
};
ACTIONS.redo = () => startSession(lastResult.o, lastResult.results.filter((r) => !r.ok).map((r) => r.id));
