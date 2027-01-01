// ========================================
//   野球メンバー交代管理
//   試合中の選手交代処理
// ========================================
import {
    GAME_PLAYING,
    POSITION_LIST,
    POSITION_NAMES
} from "./constants.js";

import {
    SELECTION_ORDER,
    SELECTION_FIELD,
    SELECTION_BENCH,
    isSameSelection
} from "./order.js";

// ========================================
// 共通処理
// ========================================

/**
 * 指定した守備位置の選手に対応する
 * オーダーの配列インデックスを取得する。
 *
 * @param {Array} order オーダー情報
 * @param {number} position 守備位置
 * @returns {number} 配列インデックス
 *                   該当なしの場合は-1
 */
function getPositionOrderIndex(order, position) {

    return order.findIndex(
        item => item.position === position &&
            item.number !== null
    );
}


/**
 * 確定済みオーダーと仮交代後のオーダーに
 * 差分が存在するか判定する。
 *
 * @param {Object} game 試合情報
 * @returns {boolean} 差分がある場合はtrue
 */
export function hasSubstitutionDifference(game) {

    const confirmed = game.confirmedOrder;
    const temporary = game.temporaryOrder;

    // 配列の件数が異なる場合は差分あり。
    if (confirmed.length !== temporary.length) {
        return true;
    }

    // 同じ打順の背番号と守備位置を比較する。
    return confirmed.some((item, index) => {

        return item.number !== temporary[index].number ||
            item.position !== temporary[index].position;
    });
}


/* ========================================
   再出場可否判定
   ======================================== */

/**
 * 指定したベンチ選手が選手交代の
 * 対象として使用可能か判定する。
 *
 * @param {Object} game 試合情報
 * @param {number} number 背番号
 * @returns {boolean} 交代可能な場合はtrue
 */
export function isBenchPlayerAvailable(game, number) {

    // 試合中のみ操作可能とする。
    if (!game || game.status !== GAME_PLAYING) {
        return false;
    }

    // ベンチ登録済みの選手情報を取得する。
    const player = game.registeredPlayers.find(
        item => item.number === number
    );

    // ベンチ未登録の場合は操作不可。
    if (!player) {
        return false;
    }

    // 現在の仮オーダーに配置されているか確認する。
    const isInTemporaryOrder =
        game.temporaryOrder.some(
            item => item.number === number
        );

    // 現在出場中の選手はベンチ選手として操作不可。
    if (isInTemporaryOrder) {
        return false;
    }

    // 代打予約済みの選手か確認する。
    const isReserved =
        game.pinchHitReservations.some(
            item => item.number === number
        );

    // 代打予約中の選手は他の交代に使用できない。
    if (isReserved) {
        return false;
    }

    // 再出場可能設定の場合は操作可能。
    if (game.allowReentry) {
        return true;
    }

    // 未出場選手の場合は操作可能。
    if (!player.hasPlayed) {
        return true;
    }

    // 直前の確定済みオーダーに存在するか確認する。
    //
    // 仮交代によって一時的にベンチへ移動した
    // 選手については、交代確定前の操作なので
    // 再配置を許可する。
    const isInConfirmedOrder =
        game.confirmedOrder.some(
            item => item.number === number
        );

    return isInConfirmedOrder;
}


/* ========================================
   選択対象判定
   ======================================== */

/**
 * 試合中の選択対象が有効か判定する。
 *
 * @param {Object} game 試合情報
 * @param {Object} selection 選択情報
 * @returns {boolean} 有効な場合はtrue
 */
