/* ============================================================
   words.js … 単語帳（一覧・検索・詳細・編集・CSV取り込み）
   ============================================================ */

const FILTERS = [
  ['all', 'すべて'], ['weak', '苦手'], ['due', '今日までに復習'], ['due7', '7日以内に復習'], ['new', '未学習'],
  ['1', '習得度1'], ['2', '習得度2'], ['3', '習得度3'], ['4', '習得度4'], ['5', '習得度5'],
];
const find = { q: '', filter: 'all', sort: 'no', chapter: 0, limit: 80 };

function findWords() {
  const today = ymd(), week = addDays(today, 7), q = find.q.normalize('NFKC').trim().toLowerCase();
  const qj = normJa(q);
  let list = wordList();
  if (q) {
    if (/^\d+$/.test(q)) list = list.filter((w) => w.no === Number(q));
    else list = list.filter((w) => w.en.toLowerCase().includes(q) || (normEn(q) && normEn(w.en).includes(normEn(q))) || (qj && normJa(w.ja).includes(qj)));
  }
  list = list.filter((w) => inChapter(w, find.chapter));
  const f = find.filter;
  if (f === 'weak') list = list.filter(isWeak);
  else if (f === 'due') list = list.filter((w) => isDue(w, today));
  else if (f === 'due7') list = list.filter((w) => w.due && w.due <= week);
  else if (f === 'new') list = list.filter(isNew);
  else if (f !== 'all') list = list.filter((w) => !isNew(w) && w.level === Number(f));
  const sorts = {
    no: byNo,
    abc: (a, b) => a.en.localeCompare(b.en),
    due: (a, b) => (a.due || '9').localeCompare(b.due || '9') || byNo(a, b),
    wrong: (a, b) => b.wrong - a.wrong || byNo(a, b),
  };
  return list.sort(sorts[find.sort]);
}

VIEWS.words = () => `
  <div class="head"><h1>単語帳</h1><div class="actions"><a class="btn small" href="#import">取り込む</a><a class="btn small" href="#new">追加</a></div></div>
  <input type="search" id="q" value="${h(find.q)}" data-live="search" placeholder="英単語・意味・番号で検索" aria-label="単語を検索" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search">
  <select data-act="findChapter" aria-label="章で絞り込む" style="margin-top:10px">${chapterOptions(find.chapter, 'すべての章')}</select>
  <div class="chips" role="group" aria-label="絞り込み">${FILTERS.map(([v, t]) => `<button data-act="filter" data-v="${v}" aria-pressed="${v === find.filter}">${t}</button>`).join('')}</div>
  <div id="found">${foundHTML()}</div>`;
VIEWS.words.after = () => {
  const chip = $('.chips [aria-pressed=true]');
  if (chip) chip.parentNode.scrollLeft = chip.offsetLeft - 60;
};

function foundHTML() {
  if (!S.words.size) return `<div class="empty"><h2>まだ単語がありません</h2><p class="sub">上の「取り込む」か「追加」から登録できます。</p></div>`;
  const list = findWords();
  return `<div class="listhead"><span class="sub num">${list.length.toLocaleString()}語</span>
    <select data-act="sort" aria-label="並び順">${options([['no', '番号順'], ['abc', 'ABC順'], ['due', '復習日が近い順'], ['wrong', '間違いが多い順']], find.sort)}</select></div>
  ${list.length ? `<ul class="list">${list.slice(0, find.limit).map((w) => `<li><a href="#word-${w.id}">
      <span><span class="en">${w.no === null ? '' : `<span class="no">${noText(w)}</span>`}${h(w.en)}</span><br><span class="ja">${h(w.ja)}</span></span>
      <span class="side">${meter(w)}<br>${dueText(w)}</span></a></li>`).join('')}</ul>
      ${list.length > find.limit ? `<button class="btn" style="margin-top:12px" data-act="more">さらに表示する</button>` : ''}`
    : `<div class="empty"><h2>見つかりませんでした</h2><p class="sub">検索の言葉か、絞り込みを変えてください。</p></div>`}`;
}
ACTIONS.search = (el) => { find.q = el.value; find.limit = 80; $('#found').innerHTML = foundHTML(); };
ACTIONS.filter = (el) => { find.filter = el.dataset.v; find.limit = 80; render(); };
ACTIONS.findChapter = (el) => { find.chapter = Number(el.value); find.limit = 80; render(); };
ACTIONS.sort = (el) => { find.sort = el.value; $('#found').innerHTML = foundHTML(); };
ACTIONS.more = () => { find.limit += 200; $('#found').innerHTML = foundHTML(); };

