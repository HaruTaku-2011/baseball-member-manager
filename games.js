/**
 * ============================================================
 * ファイル名：games.js
 * 概要      ：試合情報管理処理
 *
 * 試合情報の生成・登録・取得・更新・削除を行う。
 * また、試合情報の初期データ生成および
 * 登録内容の妥当性チェックを行う。
 *
 * オーダー設定や選手交代などの個別ロジックは、
 * 別ファイルにて管理する。
 * ============================================================
 */

import {
    STORE_GAMES,
    GAME_PREPARING,
    GAME_PLAYING,
    GAME_FINISHED,
    GAME_TYPE_PRACTICE,
    GAME_TYPE_OFFICIAL,
    DEFAULT_GAME_TYPE,
    DEFAULT_ALLOW_REENTRY,
    POSITION_LIST,
    STARTING_MEMBER_COUNT
} from "./constants.js";

import {
    getAllRecords,
    getRecord,
    addRecord,
    putRecord,
    deleteRecord
} from "./db.js";


/* ============================================================
 * 日付文字列変換処理
 * ============================================================ */

/**
 * 概要   ：指定された日付をYYYY-MM-DD形式に変換する。
 *
 * 引数   ：date - 変換対象のDateオブジェクト
 * 戻り値 ：日付文字列
 *
 * 備考   ：端末のローカル日時を使用する。
 *          UTCへの変換は行わない。
 */
function formatLocalDate(date) {

    // 西暦年を取得する。
    const year = String(date.getFullYear()).padStart(4, "0");

    // 月を取得する。
    // getMonth()は0～11の値を返すため1を加算する。
    const month = String(date.getMonth() + 1).padStart(2, "0");

    // 日を取得する。
    const day = String(date.getDate()).padStart(2, "0");

    // YYYY-MM-DD形式で返却する。
    return `${year}-${month}-${day}`;
}


/* ============================================================
 * 現在日付取得処理
 * ============================================================ */

/**
 * 概要   ：端末の現在日付を取得する。
 *
 * 引数   ：なし
 * 戻り値 ：現在日付（YYYY-MM-DD形式）
 *
 * 備考   ：試合情報登録画面の日付初期値に使用する。
 */
export function getTodayDate() {

    return formatLocalDate(new Date());
}


/* ============================================================
 * 空オーダー生成処理
 * ============================================================ */

/**
 * 概要   ：スターティングメンバー人数分の
 *          空オーダーを生成する。
 *
 * 引数   ：なし
 * 戻り値 ：オーダー情報配列
 *
 * 備考   ：配列のインデックス＋1が打順となる。
 *          number   - 背番号
 *          position - 守備位置
 *
 *          未設定の場合はnullを使用する。
 *          背番号0も有効な値であるため、
 *          未設定状態に0は使用しない。
 */
export function createEmptyOrder() {

    const order = [];

    // スターティングメンバー人数分の領域を生成する。
    for (let index = 0;
        index < STARTING_MEMBER_COUNT;
        index++) {

        // 各打順に対して個別のオブジェクトを生成する。
        order.push({

            number: null,

            position: null
        });
    }

    return order;
}


/* ============================================================
 * 試合情報妥当性チェック処理
 * ============================================================ */

/**
 * 概要   ：試合情報の基本項目について妥当性を確認する。
 *
 * 引数   ：game - チェック対象の試合情報
 * 戻り値 ：なし
 *
 * 備考   ：不正なデータが存在する場合は例外を発生させる。
 */