function isValidSubstitutionSelection(
    game,
    selection
) {

    if (!selection ||
        !Number.isSafeInteger(selection.value)) {

        return false;
    }

    switch (selection.type) {
        // ----------------------------------------
        // オーダーの選択（代打操作）
        // ----------------------------------------
        case SELECTION_ORDER: {

            // 守備交代編集中は代打操作を禁止する。
            if (game.isEditingSubstitution) {
                return false;
            }

            // 打順の範囲を確認する。
            if (selection.value < 1 ||
                selection.value > game.temporaryOrder.length) {

                return false;
            }

            // 打順に対応する選手情報を取得する。
            const item =
                game.temporaryOrder[selection.value - 1];

            // 空き打順は操作不可とする。
            if (item.number === null) {
                return false;
            }

            // 代打予約済みの打順か確認する。
            const reservation = getPinchHitReservation(
                game,
                selection.value
            );

            // 予約済みの場合は予約専用操作を行うため、
            // 通常の代打選択を禁止する。
            return reservation === null;
        }

        // ----------------------------------------
        // 守備位置の選択
        // ----------------------------------------
        case SELECTION_FIELD:

            // 守備位置が有効であることを確認する。
            if (!POSITION_LIST.includes(selection.value)) {
                return false;
            }

            // 選手が配置されていることを確認する。
            return getPositionOrderIndex(
                game.temporaryOrder,
                selection.value
            ) !== -1;


        // ----------------------------------------
        // ベンチ選手の選択
        // ----------------------------------------
        case SELECTION_BENCH:

            return isBenchPlayerAvailable(
                game,
                selection.value
            );


        // オーダーからの操作は代打処理で実装する。
        default:
            return false;
    }
}

/**
 * 試合中の選手交代操作が可能か判定する。
 *
 * 選択先がnullの場合は最初の選択操作として
 * 有効かどうかを判定する。
 *
 * @param {Object} game 試合情報
 * @param {Object} first 選択元
 * @param {Object|null} second 選択先
 * @returns {boolean} 操作可能な場合はtrue
 */
export function canSelectSubstitutionTarget(
    game,
    first,
    second = null
) {

    // 試合中のみ操作を許可する。
    if (!game || game.status !== GAME_PLAYING) {
        return false;
    }

    // 選択元の有効性を確認する。
    if (!isValidSubstitutionSelection(game, first)) {
        return false;
    }

    // 最初の選択操作の場合はここで終了する。
    if (second === null) {
        return true;
    }

    // 選択先の有効性を確認する。
    if (!isValidSubstitutionSelection(game, second)) {
        return false;
    }

    // 同じ対象の再選択は選択解除として許可する。
    if (isSameSelection(first, second)) {
        return true;
    }

    // ----------------------------------------
    // オーダーとベンチ選手の組み合わせ
    // ----------------------------------------
    if (first.type === SELECTION_ORDER ||
        second.type === SELECTION_ORDER) {

        // 守備交代編集中は代打操作を禁止する。
        if (game.isEditingSubstitution) {
            return false;
        }

        // オーダーとベンチ間の操作のみ許可する。
        return getPinchHitSelection(first, second) !== null;
    }

    // ----------------------------------------
    // 守備位置同士の入れ替え
    // ----------------------------------------
    if (first.type === SELECTION_FIELD &&
        second.type === SELECTION_FIELD) {

        return true;
    }

    // ----------------------------------------
    // 守備位置とベンチ選手の入れ替え
    // ----------------------------------------
    if (
        (first.type === SELECTION_FIELD &&
            second.type === SELECTION_BENCH) ||

        (first.type === SELECTION_BENCH &&
            second.type === SELECTION_FIELD)
    ) {

        // 選択順序に関係なくベンチ選手と
        // 守備位置をそれぞれ取得する。
        const bench =
            first.type === SELECTION_BENCH
                ? first
                : second;

        const field =
            first.type === SELECTION_FIELD
                ? first
                : second;

        // 確定済みオーダー上の元の打順を取得する。
        const confirmedIndex =
            game.confirmedOrder.findIndex(
                item => item.number === bench.value
            );

        // 交代対象となる守備位置の打順を取得する。
        const targetIndex = getPositionOrderIndex(
            game.temporaryOrder,
            field.value
        );

        // 仮交代によって一時的にベンチへ
        // 移動した選手を戻す場合は、
        // 元の打順への復帰のみ許可する。
        //
        // 試合中に選手の打順が変わることを防止する。
        if (confirmedIndex !== -1) {

            return confirmedIndex === targetIndex;
        }

        // ベンチから新たに入る交代は可能。
        return true;
    }

    // 上記以外の組み合わせは操作不可。
    return false;
}