/* ---------- 1語の詳細 ---------- */

const missing = () => `<a class="back" href="#words">単語帳</a><div class="empty"><h2>この単語は見つかりません</h2></div>`;

VIEWS.word = (id) => {
  const w = S.words.get(id);
  if (!w) return missing();
  const n = w.right + w.wrong;
  return `<a class="back" href="#words">単語帳</a>
  ${detailHTML(w)}
  ${chapterOf(w) ? `<p class="sub" style="margin:10px 4px 0">${chapterOf(w).group}　${chapterOf(w).name}</p>` : ''}
  <section class="panel"><h2>習得度</h2>
    <div class="levels">${[1, 2, 3, 4, 5].map((l) => `<button data-act="setLevel" data-id="${id}" data-v="${l}" aria-pressed="${!isNew(w) && w.level === l}"><span class="key" style="background:var(--l${l})"></span>${l}　${LEVELS[l]}</button>`).join('')}</div>
    <p class="sub" style="margin-top:8px">解答に応じて自動で変わります。タップで直接変更もできます。</p></section>
  <section class="panel"><h2>学習の記録</h2>
    <dl class="facts num">
      <div><dt>次回復習日</dt><dd>${w.due ? `${dateText(w.due)}` : '未学習'}</dd></div>
      <div><dt>正答率</dt><dd>${n ? `${Math.round((w.right / n) * 100)}<small>%</small>` : '—'}</dd></div>
      <div><dt>正解</dt><dd>${w.right}<small>回</small></dd></div>
      <div><dt>不正解</dt><dd>${w.wrong}<small>回</small></dd></div>
    </dl>
    ${w.log.length ? `<ul class="hist num" style="margin-top:16px">${[...w.log].reverse().slice(0, 10).map((l) => { const d = new Date(l.t); return `<li><span class="${l.ok ? 'okc' : 'ngc'}">${l.ok ? '○' : '×'}</span><span>${MODES[l.mode].name}</span><span class="sub">${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}</span></li>`; }).join('')}</ul>` : ''}</section>
  <section class="btns"><a class="btn" href="#edit-${id}">編集する</a>
    <button class="btn danger" data-act="removeWord" data-id="${id}">この単語を削除する</button></section>`;
};

// 単語・意味・例文のかたまり（詳細画面と、解答後の画面で共通）
// exFirst: 例文で学ぶ時は、例文を一番上に大きく出す
function detailHTML(w, exFirst = false) {
  const ex = w.ex ? `<div class="ex top ${exFirst ? 'first' : ''}"><div><p class="en" lang="en">${markWord(w, exFirst)}</p>${w.exJa ? `<p class="${exFirst ? 'exja' : 'sub'}">${h(w.exJa)}</p>` : ''}</div>${speakButton(w.id, 'ex')}</div>` : '';
  return `<div class="detail">${exFirst ? ex : ''}<div class="top"><div>
      <h1 class="en word">${exFirst ? h(w.en) : `<span class="stroke">${h(w.en)}</span>`}</h1>
      <p class="sub">${w.no === null ? '' : `No.${noText(w)}　`}${w.ipa ? `/${h(w.ipa)}/` : ''}</p></div>${speakButton(w.id)}</div>
    <p class="mean">${w.pos ? `<span class="pos">${h(w.pos)}</span>` : ''}${h(w.ja)}</p>
    ${exFirst ? '' : ex}${noteHTML(w)}</div>`;
}
// 解説。「【類】〜」のように書いた行は、見出しを小さな札にして表示する
function noteHTML(w) {
  if (!w.note) return '';
  return `<ul class="notes">${w.note.split('\n').filter(Boolean).map((line) => {
    const m = line.match(/^【(.+?)】(.*)$/);
    return m ? `<li><span class="tag">${h(m[1])}</span><span>${h(m[2])}</span></li>` : `<li><span>${h(line)}</span></li>`;
  }).join('')}</ul>`;
}
// 例文の中の見出し語を目立たせる（stroke: 蛍光マーカーを引く。なければ太字）
function markWord(w, stroke) {
  const m = exMatch(w);
  if (!m) return h(w.ex);
  return `${h(w.ex.slice(0, m.index))}<b${stroke ? ' class="stroke"' : ''}>${h(m.text)}</b>${h(w.ex.slice(m.index + m.text.length))}`;
}

