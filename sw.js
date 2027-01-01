/**
 * ============================================================
 * ファイル名：sw.js
 * 概要      ：サービスワーカー制御処理
 *
 * アプリケーションの動作に必要なファイルをキャッシュし、
 * ネットワーク未接続状態でも使用可能とする。
 *
 * アプリケーション更新時には新しいキャッシュを生成し、
 * 不要となった旧バージョンのキャッシュを削除する。
 * ============================================================
 */


/* ============================================================
 * キャッシュ関連定義
 * ============================================================ */

// キャッシュ名の共通接頭辞
const CACHE_PREFIX = "baseball-member-manager-";

// キャッシュバージョン
// アプリケーションのファイルを更新した場合は変更すること。
const CACHE_VERSION = "v13.2";

// キャッシュ名
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;


/* ============================================================
 * キャッシュ対象ファイル定義
 *
 * オフライン動作に必要なファイルを指定する。
 * 新規ファイルを追加した場合は本定義にも追加すること。
 * ============================================================ */

const CACHE_FILES = [

    "./",
    "./index.html",
    "./style.css",
    "./manifest.json",

    // JavaScriptファイル
    "./app.js",
    "./constants.js",
    "./db.js",
    "./players.js",
    "./games.js",
    "./order.js",
    "./substitution.js",
    // グラウンド背景画像
    "./field-dome.png",
    "./field-dome-playing.png",

    // 選手表示画像
    "./player-default.png",
    "./player-field.png"
];

/* ============================================================
 * インストールイベント処理
 *
 * サービスワーカーの初回登録時、または更新時に実行される。
 * ============================================================ */

self.addEventListener("install", (event) => {

    event.waitUntil(

        (async () => {

            // 新しいバージョンのキャッシュを生成する。
            const cache = await caches.open(CACHE_NAME);

            // キャッシュ対象ファイルの取得要求を生成する。
            // reloadを指定することで、ブラウザのHTTPキャッシュ
            // に残っている古いファイルの使用を抑止する。
            const requests = CACHE_FILES.map((file) => {

                return new Request(file, {
                    cache: "reload"
                });
            });

            // 全対象ファイルをキャッシュへ登録する。
            // ファイル取得に失敗した場合は、
            // サービスワーカーのインストールも失敗となる。
            await cache.addAll(requests);

            // 新しいサービスワーカーを待機状態にせず、
            // 有効化処理へ移行させる。
            await self.skipWaiting();

        })()
    );
});


/* ============================================================
 * 有効化イベント処理
 *
 * 新しいサービスワーカーが有効化される際に実行される。
 * ============================================================ */

self.addEventListener("activate", (event) => {

    event.waitUntil(

        (async () => {

            // 保存されているキャッシュ名を全件取得する。
            const cacheNames = await caches.keys();

            for (const cacheName of cacheNames) {

                // 本アプリケーションのキャッシュであり、
                // 現在使用するバージョンと異なる場合に削除する。
                // 他のアプリケーションのキャッシュは削除しない。
                if (cacheName.startsWith(CACHE_PREFIX) &&
                    cacheName !== CACHE_NAME) {

                    await caches.delete(cacheName);
                }
            }

            // 現在開いている対象画面にも
            // 新しいサービスワーカーを適用する。
            await self.clients.claim();

        })()
    );
});


/* ============================================================
 * ファイル取得イベント処理
 *
 * アプリケーションからファイル取得要求が発生した場合、
 * キャッシュ済みファイルを優先して返却する。
 *
 * キャッシュに存在しない場合はネットワークから取得する。
 * ============================================================ */

self.addEventListener("fetch", (event) => {

    const request = event.request;


    /* --------------------------------------------------------
     * 処理対象チェック
     * -------------------------------------------------------- */

    // GET以外の通信は処理対象外とする。
    if (request.method !== "GET") {
        return;
    }

    // 本アプリケーションの管理範囲外は処理対象外とする。
    if (!request.url.startsWith(self.registration.scope)) {
        return;
    }


    /* --------------------------------------------------------
     * ファイル取得処理
     * -------------------------------------------------------- */

    event.respondWith(

        (async () => {

            // 現在使用するキャッシュを取得する。
            const cache = await caches.open(CACHE_NAME);


            /* ------------------------------------------------
             * アプリケーション起動時の処理
             *
             * URLに追加パラメータが付与されていても、
             * キャッシュ済みのindex.htmlを使用可能とする。
             * ------------------------------------------------ */

            if (request.mode === "navigate") {

                const url = new URL(request.url);

                const scopeUrl =
                    new URL(self.registration.scope);

                // アプリケーションのルートURL、
                // またはindex.htmlへのアクセスを判定する。
                if (url.pathname === scopeUrl.pathname ||
                    url.pathname ===
                    scopeUrl.pathname + "index.html") {

                    const response =
                        await cache.match("./index.html");

                    if (response) {
                        return response;
                    }
                }
            }


            /* ------------------------------------------------
             * キャッシュ検索処理
             * ------------------------------------------------ */

            const cachedResponse =
                await cache.match(request);

            // キャッシュに存在する場合は、
            // ネットワークアクセスを行わずに返却する。
            if (cachedResponse) {
                return cachedResponse;
            }


            /* ------------------------------------------------
             * ネットワーク取得処理
             *
             * キャッシュに存在しない場合は、
             * 通常のネットワークアクセスを行う。
             * ------------------------------------------------ */

            return fetch(request);

        })()
    );
});