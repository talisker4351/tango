/* ============================================================
   store.js … iPhoneの中への保存（IndexedDB）
   words = 単語 / days = 1日ごとの記録 / kv = 設定 / snaps = 自動バックアップ
   ============================================================ */

const KEYS = { words: 'id', days: 'date', kv: 'key', snaps: 'at' };

const Store = {
  db: null,
  persistent: true, // false の時は保存できない環境（プライベートブラウズなど）
  memory: { words: new Map(), days: new Map(), kv: new Map(), snaps: new Map() },

  async open() {
    try {
      this.db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('tango-marker', 1);
        req.onupgradeneeded = () => {
          for (const [name, keyPath] of Object.entries(KEYS)) req.result.createObjectStore(name, { keyPath });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('blocked'));
      });
      this.db.onversionchange = () => this.db.close();
    } catch (e) {
      this.persistent = false;
    }
  },

  // 1つの表の中身をすべて読む
  async all(name) {
    if (!this.persistent) return [...this.memory[name].values()];
    return new Promise((resolve, reject) => {
      const req = this.db.transaction(name).objectStore(name).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  /* まとめて書き込む。途中で失敗したら全部なかったことになるので、
     「単語だけ更新されて記録が抜ける」ような食い違いが起きない。
     例: Store.write([{ store: 'words', put: word }, { store: 'days', put: day }]) */
  async write(ops) {
    if (!this.persistent) {
      for (const o of ops) {
        const m = this.memory[o.store];
        if (o.clear) m.clear();
        else if (o.del !== undefined) m.delete(o.del);
        else m.set(o.put[KEYS[o.store]], o.put);
      }
      return;
    }
    try {
      await this.tryWrite(ops);
    } catch (e) {
      // iPhoneでは長く裏に置くと接続が切れることがあるため、つなぎ直して1回だけやり直す
      await this.open();
      if (!this.persistent) { this.persistent = true; throw e; }
      await this.tryWrite(ops);
    }
  },
  tryWrite(ops) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction([...new Set(ops.map((o) => o.store))], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('保存に失敗しました'));
      for (const o of ops) {
        const s = tx.objectStore(o.store);
        if (o.clear) s.clear();
        else if (o.del !== undefined) s.delete(o.del);
        else s.put(o.put);
      }
    });
  },
};
