# 從白天走進夜晚｜公館 → 師大散步路線互動地圖

大學入門期末報告。從師大學二舍走到師大圖書館總館，全長 4.69 公里，16 個地點、46 張照片。路線顏色照天色漸變：藍天 → 夕陽 → 晚霞 → 暮色 → 夜晚路燈。

## 成品

| 檔案 | 用途 |
| --- | --- |
| `deliverables/intro-1080p.mp4` | 開場動畫，1920×1080、30fps、H.264，約 21 秒（最後 1 秒停在封面）。放在 Canva 第 1 頁 |
| `deliverables/散步路線-從白天走進夜晚.pptx` | 18 頁 16:9 簡報，可匯入 Canva |
| `deliverables/cover-last-frame.png` | 影片最後一格，也是簡報封面 |
| `dist/`（執行 `npm run build` 後產生） | 互動網頁 |

## 本機開啟網頁

需要 Node.js 20 以上。

```bash
cd walk-map
npm install
npm run dev
```

打開終端機顯示的網址（通常是 http://localhost:5173 ）。要看正式版本可以改用 `npm run build && npm run preview`。
`dist/index.html` 不能直接雙擊打開，一定要透過伺服器。

網址參數：`#s=5` 直接打開第 5 站，例如 `http://localhost:5173/#s=5`。

### 操作方式

- 開場動畫：按 **Esc**、空白鍵，或拖一下地圖就會跳過；右上角「重播開場」或按 **R** 可以重播。
- 點地圖上的編號或底部時間軸：鏡頭飛到那一站，照片抽屜從右側滑出（手機從底部升起）。
- 抽屜裡：**← →** 翻照片，翻到最後一張會接到下一站；**[ ]** 或 PageUp/PageDown 換站；點大圖開燈箱。
- 燈箱：**← →** 依序看完全部 46 張，**Esc** 關閉。手機可以左右滑。
- 系統開了「減少動態效果」(prefers-reduced-motion) 時，會略過開場動畫，鏡頭改成直接跳轉。

## 部署

### GitHub Pages（已經附上設定）

1. 把這個分支合併到 `main`。
2. GitHub repo → **Settings → Pages → Build and deployment → Source** 選 **GitHub Actions**。
3. `.github/workflows/walk-map-pages.yml` 會在 `walk-map/` 有變更時自動建置並發布。要手動執行，到 **Actions → Deploy walk map to GitHub Pages → Run workflow**。
4. 網址會是 `https://billlingsley.github.io/storage/`。

### Vercel

1. 在 Vercel 匯入這個 GitHub repo。
2. **Root Directory** 設成 `walk-map`，Framework Preset 會自動判斷為 Vite（Build Command `npm run build`、Output Directory `dist`）。
3. Deploy。如果網址跟上面不同，記得用 `npm run deck -- --url 你的網址` 重新產生簡報，或在 Canva 改按鈕連結。

## 換成真正的照片

目前 `public/photos/` 裡是**示意圖**（有標檔名，比例和真實照片一樣是直式／橫式混合）。拿到 `大學入門期末照片.zip` 後：

```bash
cd walk-map
node scripts/photos.mjs "/path/to/大學入門期末照片.zip"   # 產生 1600px 大圖、420px 縮圖，自動轉正、去除 EXIF
npm run build
npm run video     # 約 6–7 分鐘，重錄 MP4 和封面
npm run deck      # 重新產生 PPTX
```

也可以把照片資料夾的路徑傳給 `photos.mjs`，不一定要 zip。

## 重新產生路線

```bash
npm run route
```

`scripts/route.mjs` 用 OSRM 步行路由（routing.openstreetmap.de/routed-foot）把兩段途經點串成路線，接著把進出途經點時「原路折返」的小支線切掉（單邊 160 公尺以內）。路線一進出 7-ELEVEN 博源的那段約 115 公尺折返因此被去掉。
地點 4、6、9、15 沒有自己的途經點：第 4 站放在臺大太子學舍 B 棟，第 6 站放在第 5、7 站沿路的中點（思源街園區圍牆邊），第 9、15 站放在前後兩站的中點。

## 錄影與簡報的原理

- 開場動畫完全由時間 `t` 驅動（`src/story.ts`）。`?record` 模式會提供 `window.__frame(t)`，`scripts/record.mjs` 用 Playwright 一格一格設定時間、等地圖載入完成後截圖，再交給 ffmpeg（`-preset veryfast`）。所以每次錄出來的畫面都一樣。
- `?still=overview`、`?still=station&i=N` 產生簡報用的總地圖和小地圖。
- 錄影和簡報需要 Playwright 加 Chromium：`npm i -D playwright && npx playwright install chromium`，另外還要裝 ffmpeg。

## 技術與資料來源

Vite + TypeScript、MapLibre GL JS、OpenFreeMap 向量圖磚（© OpenMapTiles © OpenStreetMap contributors）、OSRM、Noto Sans TC 和 Sora（@fontsource）、pptxgenjs、sharp。