/* ========================================
   仮交代処理
   ======================================== */

/**
 * 試合中の守備位置変更または選手交代を行う。
 *
 * この処理では仮オーダーのみを変更する。
 * 確定済みオーダー、出場済みフラグ、
 * 交代履歴は変更しない。
 *
 * @param {Object} game 試合情報
 * @param {Object} first 選択元
 * @param {Object} second 選択先
 * @returns {Object} 変更後の試合情報
 */
export function applySubstitutionSelection(
    game,
    first,
    second
) {

    // 選択情報の組み合わせを確認する。
    if (!second ||
        !canSelectSubstitutionTarget(game, first, second) ||
        isSameSelection(first, second) ||
        getPinchHitSelection(first, second) !== null) {

        throw new Error("選手交代ができません。");
    }

    // 元の試合情報を直接変更しないようにコピーする。
    const nextGame = structuredClone(game);

    // 仮オーダー情報を取得する。
    const order = nextGame.temporaryOrder;


    // ----------------------------------------
    // 守備位置同士の入れ替え
    // ----------------------------------------
    if (first.type === SELECTION_FIELD &&
        second.type === SELECTION_FIELD) {

        // 選択元の打順を取得する。
        const firstIndex = getPositionOrderIndex(
            order,
            first.value
        );

        // 選択先の打順を取得する。
        const secondIndex = getPositionOrderIndex(
            order,
            second.value
        );

        // 守備位置のみ入れ替える。
        // 選手の背番号と打順は変更しない。
        order[firstIndex].position = second.value;
        order[secondIndex].position = first.value;

    } else {

        // ----------------------------------------
        // 守備位置とベンチ選手の入れ替え
        // ----------------------------------------

        const bench =
            first.type === SELECTION_BENCH
                ? first
                : second;

        const field =
            first.type === SELECTION_FIELD
                ? first
                : second;

        // 交代対象となる選手の打順を取得する。
        const index = getPositionOrderIndex(
            order,
            field.value
        );

        // 背番号のみ変更する。
        // 元の選手の打順、守備位置を引き継ぐ。
        order[index].number = bench.value;
    }


    // 交代編集中状態に変更する。
    //
    // 操作の結果、確定済みオーダーと同じ状態に
    // 戻った場合でも、確定またはキャンセルが
    // 行われるまでは編集中状態を維持する。
    nextGame.isEditingSubstitution = true;

    // 変更後の試合情報を返す。
    // DBへの保存は呼び出し元で実施する。
    return nextGame;
}

/* ========================================
   交代内容生成処理
   ======================================== */

/**
 * 概要   ：確定済みオーダーと仮オーダーを比較し、
 *          審判申告用の交代内容を生成する。
 *
 * 引数   ：game - 試合情報
 * 戻り値 ：交代内容一覧
 *
 * 備考   ：操作途中の履歴ではなく、
 *          最終的な変更内容のみを生成する。
 */
