/**
 * ============================================================
 * ファイル名：players.js
 * 概要      ：選手マスタ管理処理
 *
 * 選手情報の生成・取得・検索・保存を行う。
 * また、入学年度から現在の学年を算出する処理や、
 * 画面表示用の選手名を生成する処理を提供する。
 * ============================================================
 */

import {
    STORE_PLAYERS,
    GRADE_MIN,
    GRADE_MAX,
    GRADE_NAMES,
    SCHOOL_YEAR_START_MONTH
} from "./constants.js";

import {
    getAllRecords,
    replaceAllRecords
} from "./db.js";

import {
    getTodayDate,
    registerGame,
    loadGames,
    deleteGame
} from "./games.js";

/* ============================================================
 * 現在年度取得処理
 * ============================================================ */

/**
 * 概要   ：指定された日付の年度を取得する。
 *          年度の切り替えは4月1日とする。
 *
 * 引数   ：date - 年度算出対象の日付
 *                 省略時は現在日付
 *
 * 戻り値 ：年度（西暦）
 *
 * 例     ：2027年3月31日 → 2026年度
 *          2027年4月 1日 → 2027年度
 */
export function getSchoolYear(date = new Date()) {

    // 西暦年を取得する。
    const year = date.getFullYear();

    // JavaScriptのgetMonth()は0～11を返すため、1を加算して1～12の値に変換する。
    const month = date.getMonth() + 1;

    // 年度切り替え月より前の場合は前年度とする。
    if (month < SCHOOL_YEAR_START_MONTH) {
        return year - 1;
    }

    return year;
}


/* ============================================================
 * 入学年度算出処理
 * ============================================================ */

/**
 * 概要   ：登録時の学年から小学校入学年度を算出する。
 *
 * 引数   ：grade - 登録時の学年
 *          date  - 算出基準日（省略時は現在日付）
 *
 * 戻り値 ：小学校入学年度（西暦）
 */
export function getEnrollmentYear(grade, date = new Date()) {

    // 学年の妥当性を確認する。
    if (!Number.isInteger(grade) ||
        grade < GRADE_MIN ||
        grade > GRADE_MAX) {

        throw new Error("学年の指定が正しくありません。");
    }

    // 現在年度を取得する。
    const schoolYear = getSchoolYear(date);

    // 現在年度と学年から入学年度を算出する。
    // 幼児の場合も同一の計算式で算出できる。
    return schoolYear - grade + 1;
}


/* ============================================================
 * 現在学年算出処理
 * ============================================================ */

/**
 * 概要   ：選手の入学年度から現在の学年を算出する。
 *
 * 引数   ：player - 選手情報
 *          date   - 算出基準日（省略時は現在日付）
 *
 * 戻り値 ：学年
 *
 * 備考   ：年度が変わってもDBの更新は不要。
 *          表示時に本処理を実行して学年を算出する。
 */
export function getCurrentGrade(player, date = new Date()) {

    // 現在年度を取得する。
    const schoolYear = getSchoolYear(date);

    // 入学年度から現在の学年を算出する。
    return schoolYear - player.enrollmentYear + 1;
}


/* ============================================================
 * 学年表示名称取得処理
 * ============================================================ */

/**
 * 概要   ：画面表示用の学年名称を取得する。
 *
 * 引数   ：player - 選手情報
 *          date   - 算出基準日（省略時は現在日付）
 *
 * 戻り値 ：学年表示名称
 */
export function getGradeName(player, date = new Date()) {

    // 現在の学年を算出する。
    const grade = getCurrentGrade(player, date);

    // 小学校入学前の場合
    if (grade < 1) {
        return "幼児";
    }

    // 小学校卒業後の場合
    if (grade > GRADE_MAX) {
        return "卒業";
    }

    // 小学生の場合は共通定義から名称を取得する。
    return GRADE_NAMES[grade];
}


/* ============================================================
 * 選手氏名取得処理
 * ============================================================ */

/**
 * 概要   ：選手の氏名を生成する。
 *          主にオーダー表で使用する。
 *
 * 引数   ：player - 選手情報
 * 戻り値 ：氏名
 *
 * 例     ：山田 太郎
 */
export function getFullName(player) {

    // 選手マスタに対象選手が存在しない場合
    if (!player) {
        return "選手情報なし";
    }

    // 苗字と名前を空白で連結して返却する。
    return `${player.lastName} ${player.firstName}`;
}


/* ============================================================
 * 選手簡略名取得処理
 * ============================================================ */

/**
 * 概要   ：選手の簡略名を生成する。
 *          主に守備位置の表示で使用する。
 *
 * 引数   ：player - 選手情報
 * 戻り値 ：簡略名
 *
 * 例     ：山田（太）
 */
export function getShortName(player) {

    // 選手マスタに対象選手が存在しない場合
    if (!player) {
        return "選手情報なし";
    }

    // 名前の先頭文字を取得する。
    // Array.from()を使用することで、一部の特殊な漢字が
    // 途中で分割されてしまうことを防止する。
    const initial = Array.from(player.firstName)[0] || "";

    // 苗字と名前の先頭文字から簡略名を生成する。
    return `${player.lastName}（${initial}）`;
}


