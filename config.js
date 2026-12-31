/* ============================================================
   config.js … 設定・バックアップ・復元・削除
   ============================================================ */

VIEWS.config = () => {
  const s = S.settings;
  const sw = (key, label, sub) => `<label class="row"><span>${label}<small>${sub}</small></span><input type="checkbox" data-act="toggle" data-key="${key}" ${s[key] ? 'checked' : ''}></label>`;
  const samples = wordList().filter((w) => w.sample).length;
  return `<div class="head"><h1>設定</h1></div>
  <section class="panel" style="margin-top:0"><h2>学習の目標</h2>
    <div class="setting"><p>1日の学習時間</p>${seg('goalMin', [[10, '10分'], [20, '20分'], [30, '30分']], s.goalMin)}</div>
    <div class="setting"><p>1日に始める新しい単語</p>${seg('newPerDay', [[0, '0'], [5, '5'], [10, '10'], [20, '20'], [30, '30']], s.newPerDay)}</div>
    <div class="setting"><p>1回の問題数</p>${seg('count', [[10, '10'], [20, '20'], [30, '30'], [50, '50']], s.count)}</div></section>
  <section class="panel"><h2>出題と発音</h2>
    ${sw('weakFirst', '苦手な単語を優先する', '間違いが多い単語から先に出します')}
    ${sw('retry', '間違えた単語をもう一度出す', '学習の最後に、正解するまで最大3回')}
    ${sw('listen', '「例文を聞く」問題を出す', '例文トレーニングで、音だけの問題を出します')}
    ${sw('autoSpeak', '自動で発音する', '例文の問題では例文を、単語の問題では単語を読み上げます')}
    <div class="row"><span>発音の種類</span><select data-act="accent" aria-label="発音の種類">${options([['en-US', 'アメリカ'], ['en-GB', 'イギリス'], ['en-AU', 'オーストラリア']], s.accent)}</select></div>
    <div class="row"><span>画面の明るさ</span><select data-act="theme" aria-label="画面の明るさ">${options([['auto', '自動'], ['light', 'ライト'], ['dark', 'ダーク']], s.theme)}</select></div></section>
  <section class="panel"><h2>復習の間隔</h2>
    <form data-act="saveIntervals"><label class="field"><span>何日後に復習するか（カンマ区切り）</span><input type="text" name="v" inputmode="numeric" value="${s.intervals.join(', ')}"></label>
    <button class="btn">間隔を保存する</button></form>
    <details style="margin-top:8px"><summary>復習と習得度の決まり</summary><div class="sub" style="display:grid;gap:8px">
      <p>例文トレーニングは、復習が進むごとに出し方が変わります。初回は「読む」、1回目の復習は「穴うめ」、2回目は「聞く」、3回目は「速読」、その後は3つを順に出します。間違えると前の形に戻ります。</p>
      <p>正解するたびに、次の復習が${s.intervals.join('日後 → ')}日後へと延びます。間隔が延びるのは、復習日が来てから正解した時だけです。</p>
      <p>間違えた単語は必ず翌日の復習に入り、その後の間隔も2段階短くなります。</p>
      <p>習得度は、正解すると上がり、間違えると下がります。すぐに答えられた時だけ4以上になり、5は最も長い間隔まで進んだ単語だけです。習得度4以上を「習得済み」と数えます。</p></div></details></section>
  <section class="panel"><h2>データ</h2><div class="btns">
    <a class="btn main" href="#backup">バックアップと復元</a>
    <a class="btn" href="#import">CSVを取り込む</a>
    ${PREVIEW ? '' : '<button class="btn" data-act="exportCSV">CSVを書き出す</button>'}
    ${samples ? `<button class="btn" data-act="dropSamples">サンプル単語${samples}語を削除する</button>` : ''}
    <button class="btn danger" data-act="wipe">すべてのデータを削除する</button></div></section>`;
};

ACTIONS.goalMin = setAnd('goalMin', true);
ACTIONS.newPerDay = setAnd('newPerDay', true);
ACTIONS.accent = setAnd('accent');
ACTIONS.toggle = (el) => saveSettings({ [el.dataset.key]: el.checked });
ACTIONS.theme = async (el) => {
  await saveSettings({ theme: el.value });
  if (el.value === 'auto') delete document.documentElement.dataset.theme; else applyTheme();
};
ACTIONS.saveIntervals = async (form) => {
  const list = form.v.value.normalize('NFKC').split(/[,、\s]+/).filter(Boolean).map(Number);
  if (!validIntervals(list)) return toast('1〜365の数字を、小さい順に10個まで入力してください。', 4000);
  if (await saveSettings({ intervals: list })) { render(); toast('復習の間隔を保存しました'); }
};

/* ---------- バックアップと復元 ---------- */

