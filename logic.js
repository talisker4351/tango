/* ============================================================
   logic.js … 学習の「ルール」だけを集めたファイル
   画面には一切さわらない計算だけなので、ここを直せば
   復習間隔・習得度・採点の決まりを変えられます。
   ============================================================ */

// 習得度の名前
const LEVELS = {
  1: '全く覚えていない',
  2: '見たことがある',
  3: '時間がかかる',
  4: 'すぐに分かる',
  5: '完全に定着',
};

/* 章の一覧（本のもくじと同じ並び）
   ・本編は、単語番号の範囲（from〜to）でレベルが決まる
   ・SupplementとColumnは番号を別に数えるので、単語の ch に章の id を記録する */
const CHAPTERS = [
  { id: 1,  group: '本編', name: '600点レベル', short: '600点', sub: '助走の400語', from: 1,   to: 400 },
  { id: 2,  group: '本編', name: '730点レベル', short: '730点', sub: '加速の300語', from: 401, to: 700 },
  { id: 3,  group: '本編', name: '860点レベル', short: '860点', sub: '飛躍の200語', from: 701, to: 900 },
  { id: 4,  group: '本編', name: '990点レベル', short: '990点', sub: '頂点の100語', from: 901, to: 1000 },
  { id: 11, group: 'Supplement', name: '設問文・選択肢の表現', short: 'S1' },
  { id: 12, group: 'Supplement', name: 'パート1 重要語150',    short: 'S2' },
  { id: 13, group: 'Supplement', name: '部署・職業・学問名',   short: 'S3' },
  { id: 14, group: 'Supplement', name: '前置詞・接続詞・接続副詞', short: 'S4' },
  { id: 15, group: 'Supplement', name: 'カタカナ英語',         short: 'S5' },
  { id: 16, group: 'Supplement', name: '多義語',               short: 'S6' },
  { id: 17, group: 'Supplement', name: '定型表現',             short: 'S7' },
  { id: 21, group: 'Column', name: 'パート1まとめ単語',        short: 'C1' },
  { id: 22, group: 'Column', name: '注意すべき日常単語',       short: 'C2' },
];
const PART = 100; // 本編は100語ずつに区切って学習できる
const chapterById = (id) => CHAPTERS.find((c) => c.id === Number(id));
const isExtra = (id) => !!chapterById(id) && !chapterById(id).from; // SupplementかColumnか
const partCount = (id) => (chapterById(id)?.from ? Math.ceil((chapterById(id).to - chapterById(id).from + 1) / PART) : 1);

// 単語がその章に入るか（id が 0 の時は「すべて」。part は100語ごとの区切りで、0なら章全体）
function inChapter(w, id, part = 0) {
  const c = chapterById(id);
  if (!c) return true;
  if (!c.from) return w.ch === c.id;
  if (w.ch || w.no === null || w.no < c.from || w.no > c.to) return false;
  return !part || Math.floor((w.no - c.from) / PART) + 1 === part;
}
const chapterOf = (w) => CHAPTERS.find((c) => inChapter(w, c.id));
// 画面に出す番号（Supplementは「S2-15」のように章の記号を付ける）
const noText = (w) => (w.no === null ? '' : w.ch ? `${chapterById(w.ch).short}-${w.no}` : String(w.no));
// CSVの「章」の列を読み取る（S2、Supplement 2、カタカナ英語、600点 など）
function readChapter(text) {
  const s = String(text || '').normalize('NFKC').toLowerCase().replace(/[\s・_-]/g, '');
  if (!s) return 0;
  const m = s.match(/^(s|supplement|c|column)(\d)/);
  const c = m ? CHAPTERS.find((x) => x.short.toLowerCase() === m[1][0] + m[2])
    : CHAPTERS.find((x) => [x.name, x.short].some((n) => n.toLowerCase().replace(/[\s・]/g, '') === s) || (x.from && s.startsWith(x.short.slice(0, 3))));
  return c ? c.id : 0;
}

