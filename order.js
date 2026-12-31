/* ========================================
   野球メンバー交代管理
   オーダー設定処理
   ======================================== */

import {
    GAME_PREPARING,
    STARTING_MEMBER_COUNT,
    POSITION_LIST
} from "./constants.js";


/* ========================================
   選択対象種別
   ======================================== */

// オーダー（打順）
export const SELECTION_ORDER = "order";

// 守備位置
export const SELECTION_FIELD = "field";

// ベンチ選手
export const SELECTION_BENCH = "bench";


/* ========================================
   共通処理
   ======================================== */

/**
 * 2つの選択情報が同一か判定する。
 *
 * @param {Object} first  選択元
 * @param {Object} second 選択先
 * @returns {boolean} 同一の場合はtrue
 */
export function isSameSelection(first, second) {

    if (!first || !second) {
        return false;
    }

    return first.type === second.type &&
        first.value === second.value;
}


/**
 * 最初に見つかった空き打順を取得する。
 *
 * @param {Array} order オーダー情報
 * @returns {number} 配列インデックス
 *                   空きがない場合は-1
 */
function getFirstEmptyOrderIndex(order) {

    return order.findIndex(
        item => item.number === null
    );
}


/**
 * 最初に見つかった空き守備位置を取得する。
 *
 * 投手、捕手、ファースト、セカンド、
 * サード、ショート、レフト、センター、
 * ライトの順番で検索する。
 *
 * @param {Array} order オーダー情報
 * @returns {number|null} 空き守備位置
 */
function getFirstEmptyPosition(order) {

    // 使用中の守備位置を取得する。
    const usedPositions = new Set(
        order.map(item => item.position)
    );

    // 守備位置の定義順に空きを検索する。
    const position = POSITION_LIST.find(
        position => !usedPositions.has(position)
    );

    // 空き守備位置が存在しない場合はnullを返す。
    return position ?? null;
}


/**
 * 選択対象に対応するオーダーの
 * 配列インデックスを取得する。
 *
 * @param {Array} order オーダー情報
 * @param {Object} selection 選択情報
 * @returns {number} 配列インデックス
 *                   該当なしの場合は-1
 */
function getOrderIndex(order, selection) {

    // 打順は1から始まるため、
    // 配列インデックスに変換する。
    if (selection.type === SELECTION_ORDER) {
        return selection.value - 1;
    }

    // 指定された守備位置の選手を検索する。
    if (selection.type === SELECTION_FIELD) {

        return order.findIndex(
            item => item.position === selection.value
        );
    }

    return -1;
}


/* ========================================
   選択対象判定
   ======================================== */

/**
 * 指定された選択対象が有効か判定する。
 *
 * @param {Object} game 試合情報
 * @param {Object} selection 選択情報
 * @returns {boolean} 有効な場合はtrue
 */
function isValidSelection(game, selection) {

    // 選択情報が存在しない場合は無効とする。
    if (!selection) {
        return false;
    }

    // 選択値は整数のみ有効とする。
    if (!Number.isSafeInteger(selection.value)) {
        return false;
    }

    switch (selection.type) {

        // 打順の範囲を確認する。
        case SELECTION_ORDER:

            return selection.value >= 1 &&
                selection.value <= STARTING_MEMBER_COUNT;


        // 守備位置が定義されているか確認する。
        case SELECTION_FIELD:

            return POSITION_LIST.includes(selection.value);


        // ベンチ選手として選択可能か確認する。
        case SELECTION_BENCH: {

            // ベンチ登録済みの選手か確認する。
            const isRegistered =
                game.registeredPlayers.some(
                    player => player.number === selection.value
                );

            // 既にオーダーに配置されているか確認する。
            const isInOrder =
                game.temporaryOrder.some(
                    item => item.number === selection.value
                );

            // 登録済み、かつ未配置の選手のみ有効とする。
            return isRegistered && !isInOrder;
        }

        default:
            return false;
    }
}


/**
 * オーダー設定時の選択操作が可能か判定する。
 *
 * 選択先がnullの場合は、最初の選択操作として
 * 有効かどうかを判定する。
 *
 * @param {Object} game 試合情報
 * @param {Object} first 選択元
 * @param {Object|null} second 選択先
 * @returns {boolean} 操作可能な場合はtrue
 */