VIEWS.backup = () => `<a class="back" href="#config">設定</a><div class="head"><h1>バックアップと復元</h1></div>
  <section class="panel" style="margin-top:0"><h2>バックアップを保存する</h2>
    <p class="sub" style="margin-bottom:14px">単語・学習記録・設定をすべて1つのファイルにします。「"ファイル"に保存」でiCloud Driveを選ぶと、機種変更の時も安心です。<br>最後の保存：${S.settings.lastBackup ? dateText(S.settings.lastBackup) : 'まだありません'}</p>
    <div class="btns">${PREVIEW ? '' : `<button class="btn main" data-act="exportJSON">ファイルに保存する</button>`}
    <button class="btn" data-act="copyJSON">文字としてコピーする</button></div></section>
  <section class="panel"><h2>復元する</h2>
    <p class="sub" style="margin-bottom:14px">今のデータは、バックアップの内容に置き換わります。</p>
    <div class="btn file">バックアップファイルを選ぶ<input type="file" data-act="restoreFile" accept=".json,application/json,text/plain" aria-label="バックアップファイルを選ぶ"></div>
    <details><summary>コピーした文字から復元する</summary><form data-act="restorePaste"><textarea aria-label="コピーしたバックアップの文字" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea><button class="btn" style="margin-top:10px">この内容で復元する</button></form></details></section>
  <section class="panel"><h2>自動バックアップ</h2>
    <p class="sub">1日1回と、取り込みや復元の前に、このiPhoneの中へ自動で残します（新しい順に5つ）。アプリを消すと一緒に消えるため、上のファイル保存も使ってください。</p>
    <div id="snaps"></div></section>`;
VIEWS.backup.after = async () => {
  const list = (await Store.all('snaps')).sort((a, b) => b.at - a.at);
  const box = $('#snaps');
  if (!box) return;
  box.innerHTML = list.length ? list.map((s) => { const d = new Date(s.at); return `<div class="row"><span class="num">${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}<small>${h(s.reason)}・${s.count}語</small></span><button class="btn small" data-act="restoreSnap" data-at="${s.at}">戻す</button></div>`; }).join('') : '<p style="margin-top:12px">まだありません。</p>';
};

/* ファイルを渡す。iPhoneでは共有画面（"ファイル"に保存）が開く。
   保存をやめた時は false を返す */
async function giveFile(name, text, type) {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
ACTIONS.exportJSON = async () => {
  if (!await giveFile(`tango-backup-${ymd()}.json`, JSON.stringify(backupData()), 'application/json')) return;
  await saveSettings({ lastBackup: ymd() });
  toast('バックアップを書き出しました');
  render();
};
ACTIONS.copyJSON = async () => {
  try { await navigator.clipboard.writeText(JSON.stringify(backupData())); toast('コピーしました。メモなどに貼り付けて保存してください。', 4000); }
  catch { toast('コピーできませんでした。ファイルへの保存を使ってください。', 4000); }
};
ACTIONS.exportCSV = () => (S.words.size ? giveFile(`tango-words-${ymd()}.csv`, wordsToCSV(wordList()), 'text/csv') : toast('書き出す単語がありません。'));

async function restore(data, reason) {
  const ok = await ask({ title: 'このバックアップに戻しますか？', body: `単語 ${data.words.length}語、学習記録 ${data.days.length}日分\n今のデータ（${S.words.size}語）と置き換わります。今の状態は自動バックアップに残します。`, yes: '復元する' });
  if (!ok) return;
  await takeSnapshot(reason);
  if (await replaceAll(data)) { toast(`${data.words.length}語を復元しました`); go('home'); }
}
function tryRestore(text) {
  let data;
  try { data = readBackup(text); } catch (e) { return toast(e.message, 4000); }
  return restore(data, '復元の前');
}
ACTIONS.restoreFile = async (el) => { const f = el.files[0]; el.value = ''; if (f) tryRestore(await f.text()); };
ACTIONS.restorePaste = (form) => tryRestore(form.querySelector('textarea').value);
ACTIONS.restoreSnap = async (el) => {
  const s = (await Store.all('snaps')).find((x) => x.at === Number(el.dataset.at));
  if (s) tryRestore(JSON.stringify(s.data));
};

/* ---------- 削除 ---------- */

ACTIONS.dropSamples = async () => {
  const list = wordList().filter((w) => w.sample);
  if (!await ask({ title: `サンプル単語${list.length}語を削除しますか？`, body: 'ご自身で登録した単語は残ります。', yes: '削除する', danger: true })) return;
  if (await save(list.map((w) => ({ store: 'words', del: w.id })))) { list.forEach((w) => S.words.delete(w.id)); toast('サンプル単語を削除しました'); render(); }
};
ACTIONS.wipe = async () => {
  if (!await ask({ title: 'すべてのデータを削除しますか？', body: `単語${S.words.size}語と学習記録をすべて消します。直前の状態は、自動バックアップから戻せます。`, yes: 'すべて削除する', danger: true })) return;
  await takeSnapshot('全削除の前');
  if (await replaceAll({ words: [], days: [], settings: { ...DEFAULT_SETTINGS, theme: S.settings.theme } })) { toast('すべて削除しました'); go('home'); }
};