/* ============================================================
 * 選手情報生成処理
 * ============================================================ */

/**
 * 概要   ：選手登録画面の入力情報から登録データを生成する。
 *
 * 引数   ：number    - 背番号
 *          lastName  - 苗字
 *          firstName - 名前
 *          grade     - 登録時の学年
 *
 * 戻り値 ：選手情報オブジェクト
 */
export function createPlayer(number, lastName, firstName, grade) {

    // 選手情報を生成する。
    const player = {
        number: number,
        lastName: lastName.trim(),
        firstName: firstName.trim(),
        enrollmentYear: getEnrollmentYear(grade)
    };

    // 生成した選手情報の妥当性を確認する。
    validatePlayer(player);

    return player;
}


/* ============================================================
 * 選手一覧取得処理
 * ============================================================ */

/**
 * 概要   ：選手マスタから全選手情報を取得する。
 *          取得した情報は背番号の昇順に整列する。
 *
 * 引数   ：なし
 * 戻り値 ：Promise<Array>
 */
export async function loadPlayers() {

    // 選手マスタから全件取得する。
    const players = await getAllRecords(STORE_PLAYERS);

    // 背番号の昇順に整列する。
    players.sort((a, b) => a.number - b.number);

    return players;
}


/* ============================================================
 * 選手検索処理
 * ============================================================ */

/**
 * 概要   ：選手一覧から指定された背番号の選手を検索する。
 *          DBにはアクセスせず、取得済みの選手一覧から
 *          検索を行う。
 *
 * 引数   ：players - 選手一覧
 *          number  - 検索対象の背番号
 *
 * 戻り値 ：選手情報
 *          対象選手が存在しない場合はundefined
 */
export function findPlayer(players, number) {

    return players.find(
        (player) => player.number === number
    );
}


/* ============================================================
 * 選手情報妥当性チェック処理
 * ============================================================ */

/**
 * 概要   ：選手情報の各項目について妥当性を確認する。
 *
 * 引数   ：player - チェック対象の選手情報
 * 戻り値 ：なし
 *
 * 備考   ：不正なデータが存在する場合は例外を発生させる。
 */
function validatePlayer(player) {

    // 選手情報が存在することを確認する。
    if (!player || typeof player !== "object") {
        throw new Error("選手情報が正しくありません。");
    }

    // 背番号チェック
    // 背番号0および幼児用の仮背番号も有効とする。
    if (!Number.isSafeInteger(player.number) ||
        player.number < 0) {

        throw new Error("背番号が正しくありません。");
    }

    // 苗字の未入力チェック
    if (typeof player.lastName !== "string" ||
        player.lastName.trim() === "") {

        throw new Error("苗字が入力されていません。");
    }

    // 名前の未入力チェック
    if (typeof player.firstName !== "string" ||
        player.firstName.trim() === "") {

        throw new Error("名前が入力されていません。");
    }

    // 入学年度チェック
    if (!Number.isSafeInteger(player.enrollmentYear) ||
        player.enrollmentYear <= 0) {

        throw new Error("入学年度が正しくありません。");
    }
}


/* ============================================================
 * 選手一覧妥当性チェック処理
 * ============================================================ */

/**
 * 概要   ：全選手情報の妥当性および背番号の重複を確認する。
 *
 * 引数   ：players - チェック対象の選手一覧
 * 戻り値 ：なし
 *
 * 備考   ：不正なデータが存在する場合は例外を発生させる。
 */
export function validatePlayers(players) {

    // 選手一覧が配列であることを確認する。
    if (!Array.isArray(players)) {
        throw new Error("選手一覧の形式が正しくありません。");
    }

    // 登録済み背番号を保持するSetを生成する。
    // Setは同じ値を重複して保持しないデータ構造である。
    const registeredNumbers = new Set();

    for (const player of players) {

        // 選手情報の妥当性を確認する。
        validatePlayer(player);

        // 同一背番号が既に存在するか確認する。
        if (registeredNumbers.has(player.number)) {

            throw new Error(
                `背番号 ${player.number} が重複しています。`
            );
        }

        // チェック済みの背番号を登録する。
        registeredNumbers.add(player.number);
    }
}


/* ============================================================
 * 選手情報一括保存処理
 * ============================================================ */

/**
 * 概要   ：選手一覧を選手マスタに一括保存する。
 *
 * 引数   ：players - 保存対象の選手一覧
 * 戻り値 ：Promise<void>
 *
 * 備考   ：保存前に全データの妥当性を確認する。
 *          不正なデータが存在する場合は保存しない。
 */
export async function savePlayers(players) {

    // 保存対象データの妥当性を確認する。
    validatePlayers(players);

    // 保存対象項目のみを抽出する。
    // 表示用の学年や簡略名などはDBに保存しない。
    const records = players.map((player) => ({
        number: player.number,
        lastName: player.lastName.trim(),
        firstName: player.firstName.trim(),
        enrollmentYear: player.enrollmentYear
    }));

    // 選手マスタを全件置き換える。
    await replaceAllRecords(STORE_PLAYERS, records);
}

