# 🏋️ 怪獸訓練紀錄 App — 設定與部署說明

這是把原本的 HTML 升級成「**所有裝置都能檢視、上傳、匯出，並且雲端自動同步**」的程式。
手機、平板、電腦只要打開同一個網址就能看到同一份紀錄；任何裝置新增，其他裝置重新整理就會同步。

---

## 📁 這個資料夾有什麼

| 檔案 | 用途 | 要不要改 |
|---|---|---|
| `index.html` | 主程式 | ❌ 不用改 |
| `config.js` | **雲端同步的設定（要填 2 個值）** | ✅ 要改 |
| `manifest.webmanifest` / `sw.js` | 讓它能「安裝成 App」、可離線 | ❌ 不用改 |
| `icon-*.png` | App 圖示 | ❌ 不用改 |
| `.github/workflows/keepalive.yml` | 每 3 天自動「戳」一下雲端資料庫，避免免費專案被暫停（見下方「雲端保活」） | ❌ 不用改 |

> 即使**完全不設定雲端**，直接用也可以——只是紀錄只會存在「當下這台裝置」（畫面右上角會顯示「本機模式」）。
> 要做到跨裝置同步，請完成下面 **步驟 1 + 步驟 2**。

---

## ✅ 步驟 1：建立免費雲端資料庫（Supabase，約 5 分鐘）

1. 到 <https://supabase.com> → 點 **Start your project** → 用 Google 或 Email 註冊（免費）。
2. 點 **New project**：
   - Name：隨意（例如 `monster-train`）
   - Database Password：自己設一組（記下來即可，平常用不到）
   - Region：選 **Northeast Asia (Tokyo)** 之類離台灣近的
   - 按 **Create new project**，等它跑好（約 1–2 分鐘）。
3. 左側選 **SQL Editor** → **New query** → 把下面整段貼上 → 按 **Run**：

   ```sql
   create table if not exists sessions (
     id uuid primary key default gen_random_uuid(),
     year int,
     date text,
     full_date text,
     content text,
     volume numeric,
     created_at timestamptz default now()
   );
   alter table sessions enable row level security;
   create policy "anon read"   on sessions for select using (true);
   create policy "anon insert" on sessions for insert with check (true);
   create policy "anon delete" on sessions for delete using (true);
   ```
   看到 **Success. No rows returned** 就成功了。

4. 左側選 **Project Settings（齒輪）→ API**，複製這兩個值：
   - **Project URL**（例：`https://abcdefgh.supabase.co`）
   - **anon public** 那把 key（很長一串，開頭通常是 `eyJ...`）

---

## ✅ 步驟 2：把兩個值填進 `config.js`

用記事本／文字編輯器打開 `config.js`，把剛剛複製的兩個值貼進去：

```js
window.MONSTER_CONFIG = {
  SUPABASE_URL: "https://abcdefgh.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJI....(你的 anon key)"
};
```

存檔即可。下次打開 App，右上角會從「本機模式」變成綠燈「已同步」。

---

## ✅ 步驟 3：放上網路，取得固定網址（讓所有裝置都能開）

最簡單的免費做法：**Netlify Drop**

1. 到 <https://app.netlify.com/drop>
2. 把整個 **`怪獸訓練App` 資料夾** 直接拖進網頁。
3. 幾秒後會得到一個網址（例：`https://你的名字.netlify.app`）——這就是你的 App 網址。
4. 手機、電腦、平板都用這個網址開即可。

> 其他選擇：**Cloudflare Pages**、**GitHub Pages** 也可以（都免費、都支援 https）。
> 重點：一定要用 **https 網址**，這樣才能「安裝成 App」並離線使用。

---

## ✅ 步驟 4：在手機上「安裝成 App」

- **iPhone（Safari）**：開啟網址 → 點下方「分享」→「加入主畫面」。
- **Android（Chrome）**：開啟網址 → 右上「⋮」→「安裝應用程式／加到主畫面」。

之後就像一般 App 一樣，從主畫面點開、可離線看舊紀錄。

---

## 🧩 怎麼用