export function getSubstitutionChanges(game) {

    const confirmed = game.confirmedOrder;
    const temporary = game.temporaryOrder;

    // 守備位置変更情報
    const positionChanges = [];

    // 守備位置変更を伴わない選手交代情報
    const playerChanges = [];

    // 審判申告用交代内容
    const changes = [];


    // ===== 打順単位の差分確認 =====

    confirmed.forEach((before, index) => {

        const after = temporary[index];

        // 選手交代の有無を確認する。
        const playerChanged =
            before.number !== after.number;

        // 守備位置が変更されている場合
        if (before.position !== after.position) {

            // 選手交代を伴う場合も守備位置変更として管理する。
            positionChanges.push({
                from: before.position,
                to: after.position,
                playerChanged: playerChanged,
                number: after.number,
                battingOrder: index + 1
            });

        } else if (playerChanged) {

            // 守備位置変更を伴わない選手交代
            playerChanges.push(
                `${POSITION_NAMES[after.position]}` +
                ` ⇐ 背番号${after.number}`
            );
        }
    });


    // ===== 守備位置変更情報の整列 =====

    // 守備番号の昇順に並び替える。
    positionChanges.sort(
        (a, b) => a.from - b.from
    );

    // 変更元の守備位置をキーとして未処理情報を管理する。
    const remaining = new Map(
        positionChanges.map(
            change => [change.from, change]
        )
    );


    // ===== 守備位置変更内容の生成 =====

    while (remaining.size > 0) {

        // 選手交代を伴わない守備位置変更を優先して開始する。
        let change =
            [...remaining.values()].find(
                item => !item.playerChanged
            ) ?? remaining.values().next().value;

        // 変更元と変更先が逆になっている情報を取得する。
        const reverse =
            remaining.get(change.to);


        // ===== 2人の守備位置交換 =====

        if (!change.playerChanged &&
            reverse &&
            !reverse.playerChanged &&
            reverse.to === change.from) {

            // 選手交代を伴わない相互交換のみ双方向表示とする。
            changes.push(
                `${POSITION_NAMES[change.from]}` +
                ` ⇔ ${POSITION_NAMES[change.to]}`
            );

            // 両方の変更情報を処理済みとする。
            remaining.delete(change.from);
            remaining.delete(reverse.from);

            continue;
        }


        // ===== 連続する守備位置変更 =====

        while (change) {

            const from =
                POSITION_NAMES[change.from];

            const to =
                POSITION_NAMES[change.to];

            if (change.playerChanged) {

                // 選手交代を伴う守備位置変更
                changes.push(
                    `${from} ⇒ 背番号${change.number}` +
                    ` ⇒ ${to}（${change.battingOrder}番）`
                );

            } else {

                // 守備位置のみの変更
                changes.push(
                    `${from} ⇒ ${to}`
                );
            }

            // 処理済みの変更情報を削除する。
            remaining.delete(change.from);

            // 移動先を変更元とする次の変更情報を取得する。
            change = remaining.get(change.to);
        }
    }


    // ===== 守備位置変更を伴わない選手交代 =====

    changes.push(...playerChanges);

    return changes;
}

/* ========================================
   交代確定処理
   ======================================== */

/**
 * 仮交代内容を正式な交代として確定する。
 *
 * 直前の確定済みオーダーとの差分がある場合のみ、
 * 交代履歴を追加する。
 *
 * @param {Object} game 試合情報
 * @returns {Object} 変更後の試合情報
 */
export function confirmSubstitution(
    game,
    customChanges = null
) {
    // 試合中かつ交代編集中のみ確定可能とする。
    if (!game ||
        game.status !== GAME_PLAYING ||
        !game.isEditingSubstitution) {

        throw new Error("選手交代を確定できません。");
    }

    // 元の試合情報を直接変更しない。
    const nextGame = structuredClone(game);


    // ----------------------------------------
    // 交代差分確認
    // ----------------------------------------
    if (hasSubstitutionDifference(nextGame)) {

        // 交代内容が指定されている場合は指定内容を使用し、
        // 指定されていない場合は差分から自動生成する。
        const changes =
            customChanges ?? getSubstitutionChanges(nextGame);

        // 交代履歴を追加する。
        nextGame.substitutionHistory.push({

            // 交代確定回数
            sequence:
                nextGame.substitutionHistory.length + 1,

            // 交代確定日時
            confirmedAt: new Date().toISOString(),

            // 交代内容
            changes: changes
        });


        // ----------------------------------------
        // 出場済みフラグの更新
        // ----------------------------------------

        // 現在出場中の選手の背番号を取得する。
        const activeNumbers = new Set(
            nextGame.temporaryOrder.map(
                item => item.number
            )
        );

        // 現在出場している全選手を出場済みにする。
        nextGame.registeredPlayers.forEach(player => {

            if (activeNumbers.has(player.number)) {

                player.hasPlayed = true;
            }

            // 一度出場済みとなった選手については、
            // ベンチに戻ってもフラグを解除しない。
        });
    }


    // ----------------------------------------
    // 確定済みオーダー更新
    // ----------------------------------------

    // 仮オーダーを直前の確定済みオーダーとして
    // ディープコピーする。
    nextGame.confirmedOrder =
        structuredClone(nextGame.temporaryOrder);

    // 交代編集中状態を解除する。
    nextGame.isEditingSubstitution = false;

    return nextGame;
}