// 学習モードの名前と説明（group は学習画面での分類。group のないものは一覧に出さない）
const MODES = {
  train:  { group: '例文で学ぶ', name: '例文トレーニング', desc: '復習のたびに「読む→穴うめ→聞く→速読」と進む' },
  ex:     { group: '例文で学ぶ', name: '例文を読む',       desc: '文の中で、マーカーの単語の意味を答える' },
  cloze:  { group: '例文で学ぶ', name: '例文の穴うめ',     desc: 'パート5のように、空所に入る単語を選ぶ' },
  listen: { group: '例文で学ぶ', name: '例文を聞く',       desc: '文字を見ずに、音だけで意味をつかむ' },
  speed:  { name: '例文の速読' }, // 例文トレーニングの中だけで出る
  card:   { group: '単語だけで確認', name: 'フラッシュカード', desc: 'タップで意味を表示し、自分で判定' },
  choice: { group: '単語だけで確認', name: '4択問題',         desc: '4つの選択肢から正解を選ぶ' },
  en2ja:  { group: '単語だけで確認', name: '英語から日本語',   desc: '意味を日本語で入力' },
  ja2en:  { group: '単語だけで確認', name: '日本語から英語',   desc: 'つづりを英語で入力' },
  weak:   { group: '苦手をなくす', name: '苦手単語集中',     desc: '間違えた回数が多い順に出題' },
};

// 初期設定（設定画面から変更できるもの）
const DEFAULT_SETTINGS = {
  ver: 2,                         // 設定の版（2から例文中心の学習が標準）
  goalMin: 20,                    // 1日の学習目標（分）
  count: 20,                      // 1回の問題数
  newPerDay: 10,                  // 1日に始める新しい単語の数
  intervals: [1, 3, 7, 14, 30],   // 復習間隔（日）
  weakFirst: true,                // 苦手な単語を先に出す
  retry: true,                    // 間違えた単語を最後にもう一度出す
  autoSpeak: false,               // 単語を自動で発音
  accent: 'en-US',                // 発音の種類
  theme: 'auto',                  // 画面の明るさ
  listen: true,                   // 例文トレーニングで「聞く」問題を出す
  mode: 'train',                  // 前回使ったモード
  scope: 'today',                 // 前回の出題範囲
  weakFormat: 'cloze',            // 苦手単語集中の出題形式
  choiceDir: 'en',                // 4択の向き（en=英語を見て意味を選ぶ）
  chapter: 0,                     // 学習する章（0=すべて、それ以外はCHAPTERSのid）
  part: 0,                        // 100語ごとの区切り（0=章全体）
  rangeFrom: 1,
  rangeTo: 100,
  lastBackup: null,               // 最後にバックアップした日
};

// 「すぐに分かった」とみなす秒数
const FAST_MS = { cloze: 10000, choice: 5000, card: 5000, en2ja: 12000, ja2en: 12000 };

/* ---------- 日付（すべて iPhone の現地時間） ---------- */