function validateGameInfo(game) {


    /* --------------------------------------------------------
     * 試合情報存在チェック
     * -------------------------------------------------------- */

    if (!game || typeof game !== "object") {

        throw new Error("試合情報が正しくありません。");
    }


    /* --------------------------------------------------------
     * 試合日チェック
     * -------------------------------------------------------- */

    // YYYY-MM-DD形式であることを確認する。
    if (typeof game.gameDate !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(game.gameDate)) {

        throw new Error("試合日が正しくありません。");
    }

    // ローカル日時として日付オブジェクトを生成する。
    const date = new Date(
        `${game.gameDate}T00:00:00`
    );

    // 実在する日付であることを確認する。
    // JavaScriptでは存在しない日付が翌月の日付に
    // 補正される場合があるため、変換結果も比較する。
    if (Number.isNaN(date.getTime()) ||
        date.getFullYear() < 1 ||
        formatLocalDate(date) !== game.gameDate) {

        throw new Error("試合日が正しくありません。");
    }


    /* --------------------------------------------------------
     * 対戦相手チェック
     * -------------------------------------------------------- */

    if (typeof game.opponent !== "string" ||
        game.opponent.trim() === "") {

        throw new Error("対戦相手を入力してください。");
    }


    /* --------------------------------------------------------
     * 試合種別チェック
     * -------------------------------------------------------- */

    if (game.gameType !== GAME_TYPE_PRACTICE &&
        game.gameType !== GAME_TYPE_OFFICIAL) {

        throw new Error("試合種別が正しくありません。");
    }


    /* --------------------------------------------------------
     * 備考チェック
     * -------------------------------------------------------- */

    if (typeof game.memo !== "string") {

        throw new Error("備考が正しくありません。");
    }


    /* --------------------------------------------------------
     * 試合状態チェック
     * -------------------------------------------------------- */

    if (game.status !== GAME_PREPARING &&
        game.status !== GAME_PLAYING &&
        game.status !== GAME_FINISHED) {

        throw new Error("試合状態が正しくありません。");
    }


    /* --------------------------------------------------------
     * 再出場可否チェック
     * -------------------------------------------------------- */

    if (typeof game.allowReentry !== "boolean") {

        throw new Error("再出場可否の設定が正しくありません。");
    }
}


/* ============================================================
 * 試合ID妥当性チェック処理
 * ============================================================ */

/**
 * 概要   ：試合IDの妥当性を確認する。
 *
 * 引数   ：gameId - 試合ID
 * 戻り値 ：なし
 *
 * 備考   ：試合IDはDBによって1以上の整数が自動採番される。
 */
function validateGameId(gameId) {

    if (!Number.isSafeInteger(gameId) ||
        gameId <= 0) {

        throw new Error("試合IDが正しくありません。");
    }
}


/* ============================================================
 * 試合情報初期データ生成処理
 * ============================================================ */

/**
 * 概要   ：試合情報登録画面の入力内容から、
 *          新規試合情報を生成する。
 *
 * 引数   ：gameDate - 試合日
 *          opponent - 対戦相手
 *          gameType - 試合種別
 *          memo     - 備考
 *
 * 戻り値 ：試合情報オブジェクト
 *
 * 備考   ：gameIdはDB登録時に自動採番されるため、
 *          本処理では生成しない。
 */
export function createGame(
    gameDate,
    opponent,
    gameType = DEFAULT_GAME_TYPE,
    memo = ""
) {

    // 試合情報の初期データを生成する。
    const game = {


        /* ----------------------------------------------------
         * 試合基本情報
         * ---------------------------------------------------- */

        gameDate: gameDate,

        opponent: opponent,

        gameType: gameType,

        memo: memo,


        /* ----------------------------------------------------
         * 試合状態・設定情報
         * ---------------------------------------------------- */

        // 新規試合は試合前状態とする。
        status: GAME_PREPARING,

        // 再出場可否は共通定義の初期値を使用する。
        allowReentry: DEFAULT_ALLOW_REENTRY,


        /* ----------------------------------------------------
         * ベンチ登録選手情報
         *
         * 選手の背番号および出場済みフラグを保持する。
         * 氏名などの情報は選手マスタから取得する。
         *
         * 格納例：
         * [
         *     { number: 10, hasPlayed: false },
         *     { number: 20, hasPlayed: false }
         * ]
         * ---------------------------------------------------- */

        registeredPlayers: [],


        /* ----------------------------------------------------
         * オーダー情報
         *
         * 各オーダーは独立した配列として生成する。
         * ---------------------------------------------------- */

        // 試合開始時点のオーダー
        startingOrder: createEmptyOrder(),

        // 直前確定時点のオーダー
        confirmedOrder: createEmptyOrder(),

        // 現在編集中のオーダー
        temporaryOrder: createEmptyOrder(),


        /* ----------------------------------------------------
         * 選手交代管理情報
         * ---------------------------------------------------- */

        // 選手交代編集中フラグ
        isEditingSubstitution: false,

        // 代打予約情報
        pinchHitReservations: [],

        // 確定済み選手交代履歴
        substitutionHistory: []
    };

    // 試合情報の妥当性を確認する。
    validateGameInfo(game);

    // 対戦相手名および備考の前後の空白を除去する。
    game.opponent = game.opponent.trim();
    game.memo = game.memo.trim();

    return game;
}


