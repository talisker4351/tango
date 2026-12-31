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
  <div class="modes">${Object.entries(MODES).map(([k, m]) => `<button data-act="mode" data-v="${k}" aria-pressed="${s.mode === k}"><span class="dot"></span><span><b>${m.name}</b><small>${m.desc}</small></span></button>`).join('')}</div>
  <section class="panel">
    ${weak ? `<div class="setting"><p><b>出題形式</b></p>${pick('weakFormat', Object.entries(MODES).filter(([k]) => k !== 'weak').map(([k, m]) => [k, m.name]), s.weakFormat, '出題形式')}</div>`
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
  ses = { o, format, items: list.map((w) => ({ id: w.id })), i: 0, results: [], ms: 0 };
  prepare();
  startClock();
  go('session');
}
// 次の問題の準備
function prepare() {
  const item = ses.items[ses.i];
  Object.assign(ses, { phase: 'ask', typed: '', hint: 0, asked: 0, last: null, choices: null });
  if (ses.format === 'choice') ses.choices = makeChoices(S.words.get(item.id), wordList(), S.settings.choiceDir);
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

  if (ses.format === 'card') {
    if (ses.phase === 'ask') {
      return `${top}<button class="ask" data-act="flip" id="focus">${again}${en}<span class="sub">タップで意味を表示</span></button>
        <div class="under">${ses.undo ? '<button class="text" data-act="undo">直前の判定を取り消す</button>' : ''}</div>
        <button class="btn main" data-act="flip">意味を見る</button>`;
    }
    return `${top}<div class="grow" style="padding-top:20px">${again}${detailHTML(w)}</div>
      <div class="foot"><div class="grade"><button class="btn" data-act="grade" data-v="no"><b class="ngc">×</b>わからない</button>
      <button class="btn" data-act="grade" data-v="slow"><b class="sub">△</b>迷った</button>
      <button class="btn main" data-act="grade" data-v="fast"><b>○</b>すぐ分かった</button></div></div>`;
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
VIEWS.session.after = () => {
  if (!ses) return;
  const el = $('#typed') || $('#next');
  if (el) el.focus({ preventScroll: true });
  const w = S.words.get(ses.items[ses.i].id);
  // 答えが英語の問題では、先に発音すると答えが分かってしまうので解答後に鳴らす
  const showsEn = ses.phase === 'done' || (ses.phase === 'ask' && !(ses.format === 'ja2en' || (ses.format === 'choice' && S.settings.choiceDir === 'ja')));
  const key = `${ses.i}`;
  if (S.settings.autoSpeak && showsEn && ses.spoken !== key) { ses.spoken = key; speakWord(w); }
};

function doneHTML(w, item) {
  const { ok, mine, close } = ses.last;
  const typed = ses.format !== 'choice';
  const last = ses.i + 1 >= ses.items.length;
  const next = item.retry ? '' : `次の復習：${dateText(w.due)}（${dueText(w).replace('復習', '')}）`;
  return `<div class="verdict ${ok ? 'ok' : 'ng'}" role="status"><b aria-hidden="true">${ok ? '○' : '×'}</b><span>${ok ? '正解' : close ? 'おしい' : '不正解'}
      ${mine && !(ok && !typed) ? `<small>あなたの答え：${h(mine)}</small>` : ''}</span></div>
    ${detailHTML(w)}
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
    if (!ok && item.retry < 3) ses.items.push({ id: item.id, retry: item.retry + 1 });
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
  if (!ok && S.settings.retry) ses.items.push({ id: r.word.id, retry: 1, from: before.index });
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

ACTIONS.choose = (el) => finishAnswer(el.dataset.id === ses.items[ses.i].id, isFast(), { mine: el.textContent });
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
ACTIONS.flip = () => { tick(); ses.phase = 'back'; render(); };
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
  await flushTime();
  if (ses.items[ses.i].retry) ses.undo = null;
  ses.i++;
  if (ses.i >= ses.items.length) return finish();
  prepare();
  render();
  window.scrollTo(0, 0);
}
ACTIONS.quit = async () => {
  if (ses && ses.results.length) return finish(); // 1問ごとに保存済みなので、途中でやめても記録は残る
  await flushTime();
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