function ymd(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}
function toDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function addDays(s, n) {
  const d = toDate(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}
// b が a の何日後か
function diffDays(a, b) {
  return Math.round((toDate(b) - toDate(a)) / 86400000);
}

/* ---------- 単語と1日の記録の「ひな形」 ---------- */

let idCounter = 0;
function makeId() {
  return `w${Date.now().toString(36)}${(idCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function newWord(fields) {
  return {
    id: makeId(),
    no: null,        // 単語番号
    ch: 0,           // SupplementかColumnの章のid（本編は0）
    en: '', pos: '', ja: '',
    ex: '', exJa: '', // 例文と訳
    ipa: '',         // 発音記号
    note: '',        // 解説（1行に1項目。行の先頭に【類】などの見出し）
    audio: '',       // 音声のURL（空ならiPhoneの読み上げを使う）
    level: 1,        // 習得度 1〜5
    stage: 0,        // 復習が何段目まで進んだか
    due: null,       // 次回復習日
    right: 0, wrong: 0,
    first: null,     // 初めて学習した日
    last: null,      // 最後に学習した日
    lastWrong: null, // 最後に間違えた日
    log: [],         // 直近の学習履歴
    sample: false,   // サンプル単語かどうか
    ...fields,
  };
}

function newDay(date) {
  return {
    date,
    answered: 0, right: 0, wrong: 0,
    ms: 0,           // 学習時間（ミリ秒）
    ids: [],         // 学習した単語
    started: [],     // 初めて出題された単語
    learned: [],     // 初めて正解した単語（新しく覚えた単語）
    reviewed: [],    // 前日までに学習済みで、復習した単語
  };
}

const isMastered = (w) => w.level >= 4;
const isNew = (w) => !w.first;
const isDue = (w, today) => !!w.due && w.due <= today;
const isWeak = (w) => w.wrong > 0 && w.level <= 3;

/* ---------- 1問答えた時の更新（このアプリの心臓部） ----------
   正解: 復習の段が1つ進み、1→3→7→14→30日後と延びる
   不正解: 必ず翌日に復習。段も2つ戻るので、その後の間隔も短くなる
   同じ日に何度正解しても段は進まない（日をあけて正解した時だけ進む）
   -------------------------------------------------------------- */
function applyAnswer(word, day, a) {
  const w = { ...word, log: [...word.log] };
  const d = {
    ...day,
    ids: [...day.ids], started: [...day.started],
    learned: [...day.learned], reviewed: [...day.reviewed],
  };
  const fresh = isNew(word);
  const counts = fresh || isDue(word, a.today); // 段や習得度を上げてよい回答か
  const add = (list) => { if (!list.includes(w.id)) list.push(w.id); };

  // 1日の記録
  d.answered++;
  a.ok ? d.right++ : d.wrong++;
  add(d.ids);
  if (fresh) add(d.started);
  if (a.ok && word.right === 0) add(d.learned);
  if (word.first && word.first < a.today) add(d.reviewed);

  // 単語の記録
  if (a.ok) {
    w.right++;
    if (counts) {
      w.stage = Math.min(word.stage + 1, a.intervals.length);
      w.due = addDays(a.today, a.intervals[w.stage - 1]);
      w.level = nextLevelUp(word, w.stage, a.fast, a.intervals.length);
    }
  } else {
    w.wrong++;
    if (word.lastWrong !== a.today) w.stage = Math.max(0, word.stage - 2);
    w.due = addDays(a.today, 1);
    w.level = word.level >= 4 ? 2 : Math.max(1, word.level - 1);
    w.lastWrong = a.today;
  }
  w.first = word.first || a.today;
  w.last = a.today;
  w.log.push({ t: a.time, mode: a.mode, ok: a.ok, ms: Math.round(a.ms) });
  if (w.log.length > 30) w.log = w.log.slice(-30);
  return { word: w, day: d };
}

function nextLevelUp(word, stage, fast, lastStage) {
  if (isNew(word)) return Math.max(word.level, fast ? 3 : 2);
  const cap = !fast ? 3 : stage >= lastStage ? 5 : 4; // 5は最後の段まで来た単語だけ
  return Math.max(word.level, Math.min(word.level + 1, cap));
}

/* ---------- 採点 ---------- */

const kataToHira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

function normJa(s) {
  return kataToHira(String(s).normalize('NFKC').toLowerCase())
    .replace(/\(.*?\)|\[.*?\]|【.*?】/g, '')
    .replace(/[\s~〜～…。.!?]/g, '');
}
// 「〜を実施する」と「実施」を同じとみなすための簡略化
function coreJa(s) {
  return s.replace(/^[をにのとがはへで]/, '').replace(/(する|すること|した|な|の|に|だ)$/, '');
}
function judgeJa(input, answer) {
  const mine = normJa(input);
  if (!mine) return false;
  const plain = (s) => String(s).normalize('NFKC').replace(/\(.*?\)|\[.*?\]/g, ''); // カッコ内の補足は採点に使わない
  const parts = [answer, ...plain(answer).split(/[、,;/・\n]/)].map(normJa).filter(Boolean);
  const mineParts = [mine, ...String(input).normalize('NFKC').split(/[、,;/・\s]/).map(normJa).filter(Boolean)];
  return mineParts.some((m) => parts.some((p) => m === p || (coreJa(m).length > 0 && coreJa(m) === coreJa(p))));
}

function normEn(s) {
  return String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase() // résumé は resume でも可
    .replace(/[’‘`]/g, "'").replace(/[-‐–]/g, ' ').replace(/[^a-z0-9' ]/g, '')
    .replace(/\s+/g, ' ').trim();
}
// 「(clothes) dryer」はdryerだけでも、「mobile/cell phone」はどちらの言い方でも正解にする
function enForms(answer) {
  const text = String(answer);
  let forms = [text.replace(/[()]/g, ''), text.replace(/\([^)]*\)/g, ' ')];
  if (text.includes('/')) {
    forms = forms.flatMap((t) => {
      let list = [''];
      for (const word of t.split(/\s+/)) list = list.flatMap((head) => word.split('/').map((w) => `${head} ${w}`));
      return [...list, ...t.split('/')];
    });
  }
  return [...new Set([answer, ...forms].map(normEn).filter(Boolean))];
}
const judgeEn = (input, answer) => normEn(input) !== '' && enForms(answer).includes(normEn(input));

// 1文字違いなどの「おしい」を見つける
function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}
const isClose = (input, answer) => {
  const a = normEn(input), b = normEn(answer);
  return a.length > 2 && a !== b && editDistance(a, b) <= (b.length > 7 ? 2 : 1);
};

/* ---------- 出題する単語を選ぶ ---------- */

