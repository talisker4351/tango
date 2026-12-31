/* ============================================================
   start.js … アプリの起動（一番最後に読み込む）
   ============================================================ */

(async () => {
  await Store.open();
  try {
    const [words, days, kv, snaps] = await Promise.all(['words', 'days', 'kv', 'snaps'].map((n) => Store.all(n)));
    S.words = new Map(words.map((w) => [w.id, w]));
    S.days = new Map(days.map((d) => [d.date, d]));
    S.settings = cleanSettings(kv.find((x) => x.key === 'settings')?.value);
    applyTheme();
    listen();
    if (PREVIEW && !words.length) await ACTIONS.addSamples();
    render();
    // 1日1回、端末内に自動バックアップ
    if (words.length && !snaps.some((s) => ymd(new Date(s.at)) === ymd())) takeSnapshot('1日1回の自動保存');
    // 空き容量が減ってもデータを消さないよう、iPhoneにお願いする
    navigator.storage?.persist?.().catch(() => {});
  } catch (e) {
    console.error(e);
    $('#app').innerHTML = '<div class="empty"><h2>データを読み込めませんでした</h2><p class="sub">アプリを一度終了して、開き直してください。データは消えていません。</p></div>';
  }
  // 日付が変わった後に開き直した時、ホームの表示を新しくする
  let shownDay = ymd();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ymd() !== shownDay) { shownDay = ymd(); if (route().name !== 'session' && !document.querySelector('form')) render(); }
  });
  startOffline();
})();

// オフラインで使うための準備。新しい版があれば知らせる
async function startOffline() {
  if (PREVIEW || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  try {
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data === 'updated') toast('新しい版があります', 12000, { act: 'reload', text: '更新する' });
    });
    await navigator.serviceWorker.register('sw.js');
    const reg = await navigator.serviceWorker.ready;
    if (navigator.onLine) reg.active.postMessage('check');
  } catch (e) { console.warn('オフラインの準備ができませんでした', e); }
}
ACTIONS.reload = () => location.reload();