/* ============================================================
 * 試合情報新規登録処理
 * ============================================================ */

/**
 * 概要   ：新規試合情報を生成し、DBに登録する。
 *
 * 引数   ：gameDate - 試合日
 *          opponent - 対戦相手
 *          gameType - 試合種別
 *          memo     - 備考
 *
 * 戻り値 ：Promise<number>
 *          新規登録された試合ID
 */
export async function registerGame(
    gameDate,
    opponent,
    gameType = DEFAULT_GAME_TYPE,
    memo = ""
) {

    // 新規試合情報を生成する。
    const game = createGame(
        gameDate,
        opponent,
        gameType,
        memo
    );

    // DBへ登録する。
    // DB側で試合IDが自動採番される。
    const gameId = await addRecord(
        STORE_GAMES,
        game
    );

    return gameId;
}


/* ============================================================
 * 試合一覧取得処理
 * ============================================================ */

/**
 * 概要   ：DBから全試合情報を取得する。
 *
 * 引数   ：なし
 * 戻り値 ：Promise<Array>
 *
 * 備考   ：以下の優先順位で整列する。
 *
 *          1. 当日および未来の試合を上位に配置する。
 *          2. 当日および未来の試合は日付の昇順とする。
 *          3. 過去の試合は日付の降順とする。
 *          4. 同一試合日は試合IDの降順とする。
 */
export async function loadGames() {

    // 全試合情報を取得する。
    const games = await getAllRecords(STORE_GAMES);

    // 現在日付を取得する。
    const today = getTodayDate();

    // 試合情報を指定された優先順位で整列する。
    games.sort((a, b) => {


        /* ----------------------------------------------------
         * 過去試合判定
         *
         * YYYY-MM-DD形式で管理しているため、
         * 文字列比較で日付の前後関係を判定できる。
         *
         * true  ：過去の試合
         * false ：当日または未来の試合
         * ---------------------------------------------------- */

        const aIsPast = a.gameDate < today;
        const bIsPast = b.gameDate < today;


        /* ----------------------------------------------------
         * 当日・未来の試合を優先する。
         * ---------------------------------------------------- */

        if (aIsPast !== bIsPast) {

            if (aIsPast) {

                // aが過去の試合の場合は後方に配置する。
                return 1;

            } else {

                // aが当日・未来の試合の場合は前方に配置する。
                return -1;
            }
        }


        /* ----------------------------------------------------
         * 試合日による整列
         * ---------------------------------------------------- */

        let result;

        if (aIsPast) {

            // 過去の試合は日付の降順とする。
            result = b.gameDate.localeCompare(a.gameDate);

        } else {

            // 当日・未来の試合は日付の昇順とする。
            result = a.gameDate.localeCompare(b.gameDate);
        }

        // 試合日が異なる場合は日付での比較結果を返却する。
        if (result !== 0) {

            return result;
        }


        /* ----------------------------------------------------
         * 同一試合日の整列
         * ---------------------------------------------------- */

        // 同じ試合日の場合は試合IDの降順とする。
        return b.gameId - a.gameId;
    });

    return games;
}

/* ============================================================
 * 試合情報取得処理
 * ============================================================ */

/**
 * 概要   ：指定された試合IDの試合情報を取得する。
 *
 * 引数   ：gameId - 取得対象の試合ID
 * 戻り値 ：Promise<Object|undefined>
 *
 * 備考   ：対象試合が存在しない場合はundefinedを返す。
 */
export async function loadGame(gameId) {

    // 試合IDの妥当性を確認する。
    validateGameId(gameId);

    // 指定試合情報を取得する。
    return await getRecord(
        STORE_GAMES,
        gameId
    );
}


/* ============================================================
 * 試合情報保存処理
 * ============================================================ */

/**
 * 概要   ：指定された試合情報をDBへ保存する。
 *
 * 引数   ：game - 保存対象の試合情報
 * 戻り値 ：Promise<void>
 *
 * 備考   ：オーダー設定、選手交代、設定変更など、
 *          試合情報に変更が発生した際に使用する。
 *          試合情報は1件単位で保存する。
 */