function shuffle(list, rnd = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const byNo = (a, b) => (a.ch || 0) - (b.ch || 0) || (a.no ?? 1e9) - (b.no ?? 1e9) || a.en.localeCompare(b.en);

// 今日の復習リスト（復習日が今日か、過ぎている単語）
function dueList(words, today, weakFirst) {
  return words.filter((w) => isDue(w, today)).sort((a, b) =>
    (weakFirst ? b.wrong - a.wrong : 0) || a.due.localeCompare(b.due) || byNo(a, b));
}
// 今日あと何語、新しい単語を始められるか（選んだ章の中から）
function newList(words, day, newPerDay, chapter = 0, part = 0) {
  const left = Math.max(0, newPerDay - day.started.length);
  return words.filter((w) => isNew(w) && inChapter(w, chapter, part)).sort(byNo).slice(0, left);
}

function pickWords(words, o, settings, day, today) {
  // 今日の分：復習は忘れないように全部の章から、新しい単語は選んだ章から
  if (o.scope === 'today') {
    return [...dueList(words, today, settings.weakFirst), ...newList(words, day, settings.newPerDay, settings.chapter, settings.part)].slice(0, o.count);
  }
  if (o.scope !== 'range') words = words.filter((w) => inChapter(w, settings.chapter, settings.part));
  if (o.scope === 'due') return dueList(words, today, settings.weakFirst).slice(0, o.count);
  if (o.scope === 'weak') {
    return words.filter(isWeak).sort((a, b) => b.wrong - a.wrong || a.level - b.level || byNo(a, b)).slice(0, o.count);
  }
  if (o.scope === 'new') return words.filter(isNew).sort(byNo).slice(0, o.count);

  let pool = words;
  if (o.scope === 'range') pool = words.filter((w) => (w.ch || 0) === (isExtra(settings.chapter) ? settings.chapter : 0) && w.no !== null && w.no >= o.from && w.no <= o.to);
  if (!settings.weakFirst) return shuffle(pool).slice(0, o.count);
  // 苦手な単語ほど選ばれやすい、重み付きのくじ引き
  const weight = (w) => 1 + (isWeak(w) ? 2 + Math.min(w.wrong, 5) : 0) + (5 - w.level) * 0.3;
  return pool.map((w) => ({ w, key: Math.random() ** (1 / weight(w)) }))
    .sort((a, b) => b.key - a.key).slice(0, o.count).map((x) => x.w);
}

// 4択の選択肢を作る（同じ品詞を優先し、意味が同じものは入れない）
function makeChoices(word, words, dir) {
  const label = (w) => (dir === 'en' ? w.ja : w.en);
  const used = new Set([normJa(label(word))]);
  const wrong = [];
  const others = shuffle(words.filter((w) => w.id !== word.id && normEn(w.en) !== normEn(word.en) && normJa(w.ja) !== normJa(word.ja)));
  others.sort((a, b) => (b.pos === word.pos) - (a.pos === word.pos));
  for (const w of others) {
    const key = normJa(label(w));
    if (used.has(key)) continue;
    used.add(key);
    wrong.push(w);
    if (wrong.length === 3) break;
  }
  return shuffle([word, ...wrong]).map((w) => ({ id: w.id, text: label(w) }));
}

/* ---------- 例文を使った問題 ---------- */

// 規則どおりに変化しない単語（必要ならここに足す）
const IRREGULAR = {
  lay: 'laid', hang: 'hung', take: 'took|taken|taking', run: 'ran|running', hold: 'held', bend: 'bent',
  break: 'broke|broken', wear: 'wore|worn', leave: 'left', meet: 'met', find: 'found', seek: 'sought',
  shelf: 'shelves', criterion: 'criteria', undergo: 'underwent|undergone', oversee: 'oversaw|overseen', get: 'got|getting',
};
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const plainEn = (s) => s.replace(/[À-ÿ]/g, (c) => c.normalize('NFD')[0]).replace(/[’‘]/g, "'"); // 文字数を変えずに é を e にする

// 例文の中から見出し語を探す。{ index, text } か、見つからなければ null
function exMatch(w) {
  if (!w.ex) return null;
  const ex = plainEn(w.ex);
  for (const loose of [0, 1, 2]) { // そのままの形 → 語尾つき → 変化形 の順に探す
    for (const form of enForms(w.en)) {
      const base = form.replace(/ do$/, '').replace(/^not only x but.*/, 'not only').replace(/^can (?=you do me)/, '(?:can|could) ');
      const re = base.split(' ').map((t) => {
        if (t.startsWith('(')) return t;
        if (t === "one's") return "(?:one's|my|your|his|her|our|their|its)";
        const e = escapeRe(t);
        if (loose === 0 || t.length < 3) return e;
        const forms = [`${e}(?:${/[a-z]$/.test(t) ? t.slice(-1) : ''})?(?:s|es|ed|d|ing|er|'s)?`];
        if (IRREGULAR[t]) forms.push(IRREGULAR[t]);
        if (loose === 2 && /[ey]$/.test(t)) forms.push(`${escapeRe(t.slice(0, -1))}(?:ing|ied|ies|ed|es)`);
        return `(?:${forms.join('|')})`;
      }).join('[\\s-]+');
      const m = ex.match(new RegExp(`(?<![a-z])${re}(?![a-z])`, 'i'));
      if (m) return { index: m.index, text: w.ex.slice(m.index, m.index + m[0].length) };
    }
  }
  return null;
}

// 穴うめ用に、例文を「前・語尾・後ろ」に分ける。空所の後ろに -ed などの語尾を残す
function clozeParts(w) {
  const m = exMatch(w);
  if (!m) return null;
  const a = plainEn(m.text).toLowerCase(), b = plainEn(w.en).toLowerCase();
  let same = 0;
  while (same < a.length && a[same] === b[same]) same++;
  const tail = same >= b.length - 1 && !a.includes(' ') ? m.text.slice(same) : '';
  return {
    // 直前が a / an だと答えの1文字目が分かってしまうので、a/an と表示する
    before: w.ex.slice(0, m.index).replace(/\ban? $/, 'a/an ').replace(/^An? $/, 'A/An '),
    tail, after: w.ex.slice(m.index + m.text.length),
  };
}

// 穴うめの選択肢。同じ品詞・同じ語数を優先し、意味が重なる単語は入れない
function makeCloze(word, words) {
  const parts = (w) => w.ja.normalize('NFKC').replace(/\(.*?\)|\[.*?\]/g, '').split(/[、,;・]/).map((s) => coreJa(normJa(s))).filter(Boolean);
  const mine = new Set(parts(word)), size = (w) => w.en.split(' ').length;
  const used = new Set([normEn(word.en)]);
  const score = (w) => (w.pos === word.pos ? 2 : 0) + (size(w) === size(word) ? 2 : (size(w) > 1) === (size(word) > 1) ? 1 : 0) + ((w.ch || 0) === (word.ch || 0) ? 1 : 0);
  const wrong = [];
  for (const w of shuffle(words).sort((a, b) => score(b) - score(a))) {
    const key = normEn(w.en);
    if (used.has(key) || /[/()]/.test(w.en) || parts(w).some((p) => mine.has(p))) continue;
    used.add(key);
    wrong.push(w);
    if (wrong.length === 3) break;
  }
  return shuffle([word, ...wrong]).map((w) => ({ id: w.id, text: w.en.replace(/[.!?]$/, '') }));
}

/* 例文トレーニングで、その単語を次にどの形で出すか。
   復習の段（stage）が進むほど、本番に近い形になる */
const STEPS = ['ex', 'cloze', 'listen', 'speed'];
function pickFormat(w, mode, listen = true) {
  const has = !!exMatch(w);
  let f = mode;
  if (mode === 'train') {
    if (!has) return 'card';
    const step = isNew(w) ? 0 : w.stage;
    f = step < STEPS.length ? STEPS[step] : ['cloze', 'listen', 'speed'][w.right % 3];
    if (f === 'listen' && !listen) f = 'speed';
  }
  if (!has && (f === 'ex' || f === 'speed')) return 'card';
  if (!has && f === 'cloze') return 'choice';
  return f;
}
// 速読の目標時間。1分あたり約150語（本番のリーディングに必要な速さの目安）＋考える時間
const speedLimit = (w) => 2500 + w.ex.split(/\s+/).length * 400;

/* ---------- 集計 ---------- */

function streak(days, today) {
  const done = (d) => (days.get(d)?.answered || 0) > 0;
  let d = done(today) ? today : addDays(today, -1); // 今日まだでも昨日までの記録は途切れない
  let n = 0;
  while (done(d)) { n++; d = addDays(d, -1); }
  return n;
}

function totals(days) {
  const t = { answered: 0, right: 0, wrong: 0, ms: 0 };
  for (const d of days.values()) { t.answered += d.answered; t.right += d.right; t.wrong += d.wrong; t.ms += d.ms; }
  return t;
}
const rate = (x) => (x.answered ? Math.round((x.right / x.answered) * 100) : null);

// グラフ用に、日・週・月ごとにまとめる
function aggregate(days, unit, today) {
  const ranges = [];
  const t = toDate(today);
  if (unit === 'day') {
    for (let i = 13; i >= 0; i--) { const d = addDays(today, -i); ranges.push([d, d]); }
  } else if (unit === 'week') {
    const monday = addDays(today, -((t.getDay() + 6) % 7));
    for (let i = 7; i >= 0; i--) { const d = addDays(monday, -7 * i); ranges.push([d, addDays(d, 6)]); }
  } else {
    for (let i = 11; i >= 0; i--) {
      ranges.push([ymd(new Date(t.getFullYear(), t.getMonth() - i, 1)), ymd(new Date(t.getFullYear(), t.getMonth() - i + 1, 0))]);
    }
  }
  return ranges.map(([from, to]) => {
    const b = { from, to, answered: 0, right: 0, wrong: 0, ms: 0, words: new Set(), learned: new Set(), reviewed: new Set() };
    for (const d of days.values()) {
      if (d.date < from || d.date > to) continue;
      b.answered += d.answered; b.right += d.right; b.wrong += d.wrong; b.ms += d.ms;
      d.ids.forEach((i) => b.words.add(i));
      d.learned.forEach((i) => b.learned.add(i));
      d.reviewed.forEach((i) => b.reviewed.add(i));
    }
    return { ...b, words: b.words.size, learned: b.learned.size, reviewed: b.reviewed.size };
  });
}

/* ---------- CSV ---------- */

// 列の見出しは、よくある書き方をいくつか受け付ける
const COLUMNS = [
  ['ch',    '章',       ['レベル', 'chapter', 'supplement']],
  ['no',    '番号',     ['単語番号', 'no', 'no.', 'number', '#']],
  ['en',    '英単語',   ['単語', '英語', 'word', 'english', 'en']],
  ['pos',   '品詞',     ['pos']],
  ['ja',    '意味',     ['日本語の意味', '日本語', '和訳', '訳', 'meaning', 'japanese', 'ja']],
  ['ex',    '例文',     ['英語の例文', '英文', 'example', 'sentence']],
  ['exJa',  '例文訳',   ['例文の日本語訳', '例文の訳', '例文和訳', '日本語訳', 'translation']],
  ['ipa',   '発音記号', ['発音', 'ipa']],
  ['note',  '解説',     ['語句の解説', 'メモ', '備考', 'note', 'notes']],
  ['audio', '音声URL',  ['音声', '発音音声', 'audio']],
];

function parseCSV(text) {
  text = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const sep = text.split('\n', 1)[0].includes('\t') ? '\t' : ',';
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ''));
}

