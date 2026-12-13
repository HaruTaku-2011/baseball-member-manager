
// ========================================
// 定数定義
// ========================================
const DB_NAME = "BaseballMemberManager";
const DB_VERSION = 1;
const STORE_NAME = "TestData";

// ========================================
// 変数定義
// ========================================
let db = null;

// ========================================
// 初期化処理
// ========================================
document.addEventListener("DOMContentLoaded", async () => {

    // ネットワーク状態の表示
    updateNetworkStatus();

    // ネットワーク状態変更イベントの登録
    window.addEventListener("online", updateNetworkStatus);
    window.addEventListener("offline", updateNetworkStatus);

    // ボタンイベントの登録
    document.getElementById("saveButton")
        .addEventListener("click", saveData);

    document.getElementById("loadButton")
        .addEventListener("click", loadData);

    // データベースの初期化
    try {
        await initializeDB();
        document.getElementById("dbStatus").textContent =
            "初期化成功";
    } catch (error) {
        document.getElementById("dbStatus").textContent =
            "初期化失敗";
        console.error(error);
    }

    // Service Workerの登録
    registerServiceWorker();
});

// ========================================
// ネットワーク状態表示
// ========================================
function updateNetworkStatus() {

    const status = document.getElementById("networkStatus");

    if (navigator.onLine) {
        status.textContent = "オンライン";
        status.style.color = "green";
    } else {
        status.textContent = "オフライン";
        status.style.color = "red";
    }
}

// ========================================
// データベース初期化
// ========================================
function initializeDB() {

    return new Promise((resolve, reject) => {

        const request = indexedDB.open(DB_NAME, DB_VERSION);

        // 初回作成・バージョン更新時
        request.onupgradeneeded = (event) => {

            const database = event.target.result;

            if (!database.objectStoreNames.contains(STORE_NAME)) {
                database.createObjectStore(STORE_NAME, {
                    keyPath: "id"
                });
            }
        };

        // 初期化成功
        request.onsuccess = (event) => {
            db = event.target.result;
            resolve();
        };

        // 初期化失敗
        request.onerror = () => {
            reject(request.error);
        };
    });
}

// ========================================
// データ保存
// ========================================
function saveData() {

    if (!db) {
        alert("データベースが初期化されていません。");
        return;
    }

    const value = document.getElementById("inputData").value;

    const transaction =
        db.transaction(STORE_NAME, "readwrite");

    const store = transaction.objectStore(STORE_NAME);

    store.put({
        id: 1,
        value: value
    });

    // 保存完了
    transaction.oncomplete = () => {
        alert("データを保存しました。");
    };

    // 保存失敗
    transaction.onerror = () => {
        alert("データの保存に失敗しました。");
    };

    transaction.onabort = () => {
        console.error("保存処理が中断されました。");
    };
}

// ========================================
// データ読み込み
// ========================================
function loadData() {

    if (!db) {
        alert("データベースが初期化されていません。");
        return;
    }

    const transaction =
        db.transaction(STORE_NAME, "readonly");

    const store = transaction.objectStore(STORE_NAME);

    const request = store.get(1);

    // 読み込み成功
    request.onsuccess = () => {

        if (request.result) {
            document.getElementById("inputData").value =
                request.result.value;

            alert("データを読み込みました。");
        } else {
            alert("保存データがありません。");
        }
    };

    // 読み込み失敗
    request.onerror = () => {
        alert("データの読み込みに失敗しました。");
    };
}

// ========================================
// Service Worker登録
// ========================================
async function registerServiceWorker() {

    const status = document.getElementById("swStatus");

    if (!("serviceWorker" in navigator)) {
        status.textContent = "未対応";
        return;
    }

    try {
        await navigator.serviceWorker.register("./sw.js");

        // Service Workerの有効化を確認
        await navigator.serviceWorker.ready;

        status.textContent = "登録・有効化成功";
        status.style.color = "green";

    } catch (error) {
        status.textContent = "登録失敗";
        status.style.color = "red";
        console.error(error);
    }
}
