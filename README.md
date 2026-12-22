# 我的單字本

一個用 AI 幫你學英文的個人字典 App，輸入單字就能得到易懂的解釋和例句，還能用本機語音把單字和例句念出來！

> 在做 AI 應用的過程中, 一步步學會 AI.

## 功能

- 查單字：輸入英文單字，AI 會生成簡單易懂的中文解釋、例句和相關單字
- 個人字典：儲存查過的單字，建立自己的單字庫
- 語音朗讀：在字典裡選擇發聲角色，單字、英文解釋、例句都可以點喇叭聽發音（本機 Kokoro TTS，不需網路）

## 快速開始

### 1. 設定 AI 供應商

本 App 支援多個 AI 供應商，選一個設定即可：

| 供應商 | 設定值 | 需要 |
|--------|--------|------|
| Anthropic (Claude) | `anthropic` | API Key |
| Google (Gemini) | `google` | API Key |
| OpenAI (GPT) | `openai` | API Key |
| Ollama | `ollama` | 本機執行 Ollama |
| LM Studio | `lmstudio` | 本機執行 LM Studio |

雲端供應商 API Key 申請：

- Anthropic: <https://console.anthropic.com/>
- Google: <https://aistudio.google.com/>
- OpenAI: <https://platform.openai.com/>

### 2. 設定環境變數

```bash
cp .env.example .env
```

編輯 `.env`，選擇供應商並填入對應的 API Key：

```
DEFAULT_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
```

`.env` 設定的是「開啟頁面時預設用哪個供應商」, 也可以在網頁的查詢頁直接用下拉選單切換供應商 / 模型, 不需要重啟 server。

### 3. 安裝並啟動

```bash
npm install
npm start
```

打開瀏覽器，前往 <http://localhost:3000>

### 4. 開發環境啟用語音朗讀 (可選)

語音朗讀由 `tts-service/` 這個本機 Python sidecar 提供。`server.js` 只有在偵測到 `tts-service/python/python.exe`（打包時才會產生的內嵌版 Python）時才會自動啟動它, 開發環境不需要做那一套, 手動把 sidecar 跑起來即可, `tts.js` 是透過 HTTP 連 `127.0.0.1:8090`, 不在意是誰啟動的。

準備模型檔（指向參考專案既有的檔案, `tts-service/model/` 已列在 `.gitignore`）：

```powershell
New-Item -ItemType Directory -Force -Path tts-service\model
New-Item -ItemType HardLink -Path tts-service\model\kokoro.onnx -Target D:\repo\script-kokoro-app\kokoro.onnx
```

另開一個終端機啟動 sidecar, 借用參考專案的虛擬環境（裡面已有 kokoro, onnxruntime, fastapi, misaki, spacy 等依賴, 不必再裝一份）：

```powershell
cd tts-service
$env:HF_HOME = "$env:USERPROFILE\.cache\huggingface"
D:\repo\script-kokoro-app\.venv\Scripts\python.exe server.py --port 8090
```

兩個容易踩到的點：

- python 一定要寫完整路徑。只打 `python.exe` 會跑到系統的 Python, 報 `ModuleNotFoundError: No module named 'kokoro'`
- `HF_HOME` 一定要設。`server.py` 預設把它指向打包用的 `model/hf-cache/` 並開啟 `HF_HUB_OFFLINE=1`, 開發環境沒有那個目錄, 不改指到本機真正的 Hugging Face 快取就載不到語音包

看到 `Application startup complete.` 代表模型載好了（約 20 秒）。此時主程式仍會印「未偵測到語音服務元件，跳過啟動」, 那只是說它沒有自己去 spawn sidecar, 不影響 `/api/speak` 代理到 8090。用 `GET /api/tts/status` 回 `{"ready":true}` 確認就緒。

### 5. 網頁上切換供應商 / 模型 (可選)

查詢頁上方有供應商與模型的下拉選單, 可以隨時切換, 不用改 `.env` 或重啟 server。

若切換到的供應商沒有在 `.env` 設定 API Key, 查詢時會彈出輸入視窗, 讓你直接在瀏覽器輸入 Key 測試:

- 不勾選「記住這個 Key」: Key 只存在瀏覽器記憶體, 重新整理頁面就會消失
- 勾選「記住這個 Key」: Key 會寫入瀏覽器的 local storage, 下次開啟不用再輸入, 但同一台電腦的其他使用者也可能讀取到, 公用電腦請不要勾選
- 已記住的 Key 可以用查詢頁上的「清除已儲存的 API Key」按鈕移除

