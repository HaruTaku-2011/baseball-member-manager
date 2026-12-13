
// ========================================
// 定数定義
// ========================================

// キャッシュ識別名
const CACHE_PREFIX = "baseball-member-manager-";

// キャッシュバージョン
// アプリ更新時にバージョンを変更する
const CACHE_NAME = CACHE_PREFIX + "v1";

// キャッシュ対象ファイル
const CACHE_FILES = [
    "./",
    "./index.html",
    "./style.css",
    "./app.js",
    "./manifest.json"
];

// ========================================
// インストール処理
// ========================================
self.addEventListener("install", (event) => {

    // オフライン動作に必要なファイルを保存する
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                return cache.addAll(CACHE_FILES);
            })
            .then(() => {
                // 新しいService Workerを有効化する
                return self.skipWaiting();
            })
    );
});

// ========================================
// 有効化処理
// ========================================
self.addEventListener("activate", (event) => {

    event.waitUntil(
        caches.keys()
            .then((cacheNames) => {

                // 本アプリの旧バージョンのキャッシュを削除
                return Promise.all(
                    cacheNames
                        .filter((cacheName) => {
                            return cacheName.startsWith(CACHE_PREFIX)
                                && cacheName !== CACHE_NAME;
                        })
                        .map((cacheName) => {
                            return caches.delete(cacheName);
                        })
                );
            })
            .then(() => {
                // 現在開いているページにも適用する
                return self.clients.claim();
            })
    );
});

// ========================================
// ファイル取得処理
// ========================================
self.addEventListener("fetch", (event) => {

    // GET以外のリクエストは対象外
    if (event.request.method !== "GET") {
        return;
    }

    // 本アプリの範囲外へのリクエストは対象外
    if (!event.request.url.startsWith(self.registration.scope)) {
        return;
    }

    event.respondWith(
        caches.open(CACHE_NAME)
            .then(async (cache) => {

                // キャッシュからファイルを取得する
                const response = await cache.match(event.request);

                // キャッシュが存在する場合
                if (response) {
                    return response;
                }

                // キャッシュが存在しない場合は
                // ネットワークから取得する
                return fetch(event.request);
            })
    );
});