export async function saveGame(game) {

    // 試合情報の基本項目を確認する。
    validateGameInfo(game);

    // 試合IDの妥当性を確認する。
    validateGameId(game.gameId);

    // 保存要求時点の試合情報を複製する。
    // 非同期処理中に呼び出し元のデータが変更されても、
    // 保存対象のデータが変化しないようにする。
    const record = structuredClone(game);

    // 試合情報をDBへ保存する。
    await putRecord(
        STORE_GAMES,
        record
    );
}


/* ============================================================
 * 試合情報削除処理
 * ============================================================ */

/**
 * 概要   ：指定された試合IDの試合情報を削除する。
 *
 * 引数   ：gameId - 削除対象の試合ID
 * 戻り値 ：Promise<void>
 *
 * 備考   ：削除対象試合に含まれるオーダー情報や
 *          選手交代履歴も同時に削除される。
 *          選手マスタには影響しない。
 *
 *          削除操作の可否および確認ダイアログは
 *          呼び出し元で制御する。
 */
export async function deleteGame(gameId) {

    // 試合IDの妥当性を確認する。
    validateGameId(gameId);

    // 指定試合情報を削除する。
    await deleteRecord(
        STORE_GAMES,
        gameId
    );
}
/* ============================================================
 * ベンチ登録選手更新処理
 * ============================================================ */

/**
 * 概要   ：指定された参加選手情報を試合情報へ反映し、
 *          DBへ保存する。
 *
 *          参加対象から外れた選手がオーダーに
 *          配置されている場合は、その配置を解除する。
 *
 * 引数   ：game            - 更新対象の試合情報
 *          selectedNumbers - 選択された背番号の配列
 *
 * 戻り値 ：Promise<Object>
 *          保存後の試合情報
 *
 * 備考   ：試合前状態のみ実行可能とする。
 *          保存失敗時に元の試合情報へ影響しないよう、
 *          試合情報を複製してから更新する。
 */
export async function updateRegisteredPlayers(
    game,
    selectedNumbers
) {


    /* --------------------------------------------------------
     * 試合情報チェック
     * -------------------------------------------------------- */

    // 試合情報の妥当性を確認する。
    validateGameInfo(game);

    // 試合IDの妥当性を確認する。
    validateGameId(game.gameId);

    // 試合開始後のベンチ登録変更は禁止する。
    if (game.status !== GAME_PREPARING) {

        throw new Error(
            "試合開始後はベンチ登録を変更できません。"
        );
    }


    /* --------------------------------------------------------
     * 選択選手情報チェック
     * -------------------------------------------------------- */

    // 選択された背番号情報が配列であることを確認する。
    if (!Array.isArray(selectedNumbers)) {

        throw new Error("参加選手情報が正しくありません。");
    }

    // 選択された背番号を保持する。
    const numberSet = new Set();

    for (const number of selectedNumbers) {

        // 背番号の妥当性を確認する。
        // 背番号0および幼児用仮背番号も有効とする。
        if (!Number.isSafeInteger(number) || number < 0) {

            throw new Error("背番号が正しくありません。");
        }

        // 背番号の重複を確認する。
        if (numberSet.has(number)) {

            throw new Error(
                `背番号 ${number} が重複しています。`
            );
        }

        numberSet.add(number);
    }


    /* --------------------------------------------------------
     * 更新用試合情報生成
     * -------------------------------------------------------- */

    // 現在の試合情報をディープコピーする。
    const nextGame = structuredClone(game);


    /* --------------------------------------------------------
     * ベンチ登録選手情報更新
     * -------------------------------------------------------- */

    // 選択された背番号を昇順に整列する。
    // 元の引数に影響しないよう、別の配列を生成する。
    const numbers = [...selectedNumbers];

    numbers.sort((a, b) => a - b);

    // 参加選手一覧を生成する。
    // 試合前状態のため、全選手を未出場状態とする。
    nextGame.registeredPlayers = numbers.map(
        (number) => ({

            number: number,

            hasPlayed: false
        })
    );


    /* --------------------------------------------------------
     * オーダー情報更新
     *
     * 参加対象から外れた選手がオーダーに存在する場合、
     * 対象選手の背番号および守備位置を初期化する。
     *
     * 参加対象として残っている選手については、
     * 現在のオーダー設定を維持する。
     * -------------------------------------------------------- */

    for (const item of nextGame.temporaryOrder) {

        // 未配置状態の場合は処理不要とする。
        if (item.number === null) {

            continue;
        }

        // 参加対象から外れた選手か確認する。
        if (!numberSet.has(item.number)) {

            // 選手配置を解除する。
            item.number = null;

            // 守備位置を解除する。
            item.position = null;
        }
    }


    /* --------------------------------------------------------
     * 試合情報保存
     * -------------------------------------------------------- */

    // 更新後の試合情報をDBへ保存する。
    await saveGame(nextGame);

    // 保存に成功した試合情報を返却する。
    return nextGame;
}
/* ========================================
   試合状態管理処理
   ======================================== */