## 資料存放位置

字典資料 (`vocabulary.db`) 與語音音檔快取 (`audio-cache/`) 都存在使用者資料夾, 不跟程式放在一起:

| 平台 | 位置 |
|------|------|
| Windows | `%LOCALAPPDATA%\vocabulary-app\` |
| macOS | `~/Library/Application Support/vocabulary-app/` |
| Linux | `~/.local/share/vocabulary-app/` |

這樣改版時把整個程式資料夾覆蓋過去, 已建立的單字都會保留。啟動時會印出實際位置。

想把資料跟程式放在一起 (例如整包放 U 盤帶著走), 設 `VOCAB_DATA_DIR` 環境變數即可覆寫:

```powershell
$env:VOCAB_DATA_DIR = "D:\my-vocab-data"
npm start
```

舊版把資料寫在程式資料夾裡, 第一次跑新版時會自動搬到新位置, 不需要手動處理。

## 打包給沒有 Node.js 的人試用 (Windows)

如果對方的電腦沒有裝 Node.js, 可以打包成不需要安裝任何東西, 雙擊就能執行的可携式版本：

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-portable.ps1
```

腳本會做這幾件事：

- 複製程式碼與已安裝好的 `node_modules`（不含 `.env`、`vocabulary.db`）
- 下載跟本機同版本的可携式 Node.js（僅取用 `node.exe`, 不需要另外安裝）
- 下載內嵌版 Python 並安裝語音朗讀 (Kokoro TTS) 所需的精簡依賴, 連同語音模型檔一起打包進去
- 產生「啟動.bat」與「使用說明.txt」

打包結果在 `dist/vocab-app-portable/`, 可以直接整個資料夾壓成 zip 分享：

```powershell
Compress-Archive -Path dist\vocab-app-portable -DestinationPath dist\vocab-app-portable-win64.zip -Force
```

對方拿到後解壓縮, 雙擊「啟動.bat」即可, 不需要安裝 Node.js 或 Python。裡面沒有放任何 API Key, 第一次查詢時會依照上面「網頁上切換供應商 / 模型」的說明跳出輸入視窗。目前僅支援 Windows 64 位元。

因為內含語音朗讀功能使用的 Kokoro TTS 模型（含 PyTorch 執行環境, 語音包用 `torch.load` 反序列化, 無法避免), 打包後體積明顯變大：現有 (純字典功能) 版本約 141MB, 併入語音功能後預估約 900MB–1.3GB。開發機上若沒有先準備好 `kokoro.onnx` 模型檔與對應的 Hugging Face 快取（可透過 `D:\repo\script-kokoro-app` 這個參考專案跑過一次推論來產生), 打包腳本會印出警告並略過語音元件, 產出的可携式版本仍可正常使用, 只是語音朗讀功能不可用。

### 打包產物結構

```
dist/vocab-app-portable/
├── 啟動.bat              # 純 ASCII, 不帶 BOM, 見下方技術筆記
├── 使用說明.txt          # 繁體中文, 給對方看的使用說明
├── node/
│   └── node.exe          # 只取用可携式 Node.js 的執行檔本體
└── app/
    ├── server.js, providers.js, database.js, tts.js
    ├── package.json, package-lock.json, .env.example
    ├── public/            # 前端靜態檔案
    ├── scripts/           # kill-port.js, wait-for-server.js
    ├── node_modules/      # 直接複製自開發環境, 見下方技術筆記
    └── tts-service/       # 本機 Kokoro TTS sidecar (Python)
        ├── server.py
        ├── requirements.txt
        ├── python/        # 內嵌版 Python + 已安裝好的依賴
        └── model/
            ├── kokoro.onnx
            └── hf-cache/  # 離線用的 Hugging Face 快取 (設定檔 + 語音包)
```

啟動流程 (`啟動.bat` 內容): `kill-port.js 3000` 清掉卡住的連線 → 開新視窗執行 `server.js` → `wait-for-server.js 3000` 輪詢直到伺服器就緒或逾時 → 才開瀏覽器。`server.js` 監聽成功後會非同步啟動 `tts-service` sidecar, 不會拖慢主程式的啟動速度；語音模型載入本身需要數秒, 這段時間點喇叭按鈕會靜默失敗 (`/api/speak` 回 503), 前端只在瀏覽器 console 印出訊息, 不會彈窗打斷使用者。