function toCSV(rows) {
  const q = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\uFEFF' + rows.map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
}

const toNo = (v) => {
  const s = String(v ?? '').normalize('NFKC').trim();
  return /^\d{1,7}$/.test(s) ? Number(s) : null;
};
const cleanAudio = (v) => (/^https:\/\/\S+$/.test(String(v || '').trim()) ? String(v).trim() : '');

// CSVの文字 → 単語の一覧（まだ登録はしない）
function readWords(text) {
  const rows = parseCSV(text);
  if (!rows.length) return { items: [], errors: [], header: false };
  const head = rows[0].map((c) => c.normalize('NFKC').toLowerCase());
  const find = (key) => COLUMNS.find((c) => c[0] === key);
  const at = {};
  for (const [key, name, alias] of COLUMNS) {
    const i = head.findIndex((c) => c === name.toLowerCase() || alias.includes(c));
    if (i >= 0) at[key] = i;
  }
  const header = at.en !== undefined && at.ja !== undefined;
  if (!header) {
    // 見出しがない時は並び順で判断（番号と品詞は、あってもなくてもよい）
    for (const k of Object.keys(at)) delete at[k];
    let i = 0;
    const r = rows[0];
    if (toNo(r[0]) !== null) at.no = i++;
    at.en = i++;
    const POS = '(名|動|自動|他動|自|他|形|副|前|前置|接|接続|代|代名|助|助動|熟|熟語|連語|n|v|vi|vt|a|adj|adv|prep|conj|phr)(詞|\\.)?';
    const looksPos = r.length > i + 1 && new RegExp(`^[(\\[（［〔]?${POS}([・、/ ]+${POS})*[)\\]）］〕]?$`, 'i').test(r[i]);
    if (looksPos) at.pos = i++;
    for (const k of ['ja', 'ex', 'exJa', 'ipa', 'note', 'audio']) at[k] = i++;
  }
  const items = [], errors = [];
  rows.slice(header ? 1 : 0).forEach((r, n) => {
    const get = (k) => (at[k] === undefined ? '' : (r[at[k]] || '').slice(0, 1000));
    const line = n + (header ? 2 : 1);
    const item = { chapter: readChapter(get('ch')), no: toNo(get('no')), en: get('en'), pos: get('pos'), ja: get('ja'), ex: get('ex'), exJa: get('exJa'), ipa: get('ipa').replace(/^[/[]|[/\]]$/g, ''), note: get('note'), audio: cleanAudio(get('audio')) };
    if (!item.en || !/[a-z]/i.test(item.en)) errors.push(`${line}行目：英単語がありません`);
    else if (!item.ja) errors.push(`${line}行目：「${item.en}」の意味がありません`);
    else items.push(item);
  });
  return { items, errors, header };
}