ACTIONS.setLevel = async (el) => {
  const w = { ...S.words.get(el.dataset.id), level: Number(el.dataset.v) };
  if (isNew(w)) { w.first = w.last = ymd(); w.due = addDays(ymd(), 1); } // 未学習なら明日の復習に入れる
  if (await save([{ store: 'words', put: w }])) { S.words.set(w.id, w); render(); toast('習得度を変更しました'); }
};
ACTIONS.removeWord = async (el) => {
  const w = S.words.get(el.dataset.id);
  if (!await ask({ title: `「${w.en}」を削除しますか？`, body: 'この単語の学習記録も消えます。', yes: '削除する', danger: true })) return;
  if (await save([{ store: 'words', del: w.id }])) { S.words.delete(w.id); toast('削除しました'); go('words'); }
};

/* ---------- 追加・編集 ---------- */

let formChapter = null; // 続けて追加する時に、前回選んだ章を覚えておく

function formHTML(w) {
  const f = (name, label, value, attrs = '') => `<label class="field"><span>${label}</span><input name="${name}" value="${h(value)}" autocomplete="off" ${attrs}></label>`;
  const en = 'type="text" lang="en" autocapitalize="off" autocorrect="off" spellcheck="false"';
  return `<form class="panel" data-act="saveWord" data-id="${w.id || ''}" novalidate>
    ${f('en', '英単語（必須）', w.en, en)}
    ${f('ja', '意味（必須）', w.ja, 'type="text" placeholder="例：提出する、出す"')}
    ${f('no', '番号', w.no ?? '', 'type="text" inputmode="numeric" placeholder="空なら自動で付けます"')}
    <label class="field"><span>章</span><select name="chapter">${chapterOptions(w.id ? chapterOf(w)?.id || 0 : formChapter ?? S.settings.chapter, '本編（番号でレベルが決まります）')}</select></label>
    ${f('pos', '品詞', w.pos, 'type="text" placeholder="例：動"')}
    <label class="field"><span>英語の例文</span><textarea name="ex" lang="en" autocapitalize="sentences">${h(w.ex)}</textarea></label>
    <label class="field"><span>例文の訳</span><textarea name="exJa">${h(w.exJa)}</textarea></label>
    ${f('ipa', '発音記号', w.ipa, en)}
    <label class="field"><span>解説</span><textarea name="note" rows="5" placeholder="1行に1つずつ。例：【類】fix(修理する)">${h(w.note)}</textarea></label>
    ${f('audio', '音声のURL', w.audio, 'type="url" placeholder="空ならiPhoneの読み上げを使います"')}
    <p class="ngc" id="formError" role="alert" style="margin-bottom:12px"></p>
    <button class="btn main">${w.id ? '変更を保存する' : 'この単語を追加する'}</button></form>`;
}
VIEWS.new = () => `<a class="back" href="#words">単語帳</a><div class="head"><h1>単語を追加</h1></div>${formHTML(newWord({ id: '' }))}`;
VIEWS.edit = (id) => {
  const w = S.words.get(id);
  return w ? `<a class="back" href="#word-${id}">戻る</a><div class="head"><h1>単語を編集</h1></div>${formHTML(w)}` : missing();
};
ACTIONS.saveWord = async (form) => {
  const v = Object.fromEntries([...new FormData(form)].map(([k, x]) => [k, x.trim()]));
  const old = S.words.get(form.dataset.id);
  const others = wordList().filter((w) => w !== old);
  const fail = (t) => { $('#formError').textContent = t; };
  if (!/[a-z]/i.test(v.en)) return fail('英単語を入力してください。');
  if (!v.ja) return fail('意味を入力してください。');
  if (v.no && toNo(v.no) === null) return fail('番号は数字で入力してください。');
  if (v.audio && !cleanAudio(v.audio)) return fail('音声のURLは https:// から始まるものを入力してください。');
  const chapter = Number(v.chapter) || 0;
  delete v.chapter;
  v.ch = isExtra(chapter) ? chapter : 0;
  const same = findSame(v, others);
  if (same) return fail(`「${same.en}」はすでに登録されています（${same.no === null ? same.ja : 'No.' + noText(same)}）。`);
  let no = toNo(v.no);
  const used = no !== null && others.find((w) => w.no === no && (w.ch || 0) === v.ch);
  if (used) return fail(`番号${no}は「${used.en}」が使っています。`);
  if (no === null) {
    const plan = planImport([{ ...v, no: null }], others, false, chapter);
    if (plan.overflow) return fail('このレベルの番号はすべて使われています。番号を直接入力してください。');
    no = plan.add[0].no;
  }
  if (!old) formChapter = chapter;
  const w = { ...(old || newWord({})), ...v, no, ipa: v.ipa.replace(/^[/[]|[/\]]$/g, '') };
  if (!await save([{ store: 'words', put: w }])) return;
  S.words.set(w.id, w);
  if (old) { toast('変更を保存しました'); go('word-' + w.id); } else { toast(`「${w.en}」を追加しました`); render(); $('[name=en]').focus(); }
};