### 技術筆記 (實作時踩過的坑)

- `啟動.bat` 不能帶 UTF-8 BOM: `cmd.exe` 不認得 BOM, 會把開頭 3 個位元組當成亂碼字元, 導致整個批次檔完全無法執行 (在繁體 Windows 上實測重現過)。`scripts/build-portable.ps1` 用 `[System.IO.File]::WriteAllText` 搭配 `ASCIIEncoding` 明確寫入不帶 BOM 的檔案, 內容也刻意全部用英文, 從根本避開編碼問題; 中文說明留在 `使用說明.txt`(純文字檔, 用 Notepad 開, 不受這個限制)
- 不能用「固定等 N 秒」就開瀏覽器: 改用 `scripts/wait-for-server.js` 輪詢 `http://127.0.0.1:3000/` 直到有回應才開瀏覽器, 否則企業電腦的防毒軟體第一次掃描 `node.exe` 較久時, 瀏覽器會先跳出 `ERR_CONNECTION_REFUSED`
- `server.js` 明確綁定 `127.0.0.1`: 不監聽所有網路介面, 只允許本機連線, 對企業網路環境的資安政策比較友善, 也降低被防毒軟體判定為「對外開放服務」的機率
- `node_modules` 直接複製, 不重新 `npm install`: 目前的 Node 依賴 (`@anthropic-ai/sdk`、`openai`、`@google/genai`、`express`、`cors`、`dotenv`) 都是純 JS, 沒有原生模組需要編譯, 直接複製開發環境現有的 `node_modules` 即可, 打包速度快很多
- 只取 `node.exe`, 不整包可携式 Node.js: Windows 版 `node.exe` 是靜態連結的單一執行檔, 執行 `node server.js` 不需要同資料夾裡的其他檔案 (npm、npx 等), 只複製 `node.exe` 就能大幅縮小打包體積
- 語音功能刻意做成「找不到就跳過」而非硬性需求: `server.js` 的 `startTtsSidecar()` 在偵測不到 `tts-service/python/python.exe` 或模型檔時只印出提示並繼續啟動主程式, 讓開發環境 (通常沒裝這套 Python 依賴) 與缺元件的打包產物都能正常使用其他功能
- 打包後的檔案數 (清理前 4.4 萬支) 九成來自 Python 環境, 而非程式碼: `torch` 一個套件就佔 14,307 支 / 501MB, 加上 `transformers`, `sympy`, `spacy` 等相依。打包腳本最後會刪掉執行期不需要的部分 (`torch/include` 的 C++ 標頭檔, `pip`/`setuptools`/`wheel`, 以及全部 `__pycache__`), 剩約 2 萬支檔案。對 zip 體積幫助有限 (`.pyc` 本來就壓得掉), 主要是縮短對方解壓縮, 防毒掃描與複製的時間
- `torch/_inductor` 看起來像編譯後端可以一起刪, 實際上不行: `torch/_dynamo/trace_rules.py` 在 import 階段就會 `import torch._inductor.test_operators`, 而 transformers 的 `masking_utils` 會 import `torch._dynamo`, kokoro 又 import transformers, 刪掉後 sidecar 啟動會死在 `Could not import module 'AlbertModel'` (實測踩過, 錯誤訊息完全看不出跟 `_inductor` 有關)
- Kokoro 的 ONNX 推論路徑仍需要 PyTorch: 語音包 (`.pt`) 是用 `torch.load` 反序列化, 無法只裝 `onnxruntime` 就完全避開 PyTorch, 這是目前打包體積偏大的主因
- sidecar 需要能離線執行: `tts-service/server.py` 啟動時設定 `HF_HUB_OFFLINE=1` 並把 `HF_HOME` 指向打包好的本機快取目錄, 避免在使用者端嘗試連線 Hugging Face 下載模型設定檔
- 已知限制: 僅支援 Windows 64 位元; `node.exe`/Python 版本跟著建置當下的開發機版本走; 如果對方公司資安政策完全禁止執行未知的 `.exe`, 這個方式就無法使用, 需要改用其他部署方式 (白名單、Docker、或直接雲端部署分享網址)

## 技術架構

- 前端：HTML + CSS + JavaScript + Tailwind CSS
- 後端：Node.js + Express
- 資料庫：SQLite（單字資料 + 語音音檔快取）
- AI 整合：`providers.js` 抽象層，統一介面支援多供應商
- 語音：本機 Kokoro-82M ONNX 推論（Python sidecar）, 完全離線, 不需網路