/* 同じ単語かどうか（つづりが同じで、品詞も同じか、どちらかが空）
   「多義語」のように本編と同じ単語が別の意味で載る章があるので、
   本編・Supplement・Columnの章が違えば別の単語として登録できる */
const sameWord = (a, b) => (a.ch || 0) === (b.ch || 0) && normEn(a.en) === normEn(b.en) && (!a.pos || !b.pos || a.pos === b.pos);
const findSame = (item, words) => words.find((w) => sameWord(item, w));

// 取り込んだらどうなるかを計算する
// chapter: 章の列がない単語を入れる章（0なら本編で、番号がなければ最後の番号の続き）
function planImport(items, words, overwrite, chapter = 0) {
  const index = new Map(); // 章とつづり → 単語（1,000語以上でも速く探すため）
  const keyOf = (w) => `${w.ch || 0}|${normEn(w.en)}`;
  const put = (w) => { const k = keyOf(w); index.has(k) ? index.get(k).push(w) : index.set(k, [w]); };
  words.forEach(put);

  // 番号は、本編・各Supplement・各Columnで別々に数える
  const books = new Map();
  const book = (ch) => { if (!books.has(ch)) books.set(ch, { used: new Set(), reserved: new Set(), max: 0, seat: {} }); return books.get(ch); };
  for (const w of words) if (w.no !== null) { const b = book(w.ch || 0); b.used.add(w.no); b.max = Math.max(b.max, w.no); }
  const list = items.map((it) => {
    const target = it.chapter || Number(chapter) || 0;
    const ch = isExtra(target) ? target : 0;
    if (it.no !== null) { const b = book(ch); b.reserved.add(it.no); b.max = Math.max(b.max, it.no); }
    return { ...it, ch, target };
  });

  let skipped = 0, renumbered = 0, overflow = 0;
  const autoNo = (b, target) => {
    const c = chapterById(target);
    if (c?.from) { // 本編のレベルを選んだ時は、そのレベルの空いている番号を使う
      let n = b.seat[target] || c.from;
      while (n <= c.to && (b.used.has(n) || b.reserved.has(n))) n++;
      b.seat[target] = n;
      if (n <= c.to) return n;
      overflow++;
    }
    return ++b.max;
  };
  const known = new Set(words.map((w) => w.id));
  const add = [], update = new Map();
  for (const { chapter: _, target, ...it } of list) {
    const b = book(it.ch);
    const same = (index.get(keyOf(it)) || []).find((w) => sameWord(it, w));
    if (same) {
      if (overwrite && known.has(same.id)) {
        // 空の列では上書きしない。学習の記録はそのまま残す
        const next = { ...(update.get(same.id) || same) };
        for (const k of ['en', 'pos', 'ja', 'ex', 'exJa', 'ipa', 'note', 'audio']) if (it[k]) next[k] = it[k];
        if (it.no !== null && !b.used.has(it.no)) { next.no = it.no; b.used.add(it.no); }
        update.set(same.id, next);
      } else skipped++;
      continue;
    }
    let no = it.no;
    if (no === null) no = autoNo(b, target);
    else if (b.used.has(no)) { no = autoNo(b, target); renumbered++; }
    b.used.add(no);
    const w = newWord({ ...it, no });
    add.push(w);
    put(w);
  }
  return { add, update: [...update.values()], skipped, renumbered, overflow };
}