/* ---------- CSV・表の取り込み ---------- */

let draft = null; // 取り込む前の確認用データ

VIEWS.import = () => {
  const samples = wordList().filter((w) => w.sample);
  return `<a class="back" href="#words">単語帳</a><div class="head"><h1>単語を取り込む</h1></div>
  <div class="panel">
    <div class="btn main file">CSVファイルを選ぶ<input type="file" data-act="readFile" accept=".csv,.tsv,.txt,text/csv,text/plain,text/comma-separated-values" aria-label="CSVファイルを選ぶ"></div>
    <form data-act="readPaste" style="margin-top:20px">
      <label class="field"><span>または、表をコピーして貼り付け</span><textarea id="paste" placeholder="番号,英単語,品詞,意味,例文,例文訳,発音記号" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea></label>
      <button class="btn">貼り付けた内容を確認する</button></form>
  </div>
  <div id="draft">${draft ? draftHTML(samples) : `
  <section><h2>表の作り方</h2><p>1行に1語ずつ書きます。必要なのは「英単語」と「意味」だけです。NumbersやGoogleスプレッドシートの表は、そのままコピーして貼り付けられます。</p>
    <p style="margin-top:8px">本編は番号でレベルが決まります（${CHAPTERS.filter((c) => c.from).map((c) => `${c.short}：${c.from}〜${c.to}`).join('、')}）。SupplementとColumnは、章ごとに分けて貼り付け、次の画面で章を選びます。</p>
    <pre>番号,英単語,品詞,意味,例文,例文訳,発音記号
1,invoice,名,請求書,The invoice arrived.,請求書が届いた。,ˈɪnvɔɪs
2,submit,動,提出する,,,</pre></section>`}</div>`;
};