/**
 * 試合開始が可能か判定する。
 *
 * 9人全員の打順と守備位置が設定され、
 * 選手および守備位置の重複がない場合に
 * 試合開始を許可する。
 *
 * @param {Object} game 試合情報
 * @returns {boolean} 試合開始可能な場合はtrue
 */
export function canStartGame(game) {

    // 試合開始前のみ試合開始を許可する。
    if (!game || game.status !== GAME_PREPARING) {
        return false;
    }

    const order = game.temporaryOrder;

    // オーダー情報の件数を確認する。
    if (order.length !== STARTING_MEMBER_COUNT) {
        return false;
    }

    // 選手番号と守備位置の重複確認用Set
    const numbers = new Set();
    const positions = new Set();

    for (const item of order) {

        // 選手または守備位置が未設定の場合は不可。
        if (item.number === null ||
            item.position === null) {
            return false;
        }

        // ベンチ登録済みの選手か確認する。
        const isRegistered =
            game.registeredPlayers.some(
                player => player.number === item.number
            );

        if (!isRegistered) {
            return false;
        }

        // 有効な守備位置か確認する。
        if (!POSITION_LIST.includes(item.position)) {
            return false;
        }

        // 選手または守備位置の重複を確認する。
        if (numbers.has(item.number) ||
            positions.has(item.position)) {
            return false;
        }

        numbers.add(item.number);
        positions.add(item.position);
    }

    return true;
}


/**
 * オーダー情報をクリアする。
 *
 * ベンチ登録情報は維持する。
 *
 * @param {Object} game 試合情報
 * @returns {Promise<Object>} 変更後の試合情報
 */
export async function clearGameOrder(game) {

    // 試合開始前のみクリアを許可する。
    if (!game || game.status !== GAME_PREPARING) {
        throw new Error("オーダーをクリアできません。");
    }

    // 元の試合情報に影響を与えないようにコピーする。
    const nextGame = structuredClone(game);

    // オーダー情報を未設定状態にする。
    nextGame.temporaryOrder = createEmptyOrder();

    // 試合情報を保存する。
    await saveGame(nextGame);

    return nextGame;
}


/**
 * 試合を開始する。
 *
 * 現在のオーダーをスターティングオーダー
 * および確定済みオーダーとして保存する。
 *
 * @param {Object} game 試合情報
 * @returns {Promise<Object>} 変更後の試合情報
 */
export async function startGame(game) {

    // 試合開始条件を確認する。
    if (!canStartGame(game)) {
        throw new Error("試合開始条件を満たしていません。");
    }

    const nextGame = structuredClone(game);

    // スターティングオーダーを保存する。
    nextGame.startingOrder =
        structuredClone(nextGame.temporaryOrder);

    // 現在の確定済みオーダーを保存する。
    nextGame.confirmedOrder =
        structuredClone(nextGame.temporaryOrder);

    // スターティングメンバーの背番号を取得する。
    const startingNumbers = new Set(
        nextGame.startingOrder.map(item => item.number)
    );

    // スターティングメンバーを出場済みにする。
    nextGame.registeredPlayers.forEach(player => {

        player.hasPlayed =
            startingNumbers.has(player.number);
    });

    // 交代編集中状態を初期化する。
    nextGame.isEditingSubstitution = false;

    // 試合状態を試合中に変更する。
    nextGame.status = GAME_PLAYING;

    // 試合情報を保存する。
    await saveGame(nextGame);

    return nextGame;
}


/**
 * 試合開始前のオーダー編集状態に戻す。
 *
 * スターティングオーダーに復元し、
 * 試合開始後の情報を初期化する。
 *
 * @param {Object} game 試合情報
 * @returns {Promise<Object>} 変更後の試合情報
 */
