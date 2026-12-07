# 天際 Skyline

預測台灣各景點什麼時候、哪裡能看到好看的日出、夕陽、雲海、星空與夜景。

- **網頁版 App（PWA）**：https://greathankyun.github.io/skyline/
- **iOS**：準備上架 App Store（打包流程見 `.github/workflows/ios.yml`）
- **Android 安裝檔**：[Releases → android-latest](https://github.com/greathankyun/skyline/releases/tag/android-latest) 下載 `Skyline.apk`
- 規劃書：[`docs/plan.html`](docs/plan.html)（線上版：https://claude.ai/artifact/4kxtecH3QpNBzWr4WWiQPx）。技術架構以本 README 為準：規劃書寫的 Flutter + FastAPI 沒有採用，實際做法是 Expo 加 GitHub Pages 靜態部署。

## 架構

```
GitHub Actions（每 6 小時）
  phase0/predict.py ── Open-Meteo（ECMWF IFS 0.25°、ECMWF ENS 51 成員、CAMS 空品）
        │                 └ 合併成少數幾批多座標請求，光路取樣點對齊 0.25° 網格
        ├─ data.json ──────────→ GitHub Pages（PWA 與 Android App 讀取）
        ├─ notify.py ──────────→ ntfy.sh 推播（分數大漲時）
        └─ archive 分支：前一天的預測（命中率驗證）＋每次完整原始預測（raw/，含模型版本）
App（Expo / React Native，同一份程式碼產出 PWA 與 Android）
  「我的位置」在裝置上即時計算（app/src/lib/model.ts，規則與 predict.py 相同）
```

## App 功能（`app/`）

Atmospheric Dark 設計。手機用底部導覽，寬度 ≥ 900 用左側導覽與多欄排版。

- **首頁**：我的位置的日出、夕陽卡、今日最高分、觀賞機率、氣象條件、推薦景點、景點即時畫面、其他景觀第一名（星空、夜景、雲海、流星雨）、7 日趨勢、景點排行、季節景觀、地圖
- **景點排行**：7 天日期 × 類型（全部、日出、夕陽、雲海、星空、夜景、流星雨）× 地區；排序可選分數、很美機率、時間、離我最近；熱力表。整頁都接近 0 分時改成一句摘要，並指出這週最有機會的一天
- **地圖探索**：網頁版用 Leaflet（CARTO 深色底圖、OpenStreetMap 資料），Android 用 WebView 顯示同一張地圖，離線時改用示意地圖；顯示太陽方位線
- **觀測計畫**：收藏景點（只存在裝置上）、一週最佳時段
- **我的**：門檻與偏好、ntfy 推播訂閱、與事後分析一致率、資料來源、隱私權政策與模型版本
- **景點詳細頁**：分數與摘要、機率與預測信心、即時畫面（有公開直播的景點）、開車時間（OSRM）、衛星雲圖與雷達（中央氣象署）、高山風險、拍攝建議、光線時間軸（黃金與藍調時刻、月相）、一晚行程（夜景、星空、銀河、流星雨）、光路低雲剖面、與事後分析一致率、3D 景色示意（真實地形加實際太陽、月亮位置，雲海、星空、夜景燈光為示意，`app/scene3d/`）、加入行事曆、分享、導航
- **更新與資料狀態**：網頁有新版會自動載入；App 與網頁都會顯示「有新版本」；預測超過 9 小時沒更新，或有景點沿用上次預測時，頁首會提示

尚未完成（介面上標示「尚未啟用」）：觀測紀錄與使用者回報、歷史實況、帳號與收藏雲端同步、App 內推播（目前推播要用 ntfy App 訂閱）。

### 預測內容

| 項目 | 怎麼算 | 性質 |
|---|---|---|
| 日出／夕陽分數 0–100 | `100 × 光路 L × 畫布 C × 空氣 A × 本地遮蔽 B × 高度 H × 事件 E`，標題分數取決定性預報與系集中位數各半 | 景觀品質評分 |
| 很美／火燒雲／被遮住機率 | 51 個系集成員中，分數 ≥60、≥80、<15 的比例 | 未經校正的系集比例 |
| 預測信心 高／中／低 | 預報時效（幾天後）＋系集分數範圍 p10–p90 的寬度（`app/src/lib/confidence.ts`） | 和分數、機率分開顯示 |
| 雲海指數 0–100 | 腳下低雲越厚、上方越晴、山頂沒被雲包住越高（只用低雲量與山頂濕度） | 指數，不是機率 |
| 星空分數 | 天色暗度 ×（1−雲量）× 月光扣分 × 光害（依地點類型粗估的 Bortle 等級） | 指數 |
| 夜景通透度 | 100 − 低雲量 | 指數 |
| 流星雨 | ZHR × 輻射點高度 × 星空條件；極大日依 IMO 年曆 | 估計 |
| 與事後分析一致率 | 前一天的預測 vs. 用 Open-Meteo 事後分析雲量回算的分數 | 模型與事後分析的一致率，不是真實天空 |

模型版本寫在 `data.json` 的 `model_version`（`phase0/predict.py` 的 `MODEL_VERSION`）。改公式、取樣方式或資料來源時要一起更新。

### 程式結構

| 檔案 | 內容 |
|---|---|
| `App.tsx` | 導覽、頁首、版面 |
| `src/theme.tsx` | 設計系統、顏色、圖片 |
| `src/data.tsx` | 資料下載與快取、收藏、我的位置 |
| `src/lib/model.ts` | 型別、裝置端預測（我的位置） |
| `src/lib/astro.ts` | 太陽、月亮、銀河的天文計算 |
| `src/home.tsx` | 首頁 |
| `src/screens.tsx` | 排行、地圖、計畫、我的、詳細頁 |
| `src/widgets.tsx`、`src/parts.tsx` | 共用元件 |
| `src/extras.tsx` | 光線時間軸、分享、熱力表、一週最佳 |
| `src/unique.tsx` | 夜景星空、景觀排行、流星雨、季節景觀、命中率、風險、開車、即時觀測、推播、即時畫面 |
| `src/livecams.ts`、`src/livecam*.tsx` | 即時畫面清單與播放器 |
| `src/update.tsx` | 新版本與資料過期提示 |
| `src/realmap*`、`src/map.tsx` | 真實地圖與示意地圖 |

```bash
cd app
npm install
npx expo start          # 手機裝 Expo Go 掃 QR code 即可預覽
npx tsc --noEmit        # 型別檢查
npx expo export --platform web && node scripts/pwa.mjs   # 產生 PWA 到 app/dist
```

## 預測程式（`phase0/`）

- `spots.json`：43 個景點（座標、海拔、日出或夕陽、適合的景觀類型 `views`、光害估計 `bortle`）
- `predict.py`：產生 `data.json`。只用 Python 標準函式庫。
- `notify.py`：比較前後兩次預測，分數大漲時發 ntfy 推播
- `tests/`：離線測試，用假的 Open-Meteo 回應，不需要網路

```bash
python3 -m unittest discover -s phase0/tests          # 測試
python3 phase0/predict.py out_dir [archive_dir]        # 產生 out_dir/data.json；給 archive_dir 時順便存檔與驗證
```

`dashboard/` 是 Phase 0 的舊看板，已停止更新。

## 自動化（`.github/workflows/`）

- `ci.yml`：每個 PR 跑預測模型測試、TypeScript 型別檢查、網頁版建置
- `pages.yml`：推到 main 或每 6 小時，建置 PWA、測試並執行 `predict.py`、發推播、存檔到 `archive` 分支、部署到 GitHub Pages
- `android.yml`：app 程式有變動時打包 Android APK，發布到 `android-latest` release
- `ios.yml`：app 程式有變動時打包 iOS 版；設定好 App Store Connect API 金鑰（`ASC_KEY_ID`、`ASC_ISSUER_ID`、`ASC_KEY_P8`、`APPLE_TEAM_ID`）後，用雲端簽章自動上傳到 TestFlight

## 資料來源與授權

- 天氣：[Open-Meteo](https://open-meteo.com/)（ECMWF、CAMS）。免費 API 只限非商業使用，商業化前要改用付費方案或自架。
- 地圖：OpenStreetMap 貢獻者、CARTO
- 衛星雲圖與雷達：中央氣象署
- 路線：OSRM 公開服務
- 景點照片：Wikimedia Commons（作者與授權見 `app/src/photos.ts`）
- 即時畫面：各來源單位在 YouTube 的公開直播（見 `app/src/livecams.ts`）

隱私權政策：https://greathankyun.github.io/skyline/privacy.html ・支援頁：https://greathankyun.github.io/skyline/support.html（原始檔在 `app/public/`）。

App Store 上架前，iPhone 可以用 Safari 開網頁版，按「分享 → 加入主畫面」。