function draftHTML(samples) {
  const { items, errors } = draft;
  const base = wordList().filter((w) => !(draft.dropSamples && w.sample));
  const plan = draft.plan = planImport(items, base, draft.overwrite, draft.chapter);
  const n = plan.add.length + plan.update.length;
  const row = (label, sub, act, on) => `<label class="row"><span>${label}<small>${sub}</small></span><input type="checkbox" data-act="${act}" ${on ? 'checked' : ''}></label>`;
  return `<section class="panel"><h2>取り込む内容の確認</h2>
    <dl class="facts num">
      <div><dt>新しく追加</dt><dd>${plan.add.length}<small>語</small></dd></div>
      ${draft.overwrite ? `<div><dt>上書き</dt><dd>${plan.update.length}<small>語</small></dd></div>` : ''}
      <div><dt>重複のため除外</dt><dd>${plan.skipped}<small>語</small></dd></div>
      <div><dt>読み取れない行</dt><dd>${errors.length}<small>行</small></dd></div>
    </dl>
    ${errors.length ? `<details><summary>読み取れない行を見る</summary><ul class="sub">${errors.slice(0, 30).map((e) => `<li>${h(e)}</li>`).join('')}</ul></details>` : ''}
    ${plan.renumbered ? `<p class="sub" style="margin-top:10px">番号が他の単語と重なっている${plan.renumbered}語には、新しい番号を付けます。</p>` : ''}
    <label class="field" style="margin:16px 0 0"><span>入れる章</span><select data-act="draftChapter">${chapterOptions(draft.chapter, '本編（番号でレベルが決まります）')}</select></label>
    ${chapterById(draft.chapter)?.from && items.some((i) => i.no !== null) ? '<p class="sub" style="margin-top:6px">番号がある単語は、その番号のレベルに入ります。</p>' : ''}
    ${items.some((i) => i.chapter) ? '<p class="sub" style="margin-top:6px">表に「章」が書いてある単語は、その章に入ります。</p>' : ''}
    ${plan.overflow ? `<p class="ngc" style="margin-top:10px">選んだレベルの番号が足りないため、${plan.overflow}語は最後の番号の続きに入ります。</p>` : ''}
    <div style="margin:14px 0 6px">
      ${row('登録済みの単語を上書きする', '学習の記録は残し、意味・例文・解説だけを新しくします', 'toggleOverwrite', draft.overwrite)}
      ${samples.length ? row(`サンプル単語${samples.length}語を消してから取り込む`, 'サンプルの学習記録も消えます', 'toggleSamples', draft.dropSamples) : ''}
    </div>
    ${plan.add.length ? `<p class="sub">追加する単語の先頭${Math.min(5, plan.add.length)}語</p><ul class="list" style="margin:4px -16px 14px">${plan.add.slice(0, 5).map((w) => `<li><div class="item"><span><span class="en"><span class="no">${noText(w)}</span>${h(w.en)}</span><br><span class="ja">${h(w.pos ? `［${w.pos}］` : '')}${h(w.ja)}</span></span></div></li>`).join('')}</ul>` : ''}
    <button class="btn main" data-act="doImport" ${n ? '' : 'disabled'}>${n ? `${n}語を取り込む` : '取り込める単語がありません'}</button></section>`;
}
function openDraft(text) {
  const { items, errors } = readWords(text);
  if (!items.length && !errors.length) return toast('中身が空のようです。表の内容を確認してください。');
  draft = { items: items.slice(0, 20000), errors, overwrite: false, chapter: items.every((i) => i.no !== null) ? 0 : S.settings.chapter, dropSamples: wordList().some((w) => w.sample) };
  // すべて登録済みの単語なら、解説などを足すための取り込みと考えて上書きを選んでおく
  const trial = planImport(draft.items, wordList().filter((w) => !w.sample), false, draft.chapter);
  draft.overwrite = !trial.add.length && trial.skipped > 0;
  refreshDraft();
  $('#draft').scrollIntoView({ behavior: 'smooth' });
}
const refreshDraft = () => { $('#draft').innerHTML = draftHTML(wordList().filter((w) => w.sample)); };
ACTIONS.draftChapter = (el) => { draft.chapter = Number(el.value); refreshDraft(); };
ACTIONS.toggleOverwrite = (el) => { draft.overwrite = el.checked; refreshDraft(); };
ACTIONS.toggleSamples = (el) => { draft.dropSamples = el.checked; refreshDraft(); };
ACTIONS.readPaste = () => openDraft($('#paste').value);
ACTIONS.readFile = async (el) => {
  const file = el.files[0];
  el.value = '';
  if (!file) return;
  if (file.size > 20e6) return toast('ファイルが大きすぎます（20MBまで）。');
  openDraft(decodeText(await file.arrayBuffer()));
};
// 文字コードを自動で判別（Excelで作ったCSVはShift_JISのことが多い）
function decodeText(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('shift_jis').decode(buf); }
}
ACTIONS.doImport = async (el) => {
  el.disabled = true;
  const { plan, dropSamples } = draft;
  await takeSnapshot('取り込みの前');
  const drop = dropSamples ? wordList().filter((w) => w.sample) : [];
  const puts = [...plan.add, ...plan.update];
  if (!await save([...drop.map((w) => ({ store: 'words', del: w.id })), ...puts.map((w) => ({ store: 'words', put: w }))])) { el.disabled = false; return; }
  drop.forEach((w) => S.words.delete(w.id));
  puts.forEach((w) => S.words.set(w.id, w));
  draft = null;
  toast(`${puts.length}語を取り込みました`);
  go('words');
};