```
Browser (SPA) ←→ Express (server.js) ←→ SQLite (database.js)
                          ↕
                   providers.js（AI 抽象層）
               /    |    |      \       \
        Anthropic OpenAI Google Ollama LMStudio

                   tts.js（TTS 客戶端）
                          ↕ HTTP (127.0.0.1:8090)
            tts-service/server.py（本機 Kokoro TTS, Python）
```

## 費用說明

依供應商和模型而異, 每個模型的實際費率（每百萬 token, USD）都不同, 下拉選單切換模型時預估費用也會跟著變：

| 供應商 | 模型 | Input / Output（每百萬 token） |
|--------|------|-------------------------------|
| Anthropic | claude-opus-5 | $5.00 / $25.00 |
| Anthropic | claude-sonnet-5 | $3.00 / $15.00 |
| Anthropic | claude-haiku-4-5（預設） | $1.00 / $5.00 |
| OpenAI | gpt-5.6-sol | $5.00 / $30.00 |
| OpenAI | gpt-5.6-terra | $2.00 / $12.00 |
| OpenAI | gpt-5.6-luna（預設） | $0.20 / $1.20 |
| Google | gemini-3.8-flash | $1.50 / $7.50 |
| Google | gemini-3.6-flash | $1.50 / $7.50 |
| Google | gemini-3.5-flash-lite（預設） | $0.30 / $2.50 |
| Ollama / LM Studio | 本機模型 | 免費 |

以預設模型計算, 單次查單字（幾百個 token）的費用大約在 $0.0001 ~ $0.001 USD 之間, 實際金額請以查詢結果畫面顯示的「預估費用」為準。

### Google 免費額度

上表三個 Gemini 模型都有免費額度: 在 [Google AI Studio](https://aistudio.google.com/) 申請 API Key, 不綁定付款方式即可使用, 額度內不收費。畫面上的「預估費用」一律依付費費率計算, 使用免費額度時實際花費為 $0。

- `gemini-3.8-flash` 和 `gemini-3.6-flash` 的費率是 2027-01-01 起的價格, 2026 年底前為半價 ($0.75 / $3.75)
- 預估費用已把 Gemini 的推理 token 算進輸出, 推理 token 依輸出費率計費
- 免費額度依專案計算 (不是依 API Key), 每日額度在太平洋時間午夜重置。各模型的實際上限 (RPM / TPM / RPD) 官方文件沒有列出, 請到 AI Studio 的 [Rate limit 頁面](https://aistudio.google.com/rate-limit) 查看
- 額度用完時 API 會回 HTTP 429, 查詢畫面會顯示「額度已用完」的提示
- 本 App 查過的單字會存在資料庫, 不會重複呼叫 AI, 個人使用很少碰到 Flash-Lite 的每日上限。Flash 的免費額度通常較小, 不建議改成預設
- `gemini-2.5-pro` 已於 2026-12-01 停用 (請求會被自動轉給 `gemini-3.8-flash`), 已從清單移除

## 關於 AI 整合模式

本 App 採用 API 模式（直接呼叫各供應商 SDK），而非 Claude Code CLI 的 `-p` 模式。

兩者的差異：

- API 模式：AI 能力封裝在 App 內，使用者只需開瀏覽器，無需安裝任何 AI 工具
- CLI `-p` 模式：需要本機安裝並登入 Claude Code CLI，適合開發者腳本和自動化工作流，不適合部署給一般使用者

|          | API 模式（現在的做法）        | CLI 模式（-p 模式）              |
|----------|-------------------------------|----------------------------------|
| 適合場景 | Web server、多人同時請求      | 腳本、批次處理、開發工具         |
| 效能     | 持續連線, 毫秒回應            | 每次請求啟動新 process, 慢       |
| 並發     | 原生支援                      | 有問題                           |
| 驗證     | API Key                       | 本機 claude login                |
| 計費     | 依 token 計費                 | 看帳號類型（Pro 訂閱或 API Key） |
| 部署     | 任何環境                      | 需先安裝 Claude Code CLI<br>呼叫 `claude.exe --print` |
| 業內溝通 | 「呼叫 AI API」, 清楚標準     | 「用 CLI 做 AI 查詢」, 較少見    |

## 授權

MIT License