/* ========================================
   交代キャンセル処理
   ======================================== */

/**
 * 未確定の交代内容を全てキャンセルする。
 *
 * 直前の確定済みオーダーを復元し、
 * 交代編集中状態を解除する。
 *
 * @param {Object} game 試合情報
 * @returns {Object} 変更後の試合情報
 */
export function cancelSubstitution(game) {

    // 試合中かつ交代編集中のみ取消可能とする。
    if (!game ||
        game.status !== GAME_PLAYING ||
        !game.isEditingSubstitution) {

        throw new Error("選手交代を取り消せません。");
    }

    // 元の試合情報を直接変更しない。
    const nextGame = structuredClone(game);

    // 直前の確定済みオーダーに戻す。
    nextGame.temporaryOrder =
        structuredClone(nextGame.confirmedOrder);

    // 交代編集中状態を解除する。
    nextGame.isEditingSubstitution = false;

    // 出場済みフラグおよび履歴は変更しない。

    return nextGame;
}

/* ===== 代打・代打予約処理 ===== */

/**
 * 選択情報から代打対象の打順と背番号を取得する。
 *
 * @param {Object} first 選択元
 * @param {Object} second 選択先
 * @returns {Object|null} 代打選択情報
 */
export function getPinchHitSelection(first, second) {

    if (!first || !second) {
        return null;
    }

    // オーダーからベンチを選択した場合
    if (first.type === SELECTION_ORDER &&
        second.type === SELECTION_BENCH) {

        return {
            battingOrder: first.value,
            number: second.value
        };
    }

    // ベンチからオーダーを選択した場合
    if (first.type === SELECTION_BENCH &&
        second.type === SELECTION_ORDER) {

        return {
            battingOrder: second.value,
            number: first.value
        };
    }

    // 代打操作ではない場合
    return null;
}


/**
 * 指定打順の代打予約情報を取得する。
 *
 * @param {Object} game 試合情報
 * @param {number} battingOrder 打順
 * @returns {Object|null} 代打予約情報
 */
export function getPinchHitReservation(
    game,
    battingOrder
) {

    return game.pinchHitReservations.find(
        item => item.battingOrder === battingOrder
    ) ?? null;
}


/**
 * 指定選手を代打として使用可能か判定する。
 *
 * 新規代打の確定および予約済み代打の確定で使用する。
 *
 * @param {Object} game 試合情報
 * @param {number} battingOrder 打順
 * @param {number} number 背番号
 * @returns {boolean} 使用可能な場合はtrue
 */