export async function returnToOrderEditing(game) {

    // 試合中のみオーダー編集状態への復帰を許可する。
    if (!game || game.status !== GAME_PLAYING) {
        throw new Error("オーダー編集状態に戻せません。");
    }

    // 交代編集中は操作不可とする。
    if (game.isEditingSubstitution) {
        throw new Error("選手交代編集中です。");
    }

    const nextGame = structuredClone(game);

    // 試合開始時のオーダーに復元する。
    nextGame.temporaryOrder =
        structuredClone(nextGame.startingOrder);

    // 確定済みオーダー情報を初期化する。
    nextGame.startingOrder = createEmptyOrder();
    nextGame.confirmedOrder = createEmptyOrder();

    // 全登録選手を未出場状態に戻す。
    nextGame.registeredPlayers.forEach(player => {

        player.hasPlayed = false;
    });

    // 交代履歴を初期化する。
    nextGame.substitutionHistory = [];

    // 代打予約情報を初期化する。
    nextGame.pinchHitReservations = [];

    // 交代編集中状態を初期化する。
    nextGame.isEditingSubstitution = false;

    // 試合状態を試合前に戻す。
    nextGame.status = GAME_PREPARING;

    // 試合情報を保存する。
    await saveGame(nextGame);

    return nextGame;
}


/**
 * 試合を終了する。
 *
 * 終了時点のオーダー、出場情報、
 * 交代履歴を維持する。
 *
 * @param {Object} game 試合情報
 * @returns {Promise<Object>} 変更後の試合情報
 */
export async function finishGame(game) {

    // 試合中のみ試合終了を許可する。
    if (!game || game.status !== GAME_PLAYING) {
        throw new Error("試合を終了できません。");
    }

    // 未確定の交代がある場合は終了不可とする。
    if (game.isEditingSubstitution) {
        throw new Error("選手交代編集中です。");
    }

    const nextGame = structuredClone(game);

    // 未実施の代打予約をクリアする。
    nextGame.pinchHitReservations = [];

    // 試合状態を試合終了に変更する。
    nextGame.status = GAME_FINISHED;

    // 試合情報を保存する。
    await saveGame(nextGame);

    return nextGame;
}

/* ==================================================
 * 再出場可否設定更新処理
 * ================================================== */

/**
 * 概要   ：試合情報の再出場可否設定を更新し、DBへ保存する。
 *
 * 引数   ：game         更新対象の試合情報
 *          allowReentry 再出場可否
 *
 * 戻り値 ：更新後の試合情報
 */
export async function updateGameReentry(game, allowReentry) {

    // 試合前または試合中のみ設定変更を許可する。
    if (game.status !== GAME_PREPARING &&
        game.status !== GAME_PLAYING) {

        throw new Error("この試合の設定は変更できません。");
    }

    // 設定値の型を確認する。
    if (typeof allowReentry !== "boolean") {
        throw new Error("再出場可否の設定値が不正です。");
    }

    // 再出場不可へ変更する際、未確定の交代内容を確認する。
    if (!allowReentry &&
        game.status === GAME_PLAYING &&
        game.isEditingSubstitution) {

        // 交代確定前の出場選手の背番号を取得する。
        const confirmedNumbers = new Set(
            game.confirmedOrder.map(member => member.number)
        );

        // 未確定の交代に再出場選手が含まれているか確認する。
        const hasReentryPlayer = game.temporaryOrder.some(member => {

            // 未設定または交代前から出場中の選手は対象外とする。
            if (member.number === null ||
                confirmedNumbers.has(member.number)) {

                return false;
            }

            // ベンチ登録情報から出場済みか確認する。
            return game.registeredPlayers.some(player =>
                player.number === member.number &&
                player.hasPlayed
            );
        });

        // 設定変更によって交代内容が不正になることを防止する。
        if (hasReentryPlayer) {
            throw new Error(
                "再出場選手を含む未確定の交代があります。先に交代を確定または取り消してください。"
            );
        }
    }

    // 元の試合情報に影響を与えないようディープコピーする。
    const nextGame = structuredClone(game);

    // 再出場可否設定を更新する。
    nextGame.allowReentry = allowReentry;

    // 更新した試合情報をDBへ保存する。
    await saveGame(nextGame);

    // 保存後の試合情報を返す。
    return nextGame;
}