const chapterLabel = (w) => { const c = chapterOf(w); return !c ? '' : c.short; };
function wordsToCSV(words) {
  const head = [...COLUMNS.map((c) => c[1]), '習得度', '正解数', '不正解数', '次回復習日'];
  return toCSV([head, ...[...words].sort(byNo).map((w) => [...COLUMNS.map((c) => (c[0] === 'ch' ? chapterLabel(w) : w[c[0]])), w.level, w.right, w.wrong, w.due || ''])]);
}

/* ---------- バックアップの確認 ----------
   壊れたファイルや別のファイルを読み込んでも、
   今のデータが壊れないように中身を1つずつ確かめる */
function readBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('バックアップファイルとして読み取れませんでした。'); }
  if (!data || data.app !== 'tango-marker' || !Array.isArray(data.words) || !Array.isArray(data.days)) {
    throw new Error('このアプリのバックアップファイルではありません。');
  }
  const str = (v, max = 1000) => (typeof v === 'string' ? v.slice(0, max) : '');
  const int = (v, min, max, def) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : def);
  const date = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const ids = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && /^\w{1,40}$/.test(x)))] : []);
  const seen = new Set();
  const words = [];
  for (const w of data.words) {
    if (!w || !str(w.en) || !str(w.ja)) continue;
    let id = typeof w.id === 'string' && /^\w{1,40}$/.test(w.id) ? w.id : makeId();
    if (seen.has(id)) id = makeId();
    seen.add(id);
    words.push({
      id, no: Number.isInteger(w.no) && w.no >= 0 ? w.no : null, ch: isExtra(w.ch) ? w.ch : 0,
      en: str(w.en), pos: str(w.pos), ja: str(w.ja), ex: str(w.ex), exJa: str(w.exJa), ipa: str(w.ipa), note: str(w.note), audio: cleanAudio(w.audio),
      level: int(w.level, 1, 5, 1), stage: int(w.stage, 0, 20, 0), due: date(w.due),
      right: int(w.right, 0, 1e6, 0), wrong: int(w.wrong, 0, 1e6, 0),
      first: date(w.first), last: date(w.last), lastWrong: date(w.lastWrong),
      log: (Array.isArray(w.log) ? w.log : []).filter((l) => l && Number.isFinite(l.t)).slice(-30)
        .map((l) => ({ t: l.t, mode: MODES[l.mode] ? l.mode : 'card', ok: !!l.ok, ms: int(l.ms, 0, 1e7, 0) })),
      sample: !!w.sample,
    });
  }
  const days = new Map();
  for (const d of data.days) {
    if (!d || !date(d.date)) continue;
    const right = int(d.right, 0, 1e6, 0), wrong = int(d.wrong, 0, 1e6, 0);
    days.set(d.date, { date: d.date, right, wrong, answered: right + wrong, ms: int(d.ms, 0, 86400000, 0),
      ids: ids(d.ids), started: ids(d.started), learned: ids(d.learned), reviewed: ids(d.reviewed) });
  }
  return { words, days: [...days.values()], settings: cleanSettings(data.settings), exportedAt: str(data.exportedAt, 40) };
}