export function canSelectOrderTarget(
    game,
    first,
    second = null
) {

    // 試合開始前のみオーダー設定を許可する。
    if (!game || game.status !== GAME_PREPARING) {
        return false;
    }

    // ベンチ未登録の場合は操作不可とする。
    if (game.registeredPlayers.length === 0) {
        return false;
    }

    // 選択元の有効性を確認する。
    if (!isValidSelection(game, first)) {
        return false;
    }

    // 最初の選択操作の場合はここで終了する。
    if (second === null) {
        return true;
    }

    // 選択先の有効性を確認する。
    if (!isValidSelection(game, second)) {
        return false;
    }

    // 同一箇所の再選択は選択解除として許可する。
    if (isSameSelection(first, second)) {
        return true;
    }

    const order = game.temporaryOrder;

    // 選択対象のオーダーインデックスを取得する。
    const firstIndex = getOrderIndex(order, first);
    const secondIndex = getOrderIndex(order, second);


    // ----------------------------------------
    // オーダー同士の入れ替え
    // ----------------------------------------
    if (first.type === SELECTION_ORDER &&
        second.type === SELECTION_ORDER) {

        // 両方とも空欄の場合は操作不可とする。
        return order[firstIndex].number !== null ||
            order[secondIndex].number !== null;
    }


    // ----------------------------------------
    // 守備位置同士の入れ替え
    // ----------------------------------------
    if (first.type === SELECTION_FIELD &&
        second.type === SELECTION_FIELD) {

        // どちらかに選手が配置されていれば操作可能。
        return firstIndex !== -1 || secondIndex !== -1;
    }


    // ----------------------------------------
    // ベンチ選手との入れ替え
    // ----------------------------------------

    // 選択元、選択先のどちらかが
    // ベンチ選手であることを確認する。
    if (first.type === SELECTION_BENCH ||
        second.type === SELECTION_BENCH) {

        // ベンチ以外の選択対象を取得する。
        const target =
            first.type === SELECTION_BENCH
                ? second
                : first;


        // ベンチ同士の入れ替えは操作不可。
        if (target.type === SELECTION_BENCH) {
            return false;
        }


        // オーダーとベンチ間の操作
        if (target.type === SELECTION_ORDER) {

            const index = getOrderIndex(order, target);

            // 配置済み選手との入れ替えは可能。
            if (order[index].number !== null) {
                return true;
            }

            // 空き打順への配置は、
            // 空き守備位置が存在する場合のみ可能。
            return getFirstEmptyPosition(order) !== null;
        }


        // 守備位置とベンチ間の操作
        if (target.type === SELECTION_FIELD) {

            const index = getOrderIndex(order, target);

            // 配置済み選手との入れ替えは可能。
            if (index !== -1) {
                return true;
            }

            // 空き守備位置への配置は、
            // 空き打順が存在する場合のみ可能。
            return getFirstEmptyOrderIndex(order) !== -1;
        }
    }

    // 上記以外の組み合わせは操作不可。
    return false;
}


/* ========================================
   オーダー入れ替え処理
   ======================================== */

/**
 * 2つの選択情報に従ってオーダーを変更する。
 *
 * 元の試合情報は直接変更せず、
 * ディープコピーした試合情報を変更して返す。
 *
 * DBへの保存は呼び出し元で実施する。
 *
 * @param {Object} game 試合情報
 * @param {Object} first 選択元
 * @param {Object} second 選択先
 * @returns {Object} 変更後の試合情報
 */
export function applyOrderSelection(game, first, second) {

    // 選択情報の組み合わせを確認する。
    if (!second ||
        !canSelectOrderTarget(game, first, second) ||
        isSameSelection(first, second)) {

        throw new Error("選手の配置・入れ替えができません。");
    }

    // 元の試合情報に影響を与えないようにコピーする。
    const nextGame = structuredClone(game);

    // コピー先のオーダー情報を取得する。
    const order = nextGame.temporaryOrder;

    // 選択対象のインデックスを取得する。
    const firstIndex = getOrderIndex(order, first);
    const secondIndex = getOrderIndex(order, second);


    // ----------------------------------------
    // オーダー同士の入れ替え
    // ----------------------------------------
    if (first.type === SELECTION_ORDER &&
        second.type === SELECTION_ORDER) {

        // 選手情報と守備位置をセットで入れ替える。
        const temp = order[firstIndex];

        order[firstIndex] = order[secondIndex];

        order[secondIndex] = temp;

        return nextGame;
    }


    // ----------------------------------------
    // 守備位置同士の入れ替え
    // ----------------------------------------
    if (first.type === SELECTION_FIELD &&
        second.type === SELECTION_FIELD) {

        // 選択元に選手が存在する場合は、
        // 選択先の守備位置を設定する。
        if (firstIndex !== -1) {
            order[firstIndex].position = second.value;
        }

        // 選択先に選手が存在する場合は、
        // 選択元の守備位置を設定する。
        if (secondIndex !== -1) {
            order[secondIndex].position = first.value;
        }

        // 打順と背番号は変更しない。
        return nextGame;
    }


    // ----------------------------------------
    // ベンチ選手の配置・入れ替え
    // ----------------------------------------

    // 選択順序に関係なく、ベンチ選手と
    // 配置対象をそれぞれ取得する。
    const bench =
        first.type === SELECTION_BENCH
            ? first
            : second;

    const target =
        first.type === SELECTION_BENCH
            ? second
            : first;


    // ----------------------------------------
    // オーダーとベンチ間の操作
    // ----------------------------------------
    if (target.type === SELECTION_ORDER) {

        const index = getOrderIndex(order, target);

        // 空き打順の場合は、
        // 最初に見つかった空き守備位置を設定する。
        if (order[index].number === null) {

            order[index].position =
                getFirstEmptyPosition(order);
        }

        // ベンチ選手の背番号を設定する。
        // 配置済み選手との入れ替えの場合、
        // 元の守備位置はそのまま引き継ぐ。
        order[index].number = bench.value;

        return nextGame;
    }


    // ----------------------------------------
    // 守備位置とベンチ間の操作
    // ----------------------------------------
    if (target.type === SELECTION_FIELD) {

        // 指定された守備位置の選手を検索する。
        let index = getOrderIndex(order, target);

        // 空き守備位置の場合は、
        // 最初に見つかった空き打順に設定する。
        if (index === -1) {

            index = getFirstEmptyOrderIndex(order);
        }

        // 選手の背番号と守備位置を設定する。
        order[index].number = bench.value;
        order[index].position = target.value;

        return nextGame;
    }

    // 通常はここには到達しない。
    throw new Error("未対応のオーダー操作です。");
}