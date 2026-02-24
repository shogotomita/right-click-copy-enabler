# Right Click + Copy Enabler

サイトによる右クリック禁止・テキスト選択禁止を解除し、通常取得できない画像の抽出も可能にするブラウザ拡張機能。

## 機能

- **🖱️ 右クリック有効化** — サイトが無効化した右クリックメニューを復元
- **🖼️ 画像抽出** — CSS背景画像・canvas・video poster など、通常保存できない画像を右クリックメニューから抽出
- **📋 テキストコピー有効化** — テキスト選択・コピーの禁止を解除

すべての機能を **サイトごと × 機能ごと** に ON/OFF 設定可能。

## 対応ブラウザ

- Google Chrome / Brave（Manifest V3）
- Mozilla Firefox（Manifest V3、v109+）

## インストール

### Chrome / Brave

1. このリポジトリを clone または ZIP ダウンロード
2. `chrome://extensions` を開く
3. 右上の「デベロッパーモード」を有効化
4. 「パッケージ化されていない拡張機能を読み込む」をクリック
5. ダウンロードしたフォルダを選択

### Firefox

1. このリポジトリを clone または ZIP ダウンロード
2. `about:debugging#/runtime/this-firefox` を開く
3. 「一時的なアドオンを読み込む」をクリック
4. フォルダ内の `manifest.json` を選択

> ⚠️ Firefox の一時的なアドオンはブラウザを閉じると無効化されます。永続的に使用するには Firefox Developer Edition で `about:config` → `xpinstall.signatures.required` → `false` に設定してください。

## 使い方

1. ツールバーの拡張アイコンをクリック
2. 現在のサイトに対して有効にしたい機能をトグル
3. 画像抽出は右クリックメニューの「画像を抽出」から

## 設定

| 設定 | 説明 |
|-----|------|
| グローバル ON/OFF | 全サイトで拡張を一括有効/無効 |
| 右クリック有効化 | サイトごとに ON/OFF |
| 画像抽出 | サイトごとに ON/OFF |
| テキストコピー | サイトごとに ON/OFF |

## ライセンス

MIT License
