const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const os = require('os');
const fs = require('fs');
const crypto = require('crypto');

// 使用者資料 (字典 + 語音音檔快取) 刻意不跟程式放在一起。
// 改版時把整個程式資料夾覆蓋過去, 已建立的資料都會保留。
// 需要做成可携式 (例如放 U 盤) 時, 設 VOCAB_DATA_DIR 環境變數即可覆寫位置。
function resolveDataDir() {
  if (process.env.VOCAB_DATA_DIR) {
    return path.resolve(process.env.VOCAB_DATA_DIR);
  }
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    return path.join(process.env.LOCALAPPDATA, 'vocabulary-app');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'vocabulary-app');
  }
  return path.join(os.homedir(), '.local', 'share', 'vocabulary-app');
}

const DATA_DIR = resolveDataDir();
const DB_FILE = path.join(DATA_DIR, 'vocabulary.db');
const AUDIO_CACHE_DIR = path.join(DATA_DIR, 'audio-cache');

fs.mkdirSync(AUDIO_CACHE_DIR, { recursive: true });

// 舊版把資料寫在程式資料夾裡, 第一次跑新版時搬過來, 使用者不用手動處理。
// 跨磁碟時 rename 會失敗 (EXDEV), 退回複製 + 刪除。
function migrateLegacyFile(from, to) {
  if (!fs.existsSync(from) || fs.existsSync(to)) return false;
  try {
    fs.renameSync(from, to);
  } catch (error) {
    if (error.code !== 'EXDEV') throw error;
    fs.copyFileSync(from, to);
    fs.unlinkSync(from);
  }
  return true;
}

const legacyDbFile = path.join(__dirname, 'vocabulary.db');
const legacyAudioDir = path.join(__dirname, 'audio-cache');
const migratedDb = migrateLegacyFile(legacyDbFile, DB_FILE);

let migratedAudioCount = 0;
if (fs.existsSync(legacyAudioDir)) {
  for (const name of fs.readdirSync(legacyAudioDir)) {
    if (migrateLegacyFile(path.join(legacyAudioDir, name), path.join(AUDIO_CACHE_DIR, name))) {
      migratedAudioCount++;
    }
  }
  // 只有在確實清空之後才移除舊目錄, 有殘留就留著讓使用者自己看
  if (fs.readdirSync(legacyAudioDir).length === 0) {
    fs.rmdirSync(legacyAudioDir);
  }
}

if (migratedDb || migratedAudioCount > 0) {
  console.log(`已將既有資料搬移到 ${DATA_DIR}（字典: ${migratedDb ? '是' : '否'}, 音檔: ${migratedAudioCount} 個）`);
}

// 建立資料庫連線
const db = new DatabaseSync(DB_FILE);

// 初始化資料表
db.exec(`
  CREATE TABLE IF NOT EXISTS words (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    word TEXT NOT NULL UNIQUE,
    pos TEXT,
    explanation TEXT,
    cobuild TEXT,
    examples TEXT,
    related TEXT,
    mastered INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// 舊資料庫可能沒有 cobuild 欄位, 檢查後補上
const existingColumns = db.prepare(`PRAGMA table_info(words)`).all();
if (!existingColumns.some(c => c.name === 'cobuild')) {
  db.exec(`ALTER TABLE words ADD COLUMN cobuild TEXT`);
}

// 語音朗讀音檔快取（同一段文字 + 語音，只合成一次）
db.exec(`
  CREATE TABLE IF NOT EXISTS audio_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text_hash TEXT NOT NULL,
    voice_id TEXT NOT NULL,
    file_path TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(text_hash, voice_id)
  )
`);

// 舊版把絕對路徑寫進 file_path, 資料搬家後就失效了。
// 統一只存檔名, 讀取時再跟目前的 audio-cache 目錄組起來。
const legacyAudioRows = db.prepare(
  `SELECT id, file_path FROM audio_cache WHERE file_path LIKE '%\\%' OR file_path LIKE '%/%'`
).all();
if (legacyAudioRows.length > 0) {
  const updateFilePath = db.prepare('UPDATE audio_cache SET file_path = ? WHERE id = ?');
  for (const row of legacyAudioRows) {
    updateFilePath.run(path.basename(row.file_path), row.id);
  }
}

function hashText(text) {
  return crypto.createHash('sha256').update(text.trim().toLowerCase()).digest('hex');
}

// 查詢語音快取，找到就回傳資料列（file_path 已解析成完整路徑），否則回傳 undefined
function getAudioCache(text, voiceId) {
  const hash = hashText(text);
  const row = db.prepare('SELECT * FROM audio_cache WHERE text_hash = ? AND voice_id = ?').get(hash, voiceId);
  if (!row) return undefined;
  return { ...row, file_path: path.resolve(AUDIO_CACHE_DIR, row.file_path) };
}

// 儲存合成好的音檔（寫入實體檔案 + 建立索引），回傳檔案路徑
function saveAudioCache(text, voiceId, wavBuffer) {
  const hash = hashText(text);
  const fileName = `${hash}_${voiceId}.wav`;
  const filePath = path.join(AUDIO_CACHE_DIR, fileName);
  fs.writeFileSync(filePath, wavBuffer);
  db.prepare(`
    INSERT OR IGNORE INTO audio_cache (text_hash, voice_id, file_path)
    VALUES (?, ?, ?)
  `).run(hash, voiceId, fileName);
  return filePath;
}

// 取得所有單字
function getAllWords() {
  return db.prepare('SELECT * FROM words ORDER BY created_at DESC').all();
}

// 根據 ID 取得單字
function getWordById(id) {
  return db.prepare('SELECT * FROM words WHERE id = ?').get(id);
}

// 根據單字查詢
function getWordByWord(word) {
  return db.prepare('SELECT * FROM words WHERE word = ?').get(word);
}

// 新增單字
function addWord(wordData) {
  const { word, pos, explanation, cobuild, examples, related } = wordData;
  const stmt = db.prepare(`
    INSERT INTO words (word, pos, explanation, cobuild, examples, related)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(word, pos, explanation, cobuild || null, examples, related);
  return getWordById(result.lastInsertRowid);
}

// 更新單字（用於更新熟悉度）
function updateWord(id, updates) {
  const { mastered } = updates;
  if (mastered !== undefined) {
    db.prepare('UPDATE words SET mastered = ? WHERE id = ?').run(mastered, id);
  }
  return getWordById(id);
}

// 刪除單字
function deleteWord(id) {
  return db.prepare('DELETE FROM words WHERE id = ?').run(id);
}

// 取得需要複習的單字
function getWordsToReview() {
  return db.prepare('SELECT * FROM words WHERE mastered = 0 ORDER BY RANDOM()').all();
}

// 關閉資料庫連線
function close() {
  db.close();
}

module.exports = {
  DATA_DIR,
  getAllWords,
  getWordById,
  getWordByWord,
  addWord,
  updateWord,
  deleteWord,
  getWordsToReview,
  getAudioCache,
  saveAudioCache,
  close
};
