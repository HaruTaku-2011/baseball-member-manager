/**
 * ============================================================
 * ファイル名：db.js
 * 概要      ：データベース共通制御
 *
 * IndexedDBへのアクセス処理を一元管理する。
 * 選手マスタおよび試合情報の登録・更新・削除・取得を
 * 行うための共通関数を提供する。
 * ============================================================
 */

import {
    DB_NAME,
    DB_VERSION,
    STORE_PLAYERS,
    STORE_GAMES
} from "./constants.js";


/* ============================================================
 * 内部変数
 * ============================================================ */

// データベース接続用Promise
// 接続処理を共有することで、複数の処理から同時に
// 接続要求が発生しても重複して接続しないようにする。
let dbPromise = null;


/* ============================================================
 * データベース接続処理
 * ============================================================ */

/**
 * 概要   ：データベースへの接続を行う。
 *          初回接続時またはバージョン変更時には、
 *          必要なオブジェクトストアを作成する。
 *
 * 引数   ：なし
 * 戻り値 ：Promise<IDBDatabase>
 */
export function openDatabase() {

    // 接続済み、または接続処理中の場合は、既存の接続用Promiseを返却する。
    if (dbPromise !== null) {
        return dbPromise;
    }

    dbPromise = new Promise((resolve, reject) => {

        // データベース接続要求
        const request = indexedDB.open(DB_NAME, DB_VERSION);


        /* ----------------------------------------------------
         * データベース構成変更時の処理
         *
         * DBが存在しない場合、またはDB_VERSIONが
         * 保存済みのバージョンより大きい場合に実行される。
         * ---------------------------------------------------- */
        request.onupgradeneeded = (event) => {

            const db = event.target.result;

            // 選手マスタが存在しない場合は新規作成する。
            // 背番号（number）を主キーとする。
            if (!db.objectStoreNames.contains(STORE_PLAYERS)) {

                db.createObjectStore(STORE_PLAYERS, {
                    keyPath: "number"
                });
            }

            // 試合情報が存在しない場合は新規作成する。
            // 試合ID（gameId）を主キーとし、新規登録時に自動採番する。
            if (!db.objectStoreNames.contains(STORE_GAMES)) {

                db.createObjectStore(STORE_GAMES, {
                    keyPath: "gameId",
                    autoIncrement: true
                });
            }
        };


        /* ----------------------------------------------------
         * データベース接続成功時の処理
         * ---------------------------------------------------- */
        request.onsuccess = (event) => {

            const db = event.target.result;

            // 別画面などからDBのバージョン変更が要求された場合は、現在の接続を閉じる。
            db.onversionchange = () => {
                db.close();
                dbPromise = null;
            };

            // 接続成功を通知する。
            resolve(db);
        };


        /* ----------------------------------------------------
         * データベース接続失敗時の処理
         * ---------------------------------------------------- */
        request.onerror = () => {

            // 接続エラーを呼び出し元へ通知する。
            reject(request.error);
        };


        /* ----------------------------------------------------
         * データベース構成変更が保留された場合の処理
         *
         * 別タブなどが旧バージョンのDBに接続している場合、
         * バージョン更新が保留されることがある。
         * ---------------------------------------------------- */
        request.onblocked = () => {

            console.warn(
                "DBの更新が保留されています。" +
                "他のアプリ画面を閉じてください。"
            );
        };

    }).catch((error) => {

        // 接続失敗時は再接続できるように初期化する。
        dbPromise = null;

        // エラーを呼び出し元へ通知する。
        throw error;
    });

    return dbPromise;
}


/* ============================================================
 * トランザクション共通制御処理
 * ============================================================ */

/**
 * 概要   ：指定されたオブジェクトストアに対して
 *          トランザクションを生成し、DB操作を実行する。
 *
 * 引数   ：storeName - 操作対象のストア名
 *          mode      - アクセスモード
 *                      readonly  : 読み取り専用
 *                      readwrite : 読み書き可能
 *          operation - 実行するDB操作（関数）
 *
 * 戻り値 ：Promise
 *          DB操作の実行結果
 *
 * 備考   ：operation内のDB操作は同期的に要求すること。
 *          トランザクション完了後に成功を通知する。
 */