function cleanSettings(s) {
  const out = { ...DEFAULT_SETTINGS };
  if (!s || typeof s !== 'object') return out;
  for (const k of Object.keys(out)) {
    if (k === 'intervals') { if (validIntervals(s.intervals)) out.intervals = s.intervals; }
    else if (k === 'lastBackup') { if (/^\d{4}-\d{2}-\d{2}$/.test(s[k] || '')) out[k] = s[k]; }
    else if (typeof s[k] === typeof out[k]) out[k] = s[k];
  }
  if (!chapterById(out.chapter)) out.chapter = 0;
  if (!(Number.isInteger(out.part) && out.part >= 0 && out.part <= partCount(out.chapter))) out.part = 0;
  if (s.ver !== 2) { // 前の版から更新した時は、例文中心の学習に切り替える
    out.ver = 2;
    out.mode = DEFAULT_SETTINGS.mode;
    out.weakFormat = DEFAULT_SETTINGS.weakFormat;
  }
  if (!MODES[out.mode]?.group) out.mode = DEFAULT_SETTINGS.mode;
  if (!MODES[out.weakFormat]?.group || out.weakFormat === 'weak') out.weakFormat = DEFAULT_SETTINGS.weakFormat;
  for (const k of ['goalMin', 'count', 'newPerDay', 'rangeFrom', 'rangeTo']) if (!(out[k] >= 0)) out[k] = DEFAULT_SETTINGS[k];
  return out;
}
const validIntervals = (a) => Array.isArray(a) && a.length >= 1 && a.length <= 10 &&
  a.every((n, i) => Number.isInteger(n) && n >= 1 && n <= 365 && (i === 0 || n > a[i - 1]));

// 自動テスト（パソコンのNode.js）から読み込むための1行。アプリの動作には関係ありません
if (typeof module !== 'undefined') module.exports = { newWord, newDay, applyAnswer, judgeJa, judgeEn, isClose, pickWords, makeChoices, streak, totals, rate, aggregate, parseCSV, toCSV, readWords, planImport, wordsToCSV, readBackup, cleanSettings, addDays, diffDays, ymd, DEFAULT_SETTINGS, isWeak, isDue, dueList, newList, validIntervals, inChapter, CHAPTERS, readChapter, noText, partCount, exMatch, clozeParts, makeCloze, pickFormat, speedLimit };
