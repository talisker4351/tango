/* ============================================================
   log.js … 学習の記録（日別・週別・月別のグラフ）
   ============================================================ */

const logState = { unit: 'day', metric: 'ms', pick: null };
const METRICS = {
  ms:   { name: '学習時間', max: (b) => b.ms / 60000, unit: '分' },
  qty:  { name: '解答数',   max: (b) => b.answered,   unit: '問' },
  rate: { name: '正答率',   max: (b) => rate(b) || 0, unit: '%' },
};

const md = (s) => { const d = toDate(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
function rangeName(b) {
  if (logState.unit === 'day') return dateText(b.from);
  if (logState.unit === 'week') return `${dateText(b.from)}〜${dateText(b.to)}`;
  const d = toDate(b.from);
  return `${d.getFullYear()}年${d.getMonth() + 1}月`;
}
// 目盛りの上限を、切りのよい数にする
function niceMax(v) {
  for (const n of [5, 10, 20, 30, 40, 60, 80, 100, 150, 200, 300, 400, 600, 800, 1000]) if (v <= n) return n;
  return Math.ceil(v / 1000) * 1000;
}

VIEWS.log = () => {
  const { unit, metric } = logState;
  const list = aggregate(S.days, unit, ymd());
  const pick = logState.pick ?? list.length - 1;
  const b = list[pick], m = METRICS[metric];
  const goal = metric === 'ms' && unit === 'day' ? S.settings.goalMin : 0;
  const max = metric === 'rate' ? 100 : niceMax(Math.max(goal, ...list.map(m.max)));
  const pct = (v) => (v / max) * 100;
  const value = (x) => (metric === 'ms' ? `${minutes(x.ms)}分` : metric === 'qty' ? `${x.answered}問` : rate(x) === null ? '記録なし' : `${rate(x)}%`);
  const label = (x, i) => (unit === 'week' ? md(x.from) : (list.length - 1 - i) % 2 ? '' : unit === 'month' ? `${toDate(x.from).getMonth() + 1}月` : `${toDate(x.from).getDate()}日`);

  return `<div class="head"><h1>記録</h1></div>
  ${seg('unit', [['day', '日別'], ['week', '週別'], ['month', '月別']], unit)}
  <section class="panel" style="margin-top:16px">
    ${seg('metric', Object.entries(METRICS).map(([k, v]) => [k, v.name]), metric)}
    <div class="charthead"><span class="sub">${{ day: goal ? `直近14日間（点線は目標${goal}分）` : '直近14日間', week: '直近8週間', month: '直近12か月' }[unit]}</span>
    ${metric === 'qty' ? '<span class="keys"><span><i class="key" style="background:var(--bar-ok)"></i>正解</span><span><i class="key" style="background:var(--bar-ng)"></i>不正解</span></span>' : ''}</div>
    <div class="chart">
      <div class="grid" style="bottom:100%"><span>${max}${m.unit}</span></div>
      ${goal && goal < max ? `<div class="grid" style="bottom:${pct(goal)}%;border-color:var(--sub)"></div>` : ''}
      ${list.map((x, i) => `<button data-act="pickBar" data-v="${i}" aria-pressed="${i === pick}" aria-label="${rangeName(x)} ${value(x)}">${metric === 'qty'
    ? `${x.wrong ? `<i style="height:${pct(x.wrong)}%;background:var(--bar-ng)"></i>` : ''}${x.right ? `<i style="height:${pct(x.right)}%;background:var(--bar-ok)"></i>` : ''}`
    : m.max(x) ? `<i style="height:${Math.max(1, pct(m.max(x)))}%;background:var(--bar-ok)"></i>` : ''}</button>`).join('')}
    </div>
    <div class="xaxis num" aria-hidden="true">${list.map((x, i) => `<span class="${i === pick ? 'on' : ''}">${label(x, i)}</span>`).join('')}</div>
  </section>
  <section class="panel"><h2>${rangeName(b)}</h2>
    <dl class="facts num">
      <div><dt>学習時間</dt><dd>${timeText(b.ms)}</dd></div>
      <div><dt>正答率</dt><dd>${rate(b) === null ? '—' : `${rate(b)}<small>%</small>`}</dd></div>
      <div><dt>正解</dt><dd>${b.right}<small>問</small></dd></div>
      <div><dt>不正解</dt><dd>${b.wrong}<small>問</small></dd></div>
      <div><dt>学習した単語</dt><dd>${b.words}<small>語</small></dd></div>
      <div><dt>復習した単語</dt><dd>${b.reviewed}<small>語</small></dd></div>
      <div><dt>新しく覚えた単語</dt><dd>${b.learned}<small>語</small></dd></div>
    </dl>
    <p class="sub" style="margin-top:14px">「新しく覚えた」は、その単語に初めて正解した数です。</p></section>
  <section class="panel"><details><summary>表で見る</summary><div class="scroll"><table>
    <thead><tr><th>${{ day: '日', week: '週', month: '月' }[unit]}</th><th>時間</th><th>単語</th><th>正解</th><th>不正解</th><th>正答率</th><th>新規</th><th>復習</th></tr></thead>
    <tbody>${[...list].reverse().map((x) => `<tr><td>${unit === 'month' ? rangeName(x) : md(x.from) + (unit === 'week' ? '〜' : '')}</td><td>${minutes(x.ms)}分</td><td>${x.words}</td><td>${x.right}</td><td>${x.wrong}</td><td>${rate(x) === null ? '—' : rate(x) + '%'}</td><td>${x.learned}</td><td>${x.reviewed}</td></tr>`).join('')}</tbody></table></div></details></section>`;
};
ACTIONS.unit = (el) => { logState.unit = el.dataset.v; logState.pick = null; render(); };
ACTIONS.metric = (el) => { logState.metric = el.dataset.v; render(); };
ACTIONS.pickBar = (el) => { logState.pick = Number(el.dataset.v); render(); };