/* ========================================
  選手マスタ インポート・エクスポート処理
  ======================================== */

// 選手マスタファイルのフォーマットバージョン
const PLAYER_FILE_FORMAT_VERSION = 1;


/**
 * 選手マスタのファイル入出力用データを検証する。
 *
 * 必須項目、データ型、背番号の重複を確認し、
 * 必要な項目のみを抽出した選手情報を返す。
 *
 * @param {Array} players 選手情報
 * @returns {Array} 検証済みの選手情報
 */
function validatePlayerFileData(players) {

    // 選手情報が配列であることを確認する。
    if (!Array.isArray(players)) {
        throw new Error("選手情報の形式が正しくありません。");
    }

    // 背番号の重複確認用Set
    const numbers = new Set();

    // 検証済み選手情報の格納先
    const validatedPlayers = [];


    // 全選手情報を順番に検証する。
    players.forEach((player, index) => {

        // エラー表示用のデータ番号
        const row = index + 1;

        // 選手情報がオブジェクトであることを確認する。
        if (!player ||
            typeof player !== "object" ||
            Array.isArray(player)) {

            throw new Error(
                `${row}件目の選手情報が正しくありません。`
            );
        }


        // ----------------------------------------
        // 背番号チェック
        // ----------------------------------------
        if (!Number.isSafeInteger(player.number) ||
            player.number < 0) {

            throw new Error(
                `${row}件目の背番号が正しくありません。`
            );
        }

        // 背番号の重複チェック
        if (numbers.has(player.number)) {

            throw new Error(
                `背番号 ${player.number} が重複しています。`
            );
        }

        numbers.add(player.number);


        // ----------------------------------------
        // 苗字チェック
        // ----------------------------------------
        if (typeof player.lastName !== "string" ||
            player.lastName.trim() === "") {

            throw new Error(
                `${row}件目の苗字が正しくありません。`
            );
        }


        // ----------------------------------------
        // 名前チェック
        // ----------------------------------------
        if (typeof player.firstName !== "string" ||
            player.firstName.trim() === "") {

            throw new Error(
                `${row}件目の名前が正しくありません。`
            );
        }


        // ----------------------------------------
        // 入学年度チェック
        // ----------------------------------------
        if (!Number.isSafeInteger(player.enrollmentYear) ||
            player.enrollmentYear < 1 ||
            player.enrollmentYear > 9999) {

            throw new Error(
                `${row}件目の入学年度が正しくありません。`
            );
        }


        // ----------------------------------------
        // 検証済みデータの生成
        // ----------------------------------------

        // 選手マスタで使用する4項目のみ抽出する。
        validatedPlayers.push({
            number: player.number,
            lastName: player.lastName.trim(),
            firstName: player.firstName.trim(),
            enrollmentYear: player.enrollmentYear
        });
    });

    // 背番号の昇順に並び替える。
    validatedPlayers.sort(
        (a, b) => a.number - b.number
    );

    return validatedPlayers;
}


/**
 * 選手マスタのエクスポート用JSONを生成する。
 *
 * @param {Array} players 保存済み選手情報
 * @returns {string} JSON形式の文字列
 */
export function createPlayerExportJson(players) {

    // エクスポート対象の選手情報を検証する。
    const validatedPlayers =
        validatePlayerFileData(players);

    // エクスポート用データを生成する。
    const exportData = {

        // ファイルのフォーマットバージョン
        formatVersion: PLAYER_FILE_FORMAT_VERSION,

        // 選手情報
        players: validatedPlayers
    };

    // JSON形式の文字列に変換する。
    // インデントを4文字とし、テキストでも
    // 内容を確認しやすいようにする。
    return JSON.stringify(exportData, null, 4);
}


/**
 * インポート用JSONから選手情報を取得する。
 *
 * この関数ではデータの検証のみを実施し、
 * DBへの保存は行わない。
 *
 * @param {string} jsonText JSON形式の文字列
 * @returns {Array} 検証済みの選手情報
 */
export function parsePlayerImportJson(jsonText) {

    let importData;

    // ----------------------------------------
    // JSONデータ読み込み
    // ----------------------------------------
    try {

        // 前後の空白を除去してから
        // JSON文字列をオブジェクトに変換する。
        importData = JSON.parse(jsonText.trim());

    } catch (error) {

        throw new Error(
            "JSONファイルの形式が正しくありません。"
        );
    }


    // ----------------------------------------
    // ファイル形式チェック
    // ----------------------------------------
    if (!importData ||
        typeof importData !== "object" ||
        Array.isArray(importData)) {

        throw new Error(
            "選手マスタファイルではありません。"
        );
    }


    // ----------------------------------------
    // フォーマットバージョンチェック
    // ----------------------------------------
    if (importData.formatVersion !==
        PLAYER_FILE_FORMAT_VERSION) {

        throw new Error(
            "対応していないファイルバージョンです。"
        );
    }


    // ----------------------------------------
    // 選手情報チェック
    // ----------------------------------------

    // 全選手情報を検証し、正常な場合のみ返す。
    return validatePlayerFileData(importData.players);
}