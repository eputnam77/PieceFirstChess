/**
 * What the learner did on each turn, kept in the browser and nowhere else.
 *
 * One row per turn, keyed by game and half-move, so a turn played again after
 * loading a saved game replaces the old one. See `turn-record.js` for a row.
 */

const DB_NAME = "piecefirst-training";
const STORE = "turns";
/** Enough for several games. Older rows stay stored but are not read. */
const READ_LIMIT = 400;

const open = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result
        .createObjectStore(STORE, { keyPath: "id" })
        .createIndex("at", "at");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Run one transaction. `work` gets the store and a function to give a result. */
const transact = async (mode, work) => {
  const database = await open();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      let result;
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
      work(transaction.objectStore(STORE), (value) => (result = value));
    });
  } finally {
    database.close();
  }
};

/** Save one turn. */
export const saveTurn = (row) =>
  transact("readwrite", (store) => store.put(row));

/** The latest turns, oldest first. */
export const recentTurns = () =>
  transact("readonly", (store, give) => {
    const rows = [];
    give(rows);
    store.index("at").openCursor(null, "prev").onsuccess = ({ target }) => {
      const cursor = target.result;
      if (!cursor || rows.length === READ_LIMIT) return;
      rows.unshift(cursor.value);
      cursor.continue();
    };
  });

/** Forget everything. */
export const deleteAllTurns = () =>
  transact("readwrite", (store) => store.clear());