export function canUsePinchHit(
    game,
    battingOrder,
    number
) {

    // 試合中のみ代打操作を許可する。
    if (!game ||
        game.status !== GAME_PLAYING ||
        game.isEditingSubstitution) {

        return false;
    }

    // 指定打順の予約情報を取得する。
    const reservation = getPinchHitReservation(
        game,
        battingOrder
    );

    // 既存予約と異なる選手は使用不可。
    if (reservation &&
        reservation.number !== number) {

        return false;
    }

    // 同じ選手が別の打順に予約されている場合は不可。
    const isReservedElsewhere =
        game.pinchHitReservations.some(
            item => item.number === number &&
                item.battingOrder !== battingOrder
        );

    if (isReservedElsewhere) {
        return false;
    }

    // 予約済み代打の有効性確認時は、
    // 対象予約だけを除外した判定用情報を生成する。
    // 元の試合情報は変更しない。
    const checkGame = {
        ...game,

        pinchHitReservations:
            game.pinchHitReservations.filter(
                item => item.battingOrder !== battingOrder
            )
    };

    // 既存の選手交代可否判定を使用する。
    return canSelectSubstitutionTarget(
        checkGame,
        {
            type: SELECTION_ORDER,
            value: battingOrder
        },
        {
            type: SELECTION_BENCH,
            value: number
        }
    );
}


/**
 * 代打を予約する。
 *
 * オーダー、守備位置、出場情報、
 * 交代履歴は変更しない。
 *
 * @param {Object} game 試合情報
 * @param {number} battingOrder 打順
 * @param {number} number 背番号
 * @returns {Object} 変更後の試合情報
 */
export function reservePinchHit(
    game,
    battingOrder,
    number
) {

    // 代打として使用可能か確認する。
    if (!canUsePinchHit(game, battingOrder, number)) {
        throw new Error("代打予約できません。");
    }

    // 予約済み打順への重複登録を禁止する。
    if (getPinchHitReservation(game, battingOrder)) {
        throw new Error("既に代打が予約されています。");
    }

    const nextGame = structuredClone(game);

    // 代打予約情報を追加する。
    nextGame.pinchHitReservations.push({
        battingOrder: battingOrder,
        number: number
    });

    return nextGame;
}


/**
 * 代打を確定する。
 *
 * 新規代打と予約済み代打の両方に対応する。
 * 元の選手の打順・守備位置を引き継ぐ。
 *
 * @param {Object} game 試合情報
 * @param {number} battingOrder 打順
 * @param {number} number 背番号
 * @returns {Object} 変更後の試合情報
 */
export function confirmPinchHit(
    game,
    battingOrder,
    number
) {

    // 代打として使用可能か確認する。
    if (!canUsePinchHit(game, battingOrder, number)) {
        throw new Error("代打を確定できません。");
    }

    const nextGame = structuredClone(game);

    // 打順を配列インデックスに変換する。
    const index = battingOrder - 1;

    // 背番号のみ変更し、守備位置は引き継ぐ。
    nextGame.temporaryOrder[index].number = number;

    // 確定対象の代打予約を解除する。
    nextGame.pinchHitReservations =
        nextGame.pinchHitReservations.filter(
            item => item.battingOrder !== battingOrder
        );

    // 既存の交代確定処理を利用するため、
    // 一時的に交代編集中状態にする。
    nextGame.isEditingSubstitution = true;

    // 代打用の交代履歴内容を生成する。
    const changes = [
        `${battingOrder}番 ⇐ 背番号${number}（代打）`
    ];

    // 既存の交代確定処理を実行する。
    // 確定済みオーダー更新、出場済みフラグ更新、
    // 交代履歴追加を共通処理で行う。
    return confirmSubstitution(nextGame, changes);
}


/**
 * 代打予約を取り消す。
 *
 * 実際のオーダーには影響を与えない。
 *
 * @param {Object} game 試合情報
 * @param {number} battingOrder 打順
 * @returns {Object} 変更後の試合情報
 */
export function cancelPinchHitReservation(
    game,
    battingOrder
) {

    // 操作可能状態を確認する。
    if (!game ||
        game.status !== GAME_PLAYING ||
        game.isEditingSubstitution ||
        !getPinchHitReservation(game, battingOrder)) {

        throw new Error("代打予約を取り消せません。");
    }

    const nextGame = structuredClone(game);

    // 指定された打順の予約のみ解除する。
    nextGame.pinchHitReservations =
        nextGame.pinchHitReservations.filter(
            item => item.battingOrder !== battingOrder
        );

    return nextGame;
}