- **訓練日誌**：最近的紀錄排最上面，年份也是最近的在最前面，開啟時停在最近一年。
- **➕ 新增訓練**（手機右下角也有「＋」）：「結構化輸入」分成 **動作｜器材｜次數｜組數｜重量** 五格，存成和原始筆記一樣的寫法（例：`傳統硬舉槓鈴5*3 60 92 92`）。動作和器材可以打字，也可以按右邊的 ▾ 從清單選（動作清單最上面是最近做過的，下面依推、拉、蹲…分組）；選了動作會顯示上次的紀錄、點一下可套用；在重量欄按 Enter 直接新增下一個動作。也可以用「自由格式」或「貼上筆記」。新增後自動上傳雲端。
- **🧩 動作分析**：依動作名稱的關鍵字自動分類——熱身／主訓練、上肢／下肢／核心／全身、推／拉／蹲／髖鉸鏈／轉／走／跳、使用器材，可依年份篩選。分類規則在 `index.html` 的 `EX_PATTERNS`、`EQUIP_RULES`，歸不到的動作會列在最下面。
- **📤 匯入**：把舊的 `怪獸訓練紀錄.csv` 或匯出的 `.json` 拖進來，自動去除重複、批次上傳。
- **📥 匯出 CSV / 💾 匯出 JSON**：把全部紀錄（歷史 + 新增）下載成檔案備份。
- **🗑 刪除**：滑到自己新增的卡片，點右上角垃圾桶（歷史 239 筆為基準資料，不提供刪除）。
- **📋 批次貼上**：整段貼上一段時間的筆記，自動依日期切成多筆（先預覽再匯入）。
- **右上角狀態燈**：綠＝已同步、橘＝本機模式、紅＝同步異常（點一下可重新同步）。
- **自動同步**：恢復網路、或 App 從背景切回來（超過 30 秒）時會自動同步；另一台裝置的新增**與刪除**都會跟上。離線時新增／刪除也沒問題，連上網後自動補上。

> 頁首次數、各年長條圖、年度統計、進步曲線與訓練量圖表，都會把你新增的紀錄一起算進去。

---

## 🔒 關於隱私（請看一下）

這是公開網站，`config.js` 裡的金鑰**任何打開網站的人都看得到**（GitHub repo 也是公開的）。
在目前「不用登入」的設定下，知道金鑰的人理論上可以讀取、新增或刪除雲端紀錄。

- App 已會**檢查雲端資料格式並跳脫顯示內容**，就算有人寫入惡意內容，也不會在你的裝置上執行。
- 但要真正做到「只有我能看、能改」，需要加上 Supabase 帳號登入（Auth）並依使用者隔離資料——需要時再跟我說，我可以幫你升級。
- 建議定期用「匯出 JSON」備份。

---

## 🛠 小提醒

- App 會優先抓網路上的最新版，**改版後重新開啟一次**就會是新版（離線時才用快取）。
- 改版時請把 `sw.js` 最上面的 `VERSION` 加 1（例如 `v2` → `v3`），舊快取會自動清掉。

---

## 💤 雲端保活（避免 Supabase 免費專案被暫停）

Supabase 免費專案**連續 7 天沒有使用就會自動暫停**（2026-10-22 發生過一次）。暫停時 App 會顯示「同步失敗（暫用本機資料）」，資料不會掉，但要到 Supabase dashboard 按 **Resume project**（約 2 分鐘恢復）。

為了不再發生，repo 裡有 GitHub Actions 工作流程 `.github/workflows/keepalive.yml`：

- **每 3 天**（台灣時間約 11:17）自動向資料庫查 1 筆紀錄（只讀，不改資料）。網址與金鑰直接讀 `config.js`，換金鑰不用改它。
- GitHub 規定 repo **60 天沒動靜會停用排程**；工作流程每次跑完會呼叫 GitHub API 重新啟用自己（不產生 commit、不會讓網站重新部署）。
- 想手動跑一次：GitHub repo → **Actions** → 左側 **Supabase keepalive** → **Run workflow**。
- **如果哪天收到 GitHub「Run failed: Supabase keepalive」的通知信**：代表資料庫沒回應（多半是已被暫停），請登入 Supabase dashboard 按 Resume project，再手動跑一次確認變綠。
- 萬一收到「scheduled workflow will be disabled」的通知信，到上面同一頁按 Enable workflow 即可。

---

## 🧪 自動化測試（改程式後跑一次）

在 `怪獸訓練App` 資料夾內執行：

```bash
python3 tests/run_tests.py
```

用 macOS 內建的 JavaScript 引擎直接執行 `index.html` 裡的程式，涵蓋訓練量計算、日期／批次貼上解析、CSV／JSON 匯入匯出、安全性檢查，以及用「假雲端」模擬的同步情境（離線新增、離線刪除、另一台裝置刪除、同時操作不重複…）。**不會連到真正的雲端資料庫。**
