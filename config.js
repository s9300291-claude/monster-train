/* ============================================================
   怪獸訓練紀錄 — 雲端同步設定
   ------------------------------------------------------------
   跨裝置同步把紀錄存在你 Google 雲端硬碟裡的試算表
   （試算表裡的 Apps Script 程式在 gas/Code.gs，設定步驟見 README_設定與部署.md）。

   GAS_URL 填 Apps Script「網頁應用程式」的網址（https://script.google.com/macros/s/…/exec）。
   留空時 App 仍可正常使用，只是紀錄只存在「這台裝置」。

   這個網址是公開的，資料靠「同步密碼」保護：密碼不寫在這裡，
   每台裝置第一次同步時自己輸入（只存在那台裝置）。
   ============================================================ */
window.MONSTER_CONFIG = {
  GAS_URL: "https://script.google.com/macros/s/AKfycbz47l68143OKtlBRF7GlX1YWmADvrZx-M6VZCdivg75Qcd7eNohp2QavhVmufy3WDev/exec"
};