async function runTransaction(storeName, mode, operation) {

    // データベース接続を取得する。
    const db = await openDatabase();

    return new Promise((resolve, reject) => {

        // トランザクションを生成する。
        const transaction = db.transaction(storeName, mode);

        // 操作対象のオブジェクトストアを取得する。
        const store = transaction.objectStore(storeName);

        // DB操作要求の保持用変数
        let request;


        /* ----------------------------------------------------
         * トランザクション正常終了時の処理
         *
         * 個々の操作が成功した時点ではなく、
         * トランザクション全体が完了した時点で
         * 呼び出し元へ成功を通知する。
         * ---------------------------------------------------- */
        transaction.oncomplete = () => {

            // DB操作要求が存在する場合は結果を返却する。
            // 結果を必要としない操作の場合はundefinedを返す。
            resolve(request ? request.result : undefined);
        };


        /* ----------------------------------------------------
         * トランザクション異常終了時の処理
         *
         * DB操作中にエラーが発生して中断された場合、
         * エラー内容を呼び出し元へ通知する。
         * ---------------------------------------------------- */
        transaction.onabort = () => {

            reject(
                transaction.error ||
                new Error("DB処理が中断されました。")
            );
        };


        /* ----------------------------------------------------
         * 指定されたDB操作の実行
         * ---------------------------------------------------- */
        try {

            request = operation(store);

        } catch (error) {

            // 例外発生時はトランザクションを中断する。
            // 途中まで実行された更新も取り消される。
            transaction.abort();

            reject(error);
        }
    });
}


/* ============================================================
 * データ全件取得処理
 * ============================================================ */

/**
 * 概要   ：指定されたストアの全データを取得する。
 *
 * 引数   ：storeName - 取得対象のストア名
 * 戻り値 ：Promise<Array>
 *          データが存在しない場合は空配列
 */
export function getAllRecords(storeName) {

    return runTransaction(
        storeName,
        "readonly",
        (store) => store.getAll()
    );
}


/* ============================================================
 * データ単件取得処理
 * ============================================================ */

/**
 * 概要   ：指定された主キーのデータを取得する。
 *
 * 引数   ：storeName - 取得対象のストア名
 *          key       - 取得対象の主キー
 *
 * 戻り値 ：Promise<Object>
 *          対象データが存在しない場合はundefined
 */
export function getRecord(storeName, key) {

    return runTransaction(
        storeName,
        "readonly",
        (store) => store.get(key)
    );
}


/* ============================================================
 * データ新規登録処理
 * ============================================================ */

/**
 * 概要   ：指定されたストアにデータを新規登録する。
 *
 * 引数   ：storeName - 登録対象のストア名
 *          data      - 登録データ
 *
 * 戻り値 ：Promise
 *          登録されたデータの主キー
 *
 * 備考   ：同一の主キーが既に存在する場合はエラーとなる。
 */
export function addRecord(storeName, data) {

    return runTransaction(
        storeName,
        "readwrite",
        (store) => store.add(data)
    );
}


/* ============================================================
 * データ登録・更新処理
 * ============================================================ */

/**
 * 概要   ：指定されたストアのデータを登録・更新する。
 *          同一の主キーが存在する場合は上書きする。
 *          存在しない場合は新規登録する。
 *
 * 引数   ：storeName - 更新対象のストア名
 *          data      - 登録・更新データ
 *
 * 戻り値 ：Promise
 *          登録・更新されたデータの主キー
 */
export function putRecord(storeName, data) {

    return runTransaction(
        storeName,
        "readwrite",
        (store) => store.put(data)
    );
}


/* ============================================================
 * データ削除処理
 * ============================================================ */

/**
 * 概要   ：指定された主キーのデータを削除する。
 *
 * 引数   ：storeName - 削除対象のストア名
 *          key       - 削除対象の主キー
 *
 * 戻り値 ：Promise<void>
 *
 * 備考   ：対象データが存在しない場合も正常終了する。
 */
export function deleteRecord(storeName, key) {

    return runTransaction(
        storeName,
        "readwrite",
        (store) => store.delete(key)
    );
}


/* ============================================================
 * データ全件置き換え処理
 * ============================================================ */

/**
 * 概要   ：指定されたストアの既存データを全件削除し、
 *          引数で指定されたデータを新規登録する。
 *
 * 引数   ：storeName - 更新対象のストア名
 *          records   - 登録データ配列
 *
 * 戻り値 ：Promise<void>
 *
 * 備考   ：選手マスタの一括保存やインポート時に使用する。
 *          削除と登録を同一トランザクション内で行うため、
 *          途中で処理に失敗した場合は全操作が取り消される。
 *          呼び出し元でデータの妥当性を確認すること。
 */
export function replaceAllRecords(storeName, records) {

    return runTransaction(
        storeName,
        "readwrite",
        (store) => {

            // 既存データを全件削除する。
            store.clear();

            // 指定されたデータを順次登録する。
            for (const record of records) {

                store.add(record);
            }
        }
    );
}