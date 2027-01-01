/**
 * ============================================================
 * ファイル名：app.js
 * 概要      ：アプリケーション起動・画面制御処理
 *
 * アプリケーションの初期化および画面イベントの制御を行う。
 * 現段階では選手マスタ管理画面の制御を実装する。
 * ============================================================
 */

import {
    GRADE_LIST,
    GRADE_NAMES,
    GRADE_MIN,
    GRADE_MAX,
    GAME_PREPARING,
    GAME_PLAYING,
    GAME_FINISHED,
    GAME_STATUS_NAMES,
    GAME_TYPE_PRACTICE,
    GAME_TYPE_OFFICIAL,
    GAME_TYPE_NAMES,
    DEFAULT_GAME_TYPE,
    POSITION_LIST,
    POSITION_NAMES,
    POSITION_SHORT_NAMES
} from "./constants.js";

import {
    createPlayer,
    loadPlayers,
    savePlayers,
    validatePlayers,
    findPlayer,
    getCurrentGrade,
    getGradeName,
    getFullName,
    createPlayerExportJson,
    parsePlayerImportJson,
    getShortName,
    readPlayerPhoto
} from "./players.js";

import {
    getTodayDate,
    registerGame,
    loadGames,
    loadGame,
    deleteGame,
    saveGame,
    canStartGame,
    clearGameOrder,
    startGame,
    returnToOrderEditing,
    finishGame,
    updateRegisteredPlayers,
    updateGameReentry
} from "./games.js";

import {
    SELECTION_ORDER,
    SELECTION_FIELD,
    SELECTION_BENCH,
    isSameSelection,
    canSelectOrderTarget,
    applyOrderSelection
} from "./order.js";

import {
    hasSubstitutionDifference,
    isBenchPlayerAvailable,
    canSelectSubstitutionTarget,
    applySubstitutionSelection,
    getSubstitutionChanges,
    confirmSubstitution,
    cancelSubstitution,
    getPinchHitSelection,
    getPinchHitReservation,
    canUsePinchHit,
    reservePinchHit,
    confirmPinchHit,
    cancelPinchHitReservation
} from "./substitution.js";

/* ============================================================
 * 内部変数
 * ============================================================ */

// 保存済み選手一覧
// DBから読み込んだ情報、または直前に保存した情報を保持する。
let savedPlayers = [];

// 編集中選手一覧
// 選手の追加・編集・削除は本データに対して行う。
let workingPlayers = [];

// ===== 選手写真管理用内部変数 =====

// アプリ標準の汎用人物画像
const DEFAULT_PLAYER_PHOTO_URL = "./player-default.png";

// 選手登録・編集中の個人写真
let editingPhotoDataUrl = null;

// 編集対象選手の背番号
// nullの場合は新規登録状態とする。
// 背番号0も有効なため、未選択状態にはnullを使用する。
let editingNumber = null;

// 初期化完了フラグ
let isReady = false;

// DBアクセス中フラグ
// DB操作中の二重操作を防止するために使用する。
let isBusy = false;


/* ============================================================
 * HTML要素取得
 *
 * HTML側で定義されたidを使用して操作対象を取得する。
 * 各処理から共通して参照できるようにまとめて管理する。
 * ============================================================ */

const elements = {

    form: document.getElementById("player-form"),

    formTitle: document.getElementById("player-form-title"),

    number: document.getElementById("player-number"),

    lastName: document.getElementById("player-last-name"),

    firstName: document.getElementById("player-first-name"),

    grade: document.getElementById("player-grade"),

    submit: document.getElementById("player-submit"),

    editCancel: document.getElementById("player-edit-cancel"),

    list: document.getElementById("player-list"),

    count: document.getElementById("player-count"),

    status: document.getElementById("player-status"),

    formStatus: document.getElementById("player-form-status"),

    save: document.getElementById("player-save"),

    discard: document.getElementById("player-discard")
};

/* ============================================================
 * 試合管理用内部変数
 * ============================================================ */

// 試合情報DBアクセス中フラグ
// 試合登録や削除処理の二重実行を防止する。
let isGameBusy = false;

// 試合一覧読み込み完了フラグ
let isGameListReady = false;

/* ========================================
   選手マスタ共有機能：画面要素
   ======================================== */

const playerTransferElements = {

    // インポートボタン
    importButton:
        document.getElementById("player-import-button"),

    // エクスポートボタン
    exportButton:
        document.getElementById("player-export-button"),

    // インポートファイル選択欄
    importFile:
        document.getElementById("player-import-file")
};

// ===== 選手写真関連HTML要素取得 =====

const photoElements = {

    // 個人写真表示領域
    preview:
        document.getElementById("player-photo-preview"),

    // 個人写真登録状態
    state:
        document.getElementById("player-photo-state"),

    // 写真ファイル選択欄
    file:
        document.getElementById("player-photo-file"),

    // 写真選択ボタン
    select:
        document.getElementById("player-photo-select"),

    // 写真削除ボタン
    remove:
        document.getElementById("player-photo-remove")
};

/* ============================================================
 * 試合管理画面HTML要素取得
 * ============================================================ */

const gameElements = {

    // 画面領域
    listScreen:
        document.getElementById("game-list-screen"),

    registerScreen:
        document.getElementById("game-register-screen"),

    playerScreen:
        document.getElementById("player-master-screen"),


    // 試合一覧画面
    list:
        document.getElementById("game-list"),

    count:
        document.getElementById("game-count"),

    listStatus:
        document.getElementById("game-list-status"),

    newGame:
        document.getElementById("new-game"),

    openPlayerMaster:
        document.getElementById("open-player-master"),


    // 試合情報登録画面
    form:
        document.getElementById("game-register-form"),

    date:
        document.getElementById("game-date"),

    opponent:
        document.getElementById("game-opponent"),

    type:
        document.getElementById("game-type"),

    memo:
        document.getElementById("game-memo"),

    registerStatus:
        document.getElementById("game-register-status"),

    submit:
        document.getElementById("game-register-submit"),

    cancel:
        document.getElementById("game-register-cancel"),


    // 選手マスタ画面
    playerBack:
        document.getElementById("player-master-back")
};

/* ============================================================
 * 試合メイン画面用内部変数
 * ============================================================ */

// 現在操作対象となっている試合情報
// 試合未選択時はnullとする。
let currentGame = null;

/**
 * 現在選択中のオーダー、守備位置、
 * またはベンチ選手の情報を保持する。
 *
 * type  : 選択対象種別
 * value : 打順、守備位置、または背番号
 *
 * nullの場合は未選択状態とする。
 */
let selectedOrderTarget = null;

/**
 * 現在操作中の代打情報を保持する。
 *
 * battingOrder : 交代対象打順
 * number       : 代打選手の背番号
 * isReserved   : 予約済み代打の場合はtrue
 *
 * nullの場合は代打未選択状態とする。
 */
let pinchHitTarget = null;

/* ============================================================
 * 試合メイン画面HTML要素取得
 * ============================================================ */

const mainElements = {

    // 試合メイン画面
    screen:
        document.getElementById("game-main-screen"),

    // メニュー
    menu:
        document.getElementById("game-main-menu"),

    // 試合一覧へ戻るボタン
    back:
        document.getElementById("game-main-back"),

    // ベンチ登録ボタン
    benchRegister:
        document.getElementById("game-bench-register"),

    // 設定ボタン
    settings:
        document.getElementById("game-main-settings"),

    // 試合終了ボタン
    finish:
        document.getElementById("game-finish"),

    // 試合日・対戦相手
    title:
        document.getElementById("game-main-title"),

    // 試合種別
    type:
        document.getElementById("game-main-type"),

    // 試合状態
    state:
        document.getElementById("game-main-state"),

    // 試合開始ボタン
    start:
        document.getElementById("game-start"),

    // オーダー編集ボタン
    orderEdit:
        document.getElementById("game-order-edit"),

    // オーダークリアボタン
    orderClear:
        document.getElementById("game-order-clear"),

    // オーダー表示領域
    orderList:
        document.getElementById("game-order-list"),

    // 守備位置表示領域
    fieldPositions:
        document.getElementById("game-field-positions"),

    // ベンチ展開・収納ボタン
    benchToggle:
        document.getElementById("game-bench-toggle"),

    // ベンチ選手一覧
    benchList:
        document.getElementById("game-bench-list"),

    // ベンチ選手数
    benchCount:
        document.getElementById("game-bench-count"),

    // メッセージ表示領域
    message:
        document.getElementById("game-main-message"),

    // 交代ボタン
    substitution:
        document.getElementById("game-substitution"),

    // 交代編集中マーク
    substitutionMark:
        document.getElementById("game-substitution-mark"),

    // 交代履歴ボタン
    history:
        document.getElementById("game-substitution-history")
};
/* ============================================================
 * ベンチ登録画面用内部変数
 * ============================================================ */

// ベンチ登録画面で選択中の選手の背番号を保持する。
// 学年フィルタの変更による表示・非表示に影響されず、
// 選手の選択状態を維持するために使用する。
let benchSelectedNumbers = new Set();

/* ==================================================
 * 試合設定画面の要素取得
 * ================================================== */
const settingsElements = {
    dialog: document.getElementById("game-settings-dialog"),
    allowReentry: document.getElementById("game-settings-allow-reentry"),
    status: document.getElementById("game-settings-status"),
    cancel: document.getElementById("game-settings-cancel"),
    save: document.getElementById("game-settings-save")
};

/* ===== 代打・代打予約画面要素 ===== */
const pinchHitElements = {

    // 代打ダイアログ
    dialog:
        document.getElementById("game-pinch-hit-dialog"),

    // ダイアログ見出し
    title:
        document.getElementById("game-pinch-hit-dialog-title"),

    // 交代対象打順
    battingOrder:
        document.getElementById("game-pinch-hit-batting-order"),

    // 交代元選手
    before:
        document.getElementById("game-pinch-hit-before"),

    // 代打選手
    after:
        document.getElementById("game-pinch-hit-after"),

    // 処理結果メッセージ
    status:
        document.getElementById("game-pinch-hit-status"),

    // 閉じるボタン
    close:
        document.getElementById("game-pinch-hit-close"),

    // キャンセル・予約取消ボタン
    cancel:
        document.getElementById("game-pinch-hit-cancel"),

    // 予約ボタン
    reserve:
        document.getElementById("game-pinch-hit-reserve"),

    // 確定ボタン
    confirm:
        document.getElementById("game-pinch-hit-confirm")
};

/* ===== 交代確認・交代履歴画面要素 ===== */
const substitutionElements = {

    // 交代確認ダイアログ
    dialog:
        document.getElementById("game-substitution-dialog"),

    // 交代内容表示領域
    list:
        document.getElementById("game-substitution-list"),

    // 処理結果メッセージ
    status:
        document.getElementById("game-substitution-status"),

    // ダイアログを閉じるボタン
    close:
        document.getElementById("game-substitution-dialog-close"),

    // 交代確定ボタン
    confirm:
        document.getElementById("game-substitution-confirm"),

    // 交代キャンセルボタン
    cancel:
        document.getElementById("game-substitution-cancel"),

    // 交代履歴ダイアログ
    historyDialog:
        document.getElementById("game-history-dialog"),

    // 交代履歴表示領域
    historyList:
        document.getElementById("game-history-list"),

    // 交代履歴を閉じるボタン
    historyClose:
        document.getElementById("game-history-close")
};

/* ============================================================
 * ベンチ登録画面HTML要素取得
 * ============================================================ */
const benchElements = {

    // ベンチ登録ダイアログ
    dialog:
        document.getElementById("game-bench-dialog"),

    // 学年絞り込み領域
    gradeFilter:
        document.getElementById("game-bench-grade-filter"),

    // 選手一覧
    list:
        document.getElementById("game-bench-register-list"),

    // 選択人数
    selectedCount:
        document.getElementById("game-bench-selected-count"),

    // 参加選手の一括チェックボタン
    playerSelectAll:
        document.getElementById("game-bench-player-select-all"),

    // 参加選手の一括チェック解除ボタン
    playerClearAll:
        document.getElementById("game-bench-player-clear-all"),

    // メッセージ表示領域
    status:
        document.getElementById("game-bench-register-status"),

    // 登録確定ボタン
    submit:
        document.getElementById("game-bench-register-submit"),

    // 対象学年の一括チェックボタン
    gradeSelectAll: document.getElementById("game-bench-grade-select-all"),

    // 対象学年の一括チェック解除ボタン
    gradeClearAll: document.getElementById("game-bench-grade-clear-all"),

    // キャンセルボタン
    cancel:
        document.getElementById("game-bench-register-cancel")
};

/* ============================================================
 * 変更有無判定処理
 * ============================================================ */

/**
 * 概要   ：保存済み選手一覧と編集中選手一覧を比較する。
 *
 * 引数   ：なし
 * 戻り値 ：true  - 未保存の変更あり
 *          false - 未保存の変更なし
 *
 * 備考   ：選手一覧は背番号順に整列されていること。
 */
function hasChanges() {

    // オブジェクト配列をJSON文字列に変換して比較する。
    return JSON.stringify(savedPlayers) !==
        JSON.stringify(workingPlayers);
}

// ===== 選手写真表示共通処理 =====

/**
 * 概要   ：指定された画像要素に選手写真を設定する。
 *
 * 引数   ：image - 表示対象の画像要素
 *          photoDataUrl - 個人写真
 * 戻り値 ：なし
 */
function setPlayerPhoto(image, photoDataUrl) {

    // 以前の画像読み込みエラー処理を解除する。
    image.onerror = null;

    // 個人写真が登録されている場合
    if (photoDataUrl) {

        // 写真の読み込みに失敗した場合は汎用人物画像を使用する。
        image.onerror = () => {

            // エラー処理の繰り返しを防止する。
            image.onerror = null;

            image.src = DEFAULT_PLAYER_PHOTO_URL;
        };

        image.src = photoDataUrl;

    } else {

        // 個人写真が未登録の場合は汎用人物画像を使用する。
        image.src = DEFAULT_PLAYER_PHOTO_URL;
    }
}

/**
 * 概要   ：選手一覧などで使用する写真要素を生成する。
 *
 * 引数   ：player - 選手情報
 * 戻り値 ：HTMLImageElement
 */
function createPlayerAvatar(player) {

    const image = document.createElement("img");

    image.className = "player-avatar";
    image.alt = "";

    setPlayerPhoto(image, player?.photoDataUrl);

    return image;
}

// ===== 個人写真編集処理 =====

/**
 * 概要   ：選手登録・編集画面の写真表示を更新する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function renderPlayerPhotoPreview() {

    // 写真プレビューを更新する。
    setPlayerPhoto(
        photoElements.preview,
        editingPhotoDataUrl
    );

    // 個人写真の登録状態を表示する。
    photoElements.state.textContent =
        editingPhotoDataUrl !== null
            ? "個人写真あり"
            : "個人写真未登録";
}


/**
 * 概要   ：選択された個人写真を読み込む。
 *
 * 引数   ：file - 選択された画像ファイル
 * 戻り値 ：Promise<void>
 */
async function selectPlayerPhoto(file) {

    // 操作可能状態を確認する。
    if (!isReady || isBusy || !file) {
        return;
    }

    // 写真読み込み中は他の操作を禁止する。
    isBusy = true;

    updateControls();

    try {

        // 写真ファイルを読み込む。
        editingPhotoDataUrl = await readPlayerPhoto(file);

        // 写真プレビューを更新する。
        renderPlayerPhotoPreview();

        showPlayerFormMessage(
            "写真を選択しました。"
        );

    } catch (error) {

        // 読み込み失敗時は変更前の写真を保持する。
        showPlayerFormMessage(error.message, "error");

    } finally {

        // 操作禁止状態を解除する。
        isBusy = false;

        updateControls();
    }
}


/**
 * 概要   ：編集中の個人写真を解除する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function removePlayerPhoto() {

    if (!isReady || isBusy) {
        return;
    }

    // 個人写真を未登録状態に戻す。
    editingPhotoDataUrl = null;

    // 汎用人物画像を表示する。
    renderPlayerPhotoPreview();

    updateControls();

    showPlayerFormMessage("個人写真を解除しました。");
}

/* ============================================================
 * メッセージ表示処理
 * ============================================================ */

/**
 * 概要   ：画面上に処理結果などのメッセージを表示する。
 *
 * 引数   ：message - 表示するメッセージ
 *          type    - メッセージ種別
 *                    success : 正常
 *                    error   : 異常
 *                    warning : 注意
 *
 * 戻り値 ：なし
 */
function showMessage(message, type = "") {

    // 以前のメッセージ種別を解除する。
    elements.status.className = "status-message";

    // メッセージ種別に応じたスタイルを設定する。
    if (type !== "") {
        elements.status.classList.add(`status-${type}`);
    }

    // メッセージを表示する。
    elements.status.textContent = message;
}

/**
 * 概要   ：選手登録・編集領域にメッセージを表示する。
 *
 * 引数   ：message - 表示するメッセージ
 *          type    - メッセージ種別
 * 戻り値 ：なし
 */
function showPlayerFormMessage(message, type = "") {

    // 以前のメッセージ種別を解除する。
    elements.formStatus.className = "status-message";

    // メッセージ種別に応じたスタイルを設定する。
    if (type !== "") {
        elements.formStatus.classList.add(
            `status-${type}`
        );
    }

    // メッセージを表示する。
    elements.formStatus.textContent = message;
}

/* ============================================================
 * 学年選択肢生成処理
 * ============================================================ */

/**
 * 概要   ：学年選択用のプルダウン項目を生成する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function createGradeOptions() {

    // 既存の選択肢を全て削除する。
    elements.grade.replaceChildren();

    // 未選択状態の選択肢を追加する。
    const blankOption = document.createElement("option");

    blankOption.value = "";
    blankOption.textContent = "選択してください";

    elements.grade.appendChild(blankOption);

    // 共通定義から学年選択肢を生成する。
    for (const grade of GRADE_LIST) {

        const option = document.createElement("option");

        option.value = String(grade);
        option.textContent = GRADE_NAMES[grade];

        elements.grade.appendChild(option);
    }
}


/* ============================================================
 * 選手入力欄初期化処理
 * ============================================================ */

/**
 * 概要   ：選手入力欄を初期化し、新規登録状態に戻す。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function resetPlayerForm() {

    // 編集対象を解除する。
    editingNumber = null;

    // 学年選択肢を初期状態に戻す。
    createGradeOptions();

    // フォーム内の入力値を初期化する。
    elements.form.reset();

    // 個人写真を初期化する。
    editingPhotoDataUrl = null;

    // 汎用人物画像を表示する。
    renderPlayerPhotoPreview();

    // フォーム用メッセージを初期化する。
    showPlayerFormMessage("");

    // 画面表示を新規登録状態に戻す。
    elements.formTitle.textContent = "選手登録";
    elements.submit.textContent = "選手追加";

    // 編集取消ボタンを非表示にする。
    elements.editCancel.hidden = true;
}


/* ============================================================
 * 操作可否制御処理
 * ============================================================ */

/**
 * 概要   ：現在の処理状態に応じて各操作の可否を設定する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function updateControls() {

    // 初期化未完了またはDB処理中は操作不可とする。
    const locked = !isReady || isBusy;

    // 選手編集状態を判定する。
    const isEditing = editingNumber !== null;

    // 未保存変更の有無を確認する。
    const changed = hasChanges();


    /* --------------------------------------------------------
     * 入力欄・登録ボタン制御
     * -------------------------------------------------------- */

    elements.number.disabled = locked;
    elements.lastName.disabled = locked;
    elements.firstName.disabled = locked;
    elements.grade.disabled = locked;
    elements.submit.disabled = locked;
    elements.editCancel.disabled = locked;

    // 個人写真操作ボタン制御
    photoElements.select.disabled = locked;

    photoElements.remove.disabled =
        locked || editingPhotoDataUrl === null;

    // DB処理中は試合一覧への画面遷移を禁止する。
    gameElements.playerBack.disabled = isBusy;

    /* --------------------------------------------------------
     * 保存・変更取消ボタン制御
     *
     * 変更が存在しない場合は操作不可とする。
     * 個別選手の編集中も操作不可とする。
     * -------------------------------------------------------- */

    elements.save.disabled =
        locked || isEditing || !changed;

    elements.discard.disabled =
        locked || isEditing || !changed;

    // ----------------------------------------
    // 選手マスタ インポート・エクスポート制御
    // ----------------------------------------

    // 初期化未完了、DB処理中、個別選手編集中、
    // または未保存変更がある場合は操作不可とする。
    playerTransferElements.importButton.disabled =
        locked || isEditing || changed;

    playerTransferElements.exportButton.disabled =
        locked || isEditing || changed;

    /* --------------------------------------------------------
     * 選手一覧内の操作ボタン制御
     *
     * 個別選手の編集中に別選手を操作することで、
     * 編集途中の入力値が失われることを防止する。
     * -------------------------------------------------------- */

    const buttons =
        elements.list.querySelectorAll("button");

    for (const button of buttons) {

        button.disabled = locked || isEditing;
    }
}


/* ============================================================
 * テーブルセル生成処理
 * ============================================================ */

/**
 * 概要   ：指定された文字列を持つテーブルセルを生成する。
 *
 * 引数   ：row   - セルを追加するテーブル行
 *          value - 表示内容
 *
 * 戻り値 ：生成したテーブルセル
 *
 * 備考   ：入力された選手名などがHTMLとして解釈される
 *          ことを防止するため、textContentを使用する。
 */
function appendCell(row, value) {

    const cell = document.createElement("td");

    cell.textContent = String(value);

    row.appendChild(cell);

    return cell;
}


/* ============================================================
 * 選手一覧表示処理
 * ============================================================ */

/**
 * 概要   ：編集中選手一覧を画面に表示する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function renderPlayers() {

    // 背番号の昇順に整列する。
    workingPlayers.sort((a, b) => a.number - b.number);

    // 既存の表示内容を全て削除する。
    elements.list.replaceChildren();

    // 登録選手数を表示する。
    elements.count.textContent = `${workingPlayers.length}人`;


    /* --------------------------------------------------------
     * 選手情報が存在しない場合
     * -------------------------------------------------------- */

    if (workingPlayers.length === 0) {

        const row = document.createElement("tr");

        const cell = appendCell(
            row,
            "選手が登録されていません。"
        );

        // 6列分を1つのセルとして表示する。
        cell.colSpan = 6;

        elements.list.appendChild(row);

        updateControls();

        return;
    }


    /* --------------------------------------------------------
     * 選手情報表示行の生成
     * -------------------------------------------------------- */

    for (const player of workingPlayers) {

        // テーブル行を生成する。
        const row = document.createElement("tr");

        // 選手写真表示用セルを生成する。
        const photoCell = document.createElement("td");

        photoCell.appendChild(
            createPlayerAvatar(player)
        );

        row.appendChild(photoCell);

        // 各項目を表示する。
        appendCell(row, player.number);
        appendCell(row, getFullName(player));
        appendCell(row, getShortName(player));
        appendCell(row, getGradeName(player));

        // 操作ボタン用セルを生成する。
        const operationCell = document.createElement("td");


        // 編集ボタンを生成する。
        const editButton = document.createElement("button");

        editButton.type = "button";
        editButton.textContent = "編集";

        editButton.addEventListener("click", () => {

            startPlayerEdit(player.number);
        });

        operationCell.appendChild(editButton);


        // 削除ボタンを生成する。
        const deleteButton = document.createElement("button");

        deleteButton.type = "button";
        deleteButton.textContent = "削除";
        deleteButton.className = "danger-button";

        deleteButton.addEventListener("click", () => {

            removePlayer(player.number);
        });

        operationCell.appendChild(deleteButton);


        // 操作ボタン用セルを行に追加する。
        row.appendChild(operationCell);

        // 生成した行をテーブルに追加する。
        elements.list.appendChild(row);
    }

    // 現在の状態に応じて操作可否を更新する。
    updateControls();
}


/* ============================================================
 * 選手追加・編集反映処理
 * ============================================================ */

/**
 * 概要   ：入力内容を編集中選手一覧に反映する。
 *          新規登録状態の場合は追加し、
 *          編集状態の場合は対象選手を更新する。
 *
 * 引数   ：event - フォーム送信イベント
 * 戻り値 ：なし
 *
 * 備考   ：本処理ではDBへの保存は行わない。
 */
function applyPlayer(event) {

    // HTMLフォーム標準の画面遷移処理を停止する。
    event.preventDefault();

    // 操作不可状態の場合は処理しない。
    if (!isReady || isBusy) {
        return;
    }

    try {

        // 入力情報を取得する。
        // valueAsNumberは入力値を数値として取得する。
        const number = elements.number.valueAsNumber;

        const lastName = elements.lastName.value.trim();

        const firstName = elements.firstName.value.trim();

        const gradeValue = elements.grade.value;

        // 登録・更新対象の選手情報
        let player;


        /* ----------------------------------------------------
         * 学年を変更しない特殊ケース
         *
         * 卒業済み選手など、通常の学年選択範囲外に
         * なった選手でも氏名や背番号を編集可能とする。
         * ---------------------------------------------------- */

        if (gradeValue === "keep") {

            const original =
                findPlayer(workingPlayers, editingNumber);

            if (!original) {
                throw new Error("編集対象が存在しません。");
            }

            player = {
                number: number,
                lastName: lastName,
                firstName: firstName,
                enrollmentYear: original.enrollmentYear,
                photoDataUrl: editingPhotoDataUrl
            };

        } else {

            // 学年未選択チェック
            if (gradeValue === "") {
                throw new Error("学年を選択してください。");
            }

            // 入力情報から選手データを生成する。
            player = createPlayer(
                number,
                lastName,
                firstName,
                Number(gradeValue),
                editingPhotoDataUrl
            );
        }


        /* ----------------------------------------------------
         * 更新後の選手一覧を生成する。
         *
         * 入力チェック失敗時に現在の編集中データが
         * 書き換わらないよう、別の配列を使用する。
         * ---------------------------------------------------- */

        const nextPlayers = [...workingPlayers];

        if (editingNumber === null) {

            // 新規登録
            nextPlayers.push(player);

        } else {

            // 編集対象の配列位置を検索する。
            const index = nextPlayers.findIndex(
                (item) => item.number === editingNumber
            );

            if (index === -1) {
                throw new Error("編集対象が存在しません。");
            }

            // 編集対象選手を更新する。
            nextPlayers[index] = player;
        }


        /* ----------------------------------------------------
         * 更新後データの妥当性チェック
         *
         * 背番号重複などが存在する場合は例外となる。
         * ---------------------------------------------------- */

        validatePlayers(nextPlayers);

        // 正常な場合のみ編集中選手一覧を更新する。
        workingPlayers = nextPlayers;

        // 入力欄を新規登録状態に戻す。
        resetPlayerForm();

        // 選手一覧を再表示する。
        renderPlayers();

        // 現在の変更状態を表示する。
        if (hasChanges()) {

            showMessage(
                "未保存の変更があります。",
                "warning"
            );

        } else {

            showMessage("変更はありません。");
        }

    } catch (error) {

        // 入力エラーを選手登録・編集領域に表示する。
        showPlayerFormMessage(error.message, "error");
    }
}


/* ============================================================
 * 選手編集開始処理
 * ============================================================ */

/**
 * 概要   ：選択された選手の情報を入力欄に設定し、
 *          編集状態へ移行する。
 *
 * 引数   ：number - 編集対象の背番号
 * 戻り値 ：なし
 */
function startPlayerEdit(number) {

    // 操作状態を確認する。
    if (!isReady || isBusy || editingNumber !== null) {
        return;
    }

    // 編集対象選手を検索する。
    const player = findPlayer(workingPlayers, number);

    if (!player) {
        return;
    }

    // 編集対象の背番号を保持する。
    editingNumber = number;

    // 登録済みの個人写真を取得する。
    editingPhotoDataUrl = player.photoDataUrl ?? null;

    // 写真プレビューを更新する。
    renderPlayerPhotoPreview();

    // フォーム用メッセージを初期化する。
    showPlayerFormMessage("");

    // 選手情報を入力欄に設定する。
    elements.number.value = player.number;
    elements.lastName.value = player.lastName;
    elements.firstName.value = player.firstName;

    // 学年選択肢を初期化する。
    createGradeOptions();

    // 現在の学年を算出する。
    const grade = getCurrentGrade(player);


    /* --------------------------------------------------------
     * 学年選択状態の設定
     * -------------------------------------------------------- */

    if (grade >= GRADE_MIN && grade <= GRADE_MAX) {

        // 通常の学年選択範囲内の場合
        elements.grade.value = String(grade);

    } else {

        // 卒業済み選手など、学年選択範囲外の場合
        const option = document.createElement("option");

        option.value = "keep";
        option.textContent =
            `${getGradeName(player)}（学年変更なし）`;

        elements.grade.appendChild(option);

        elements.grade.value = "keep";
    }

    // 画面表示を編集状態に切り替える。
    elements.formTitle.textContent = "選手編集";
    elements.submit.textContent = "編集反映";
    elements.editCancel.hidden = false;

    // 操作可能状態を更新する。
    updateControls();

    showMessage("選手情報を編集中です。");
}


/* ============================================================
 * 個別選手編集取消処理
 * ============================================================ */

/**
 * 概要   ：入力欄で行っている編集中の変更を取り消す。
 *          他の選手に対する未保存変更には影響しない。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function cancelPlayerEdit() {

    // 入力欄を初期化する。
    resetPlayerForm();

    // 操作可否を更新する。
    updateControls();

    if (hasChanges()) {

        showMessage(
            "未保存の変更があります。",
            "warning"
        );

    } else {

        showMessage("");
    }
}


/* ============================================================
 * 選手削除処理
 * ============================================================ */

/**
 * 概要   ：編集中選手一覧から指定選手を削除する。
 *
 * 引数   ：number - 削除対象の背番号
 * 戻り値 ：なし
 *
 * 備考   ：保存ボタンが押されるまではDBに反映しない。
 */
function removePlayer(number) {

    // 操作状態を確認する。
    if (!isReady || isBusy || editingNumber !== null) {
        return;
    }

    // 削除対象となる選手情報を取得する。
    const targetPlayer = workingPlayers.find(
        (player) => player.number === number
    );

    // 削除対象の選手が存在しない場合は処理を終了する。
    if (!targetPlayer) {
        return;
    }

    // 誤操作による選手削除を防止するため、実行確認を行う。
    const result = window.confirm(
        `背番号 ${targetPlayer.number}\n` +
        `${targetPlayer.lastName} ${targetPlayer.firstName}\n\n` +
        "この選手を削除しますか？"
    );

    // キャンセルされた場合は選手情報を変更しない。
    if (!result) {
        return;
    }

    // 指定された背番号以外の選手で配列を再生成する。
    workingPlayers = workingPlayers.filter(
        (player) => player.number !== number
    );

    // 選手一覧を再表示する。
    renderPlayers();

    if (hasChanges()) {

        showMessage(
            "未保存の変更があります。",
            "warning"
        );

    } else {

        showMessage("変更はありません。");
    }
}

/* ========================================
   選手マスタ エクスポート処理
   ======================================== */

/**
 * 保存済み選手情報をJSONファイルとして
 * エクスポートする。
 */
function exportPlayerMaster() {

    // 操作不可状態の場合は処理しない。
    if (playerTransferElements.exportButton.disabled ||
        isBusy) {
        return;
    }

    let objectUrl = null;

    try {

        // 保存済み選手情報からJSON文字列を生成する。
        const jsonText =
            createPlayerExportJson(savedPlayers);

        // JSONファイルとして扱うための
        // Blobオブジェクトを生成する。
        const blob = new Blob(
            [jsonText],
            { type: "application/json;charset=utf-8" }
        );

        // ファイルダウンロード用の一時URLを生成する。
        objectUrl = URL.createObjectURL(blob);

        // ダウンロード用リンクを生成する。
        const link = document.createElement("a");

        link.href = objectUrl;

        // ファイル名にエクスポート日を付与する。
        link.download =
            `baseball-players-${getTodayDate()}.json`;

        // 生成したリンクからダウンロードを開始する。
        document.body.appendChild(link);

        try {

            link.click();

        } finally {

            // 不要となったリンクを削除する。
            link.remove();
        }

        // ダウンロード開始メッセージを表示する。
        showMessage(
            `${savedPlayers.length}人の選手情報の` +
            "エクスポートを開始しました。",
            "success"
        );

    } catch (error) {

        console.error(error);

        showMessage(
            `エクスポートに失敗しました：${error.message}`,
            "error"
        );

    } finally {

        // ダウンロード処理で使用した一時URLを解放する。
        if (objectUrl !== null) {

            setTimeout(() => {

                URL.revokeObjectURL(objectUrl);

            }, 60000);
        }
    }
}

/* ========================================
   選手マスタ インポート処理
   ======================================== */

/**
 * JSONファイルから選手情報を読み込み、
 * 現在の選手マスタを全件置き換える。
 *
 * @param {File} file インポート対象ファイル
 */
async function importPlayerMaster(file) {

    // 操作可能状態を確認する。
    if (!isReady ||
        isBusy ||
        editingNumber !== null ||
        hasChanges() ||
        !file) {

        return;
    }

    // DB処理中状態に移行する。
    isBusy = true;

    // 各操作ボタンを無効化する。
    updateControls();

    showMessage("ファイルを読み込んでいます。");

    try {

        // ----------------------------------------
        // ファイル読み込み・データ検証
        // ----------------------------------------

        // 選択されたファイルの内容を取得する。
        const jsonText = await file.text();

        // JSONデータを解析し、
        // 全選手情報の有効性を確認する。
        const importedPlayers =
            parsePlayerImportJson(jsonText);


        // ----------------------------------------
        // 上書き確認
        // ----------------------------------------

        let confirmMessage =
            "選手マスタをインポートしますか？\n\n" +
            `現在の登録人数：${savedPlayers.length}人\n` +
            `インポート人数：${importedPlayers.length}人\n\n` +
            "現在の選手情報は全て置き換えられます。";

        // 0人のファイルを取り込む場合は、
        // 全選手が削除されることを明示する。
        if (importedPlayers.length === 0) {

            confirmMessage +=
                "\n\n注意：全選手が削除されます。";
        }

        // 試合情報は背番号を参照しているため、
        // 選手マスタの変更による影響を通知する。
        confirmMessage +=
            "\n\n登録済み試合の選手表示にも" +
            "影響する場合があります。";

        // 実行確認を行う。
        const result = window.confirm(confirmMessage);

        if (!result) {

            showMessage(
                "インポートを取り消しました。"
            );

            return;
        }


        // ----------------------------------------
        // 選手情報の保存
        // ----------------------------------------

        showMessage("選手情報を保存しています。");

        // 既存の選手マスタ保存処理を使用する。
        // 全選手の置き換えを一括で実施する。
        await savePlayers(importedPlayers);


        // ----------------------------------------
        // 画面表示用データの更新
        // ----------------------------------------

        // 保存成功後に保存済みデータを更新する。
        savedPlayers = structuredClone(importedPlayers);

        // 編集用データも更新する。
        workingPlayers = structuredClone(savedPlayers);

        // 既存の入力欄初期化処理を実行する。
        resetPlayerForm();

        // 選手一覧を再表示する。
        renderPlayers();

        // 正常終了メッセージを表示する。
        showMessage(
            `${savedPlayers.length}人の選手情報を` +
            "インポートしました。",
            "success"
        );

    } catch (error) {

        console.error(error);

        // ファイル読み込み、データ検証、
        // または保存時のエラーを表示する。
        showMessage(
            `インポートに失敗しました：${error.message}`,
            "error"
        );

    } finally {

        // 正常・異常終了にかかわらず、
        // DB処理中状態を解除する。
        isBusy = false;

        // 各操作ボタンの状態を更新する。
        updateControls();
    }
}

/* ============================================================
 * 選手マスタ保存処理
 * ============================================================ */
/**
 * 概要   ：編集中選手一覧をDBへ一括保存する。
 *
 * 引数   ：なし
 * 戻り値 ：Promise<void>
 */
async function savePlayerMaster() {

    // 保存可能状態を確認する。
    if (!isReady ||
        isBusy ||
        editingNumber !== null ||
        !hasChanges()) {

        return;
    }

    // DB処理中状態に移行する。
    isBusy = true;

    updateControls();

    showMessage("保存中です。");

    try {

        // 選手情報をDBへ保存する。
        await savePlayers(workingPlayers);

        // 保存に成功した場合のみ保存済みデータを更新する。
        // 参照コピーによる意図しない変更を防ぐため、
        // ディープコピーを使用する。
        savedPlayers = structuredClone(workingPlayers);

        showMessage("選手情報を保存しました。", "success");

    } catch (error) {

        // 保存失敗時も編集中データは保持する。
        showMessage(
            `保存に失敗しました：${error.message}`,
            "error"
        );

    } finally {

        // 正常・異常にかかわらずDB処理中状態を解除する。
        isBusy = false;

        updateControls();
    }
}


/* ============================================================
 * 選手マスタ変更取消処理
 * ============================================================ */

/**
 * 概要   ：未保存の変更を全て取り消し、
 *          直前の保存済み状態へ戻す。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function discardPlayerChanges() {

    // 操作可能状態を確認する。
    if (!isReady ||
        isBusy ||
        editingNumber !== null ||
        !hasChanges()) {

        return;
    }

    // 未保存変更が失われるため、実行確認を行う。
    const result = window.confirm(
        "未保存の変更を全て取り消しますか？"
    );

    if (!result) {
        return;
    }

    // 保存済み選手情報をディープコピーする。
    workingPlayers = structuredClone(savedPlayers);

    // 入力欄を初期化する。
    resetPlayerForm();

    // 選手一覧を再表示する。
    renderPlayers();

    showMessage("変更を取り消しました。", "success");
}


/* ============================================================
 * サービスワーカー登録処理
 * ============================================================ */

/**
 * 概要   ：オフライン動作に必要なサービスワーカーを登録する。
 *
 * 引数   ：なし
 * 戻り値 ：Promise<void>
 */
async function registerServiceWorker() {

    // ブラウザの対応状況を確認する。
    if (!("serviceWorker" in navigator)) {

        console.warn("Service Workerに対応していません。");

        return;
    }

    try {

        await navigator.serviceWorker.register("./sw.js");

        console.log("Service Worker登録完了");

    } catch (error) {

        // 登録失敗時はコンソールへエラーを出力する。
        console.error(
            "Service Worker登録失敗",
            error
        );
    }
}
/* ============================================================
 * 画面切り替え処理
 * ============================================================ */

/**
 * 概要   ：指定された画面のみを表示する。
 *
 * 引数   ：screen - 表示対象のHTML要素
 * 戻り値 ：なし
 */
function showScreen(screen) {

    // ヘッダー領域およびタイトル表示要素を取得する。
    const appHeader = document.getElementById("app-header");
    const appHeaderTitle = document.getElementById("app-header-title");

    // 全画面を非表示にする。
    gameElements.listScreen.hidden = true;
    gameElements.registerScreen.hidden = true;
    gameElements.playerScreen.hidden = true;
    mainElements.screen.hidden = true;

    // 試合メイン画面のメニューを閉じる。
    mainElements.menu.open = false;

    // 遷移先の画面に応じてタイトルを切り替える。
    switch (screen) {

        case gameElements.listScreen:

            // 試合一覧画面
            appHeaderTitle.textContent = "試合一覧";
            break;

        case gameElements.registerScreen:

            // 試合情報登録画面
            appHeaderTitle.textContent = "試合情報登録";
            break;

        case gameElements.playerScreen:

            // 選手マスタ管理画面
            appHeaderTitle.textContent = "選手マスタ管理";
            break;
    }

    // 試合メイン画面のみヘッダー領域を非表示とする。
    appHeader.hidden = (screen === mainElements.screen);

    // 指定された画面のみ表示する。
    screen.hidden = false;

    // 画面切り替え時はスクロール位置を先頭に戻す。
    window.scrollTo(0, 0);
}

/* ============================================================
 * 試合管理画面メッセージ表示処理
 * ============================================================ */

/**
 * 概要   ：指定された領域にメッセージを表示する。
 *
 * 引数   ：target  - メッセージ表示対象のHTML要素
 *          message - 表示するメッセージ
 *          type    - メッセージ種別
 *                    success / error / warning
 *
 * 戻り値 ：なし
 */
function showGameMessage(target, message, type = "") {

    // 既存のメッセージ種別を初期化する。
    target.className = "status-message";

    // メッセージ種別に対応するスタイルを設定する。
    if (type !== "") {

        target.classList.add(`status-${type}`);
    }

    // メッセージを表示する。
    target.textContent = message;
}


/* ============================================================
 * 試合一覧操作可否制御処理
 * ============================================================ */

/**
 * 概要   ：試合一覧画面の操作可否を設定する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function updateGameListControls() {

    // DB処理中または一覧取得失敗時は、
    // 試合の新規登録および削除を禁止する。
    const locked = isGameBusy || !isGameListReady;

    gameElements.newGame.disabled = locked;

    // DB処理中は選手マスタ画面への遷移を禁止する。
    gameElements.openPlayerMaster.disabled = isGameBusy;

    // 試合一覧の「開く」「削除」ボタンを取得する。
    const operationButtons =
        gameElements.list.querySelectorAll(
            ".game-open-button, .game-delete-button"
        );

    // DB処理中などは操作不可とする。
    for (const button of operationButtons) {

        button.disabled = locked;
    }
}


/* ============================================================
 * 試合登録画面操作可否制御処理
 * ============================================================ */

/**
 * 概要   ：試合情報登録画面の操作可否を設定する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function updateGameRegisterControls() {

    // DB処理中は入力操作および画面遷移を禁止する。
    gameElements.date.disabled = isGameBusy;
    gameElements.opponent.disabled = isGameBusy;
    gameElements.type.disabled = isGameBusy;
    gameElements.memo.disabled = isGameBusy;
    gameElements.submit.disabled = isGameBusy;
    gameElements.cancel.disabled = isGameBusy;
}


/* ============================================================
 * 試合一覧表示処理
 * ============================================================ */

/**
 * 概要   ：取得した試合情報を一覧表示する。
 *
 * 引数   ：games - 試合情報配列
 * 戻り値 ：なし
 */
function renderGameList(games) {

    // 既存の一覧表示を削除する。
    gameElements.list.replaceChildren();

    // 登録試合数を表示する。
    gameElements.count.textContent = `${games.length}件`;


    /* --------------------------------------------------------
     * 試合情報が存在しない場合
     * -------------------------------------------------------- */

    if (games.length === 0) {

        const row = document.createElement("tr");

        const cell = appendCell(
            row,
            "試合が登録されていません。"
        );

        // 5列分を1セルとして表示する。
        cell.colSpan = 5;

        gameElements.list.appendChild(row);

        return;
    }


    /* --------------------------------------------------------
     * 試合情報表示行の生成
     * -------------------------------------------------------- */

    for (const game of games) {

        // テーブル行を生成する。
        const row = document.createElement("tr");


        /* ----------------------------------------------------
         * 試合基本情報表示
         * ---------------------------------------------------- */

        // YYYY-MM-DD形式をYYYY/MM/DD形式に変換する。
        appendCell(
            row,
            game.gameDate.replace(/-/g, "/")
        );

        // 対戦相手を表示する。
        appendCell(row, game.opponent);

        // 試合種別を表示する。
        appendCell(
            row,
            GAME_TYPE_NAMES[game.gameType]
        );


        /* ----------------------------------------------------
         * 試合状態表示
         * ---------------------------------------------------- */

        const statusCell = document.createElement("td");

        const statusLabel = document.createElement("span");

        statusLabel.className = "game-status";

        statusLabel.textContent =
            GAME_STATUS_NAMES[game.status] || "不明";

        // 試合状態に応じた色を設定する。
        switch (game.status) {

            case GAME_PREPARING:

                statusLabel.classList.add(
                    "game-status-preparing"
                );

                break;

            case GAME_PLAYING:

                statusLabel.classList.add(
                    "game-status-playing"
                );

                break;

            case GAME_FINISHED:

                statusLabel.classList.add(
                    "game-status-finished"
                );

                break;
        }

        statusCell.appendChild(statusLabel);

        row.appendChild(statusCell);


        /* ----------------------------------------------------
         * 操作ボタン表示
         * ---------------------------------------------------- */

        const operationCell = document.createElement("td");


        // 試合メイン画面表示ボタン
        const openButton = document.createElement("button");

        openButton.type = "button";

        openButton.textContent = "開く";

        openButton.className = "game-open-button";

        // 選択された試合のメイン画面を表示する。
        openButton.addEventListener("click", () => {

            openGameMain(game.gameId);
        });

        operationCell.appendChild(openButton);

        // 試合情報削除ボタン
        const deleteButton = document.createElement("button");

        deleteButton.type = "button";

        deleteButton.textContent = "削除";

        deleteButton.className =
            "danger-button game-delete-button";

        deleteButton.addEventListener("click", () => {

            removeGame(game);
        });

        operationCell.appendChild(deleteButton);


        // テーブル行へ操作ボタンを追加する。
        row.appendChild(operationCell);

        // 試合一覧へ表示行を追加する。
        gameElements.list.appendChild(row);
    }
}


/* ============================================================
 * 試合一覧画面表示処理
 * ============================================================ */

/**
 * 概要   ：試合一覧画面へ遷移し、
 *          DBから最新の試合一覧を取得する。
 *
 * 引数   ：message - 処理完了メッセージ（省略可能）
 *          type    - メッセージ種別（省略可能）
 *
 * 戻り値 ：Promise<void>
 */
async function showGameList(message = "", type = "") {

    // 試合一覧画面へ切り替える。
    showScreen(gameElements.listScreen);

    // DB処理中状態に移行する。
    isGameBusy = true;

    isGameListReady = false;

    updateGameListControls();

    showGameMessage(
        gameElements.listStatus,
        "試合情報を読み込み中です。"
    );

    try {

        // DBから最新の試合一覧を取得する。
        const games = await loadGames();

        // 一覧を表示する。
        renderGameList(games);

        // 試合一覧取得完了状態とする。
        isGameListReady = true;

        // 指定されたメッセージを表示する。
        showGameMessage(
            gameElements.listStatus,
            message,
            type
        );

    } catch (error) {

        // 古い試合一覧が残らないようにする。
        gameElements.list.replaceChildren();

        gameElements.count.textContent = "取得失敗";

        showGameMessage(
            gameElements.listStatus,
            `読み込みに失敗しました：${error.message}`,
            "error"
        );

    } finally {

        // DB処理中状態を解除する。
        isGameBusy = false;

        updateGameListControls();
    }
}


/* ============================================================
 * 試合種別選択肢生成処理
 * ============================================================ */

/**
 * 概要   ：試合種別のプルダウン項目を生成する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function createGameTypeOptions() {

    // 既存の選択肢を全て削除する。
    gameElements.type.replaceChildren();

    // 試合種別の表示順序を指定する。
    const gameTypes = [
        GAME_TYPE_PRACTICE,
        GAME_TYPE_OFFICIAL
    ];

    // 各試合種別の選択肢を生成する。
    for (const gameType of gameTypes) {

        const option = document.createElement("option");

        option.value = String(gameType);

        option.textContent = GAME_TYPE_NAMES[gameType];

        gameElements.type.appendChild(option);
    }

    // 共通定義で指定された初期値を設定する。
    gameElements.type.value = String(DEFAULT_GAME_TYPE);
}


/* ============================================================
 * 試合情報登録画面表示処理
 * ============================================================ */

/**
 * 概要   ：試合情報登録画面を初期化し、表示する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function openGameRegister() {

    // 操作可能状態を確認する。
    if (isGameBusy || !isGameListReady) {

        return;
    }

    // フォームを初期化する。
    gameElements.form.reset();

    // 試合日の初期値に現在日付を設定する。
    gameElements.date.value = getTodayDate();

    // 対戦相手および備考を未入力状態とする。
    gameElements.opponent.value = "";

    gameElements.memo.value = "";

    // 試合種別の選択肢を生成する。
    createGameTypeOptions();

    // メッセージ表示を初期化する。
    showGameMessage(
        gameElements.registerStatus,
        ""
    );

    // 登録画面へ切り替える。
    showScreen(gameElements.registerScreen);

    updateGameRegisterControls();
}


/* ============================================================
 * 試合情報登録処理
 * ============================================================ */

/**
 * 概要   ：入力された試合情報をDBへ新規登録する。
 *          登録成功後は試合一覧画面へ戻る。
 *
 * 引数   ：event - フォーム送信イベント
 * 戻り値 ：Promise<void>
 */
async function submitGameRegister(event) {

    // HTMLフォーム標準の画面遷移を停止する。
    event.preventDefault();

    // 二重登録を防止する。
    if (isGameBusy) {

        return;
    }

    // DB処理中状態へ移行する。
    isGameBusy = true;

    updateGameRegisterControls();

    showGameMessage(
        gameElements.registerStatus,
        "登録中です。"
    );

    try {

        // 試合種別の未選択チェック
        if (gameElements.type.value === "") {

            throw new Error("試合種別を選択してください。");
        }

        // 入力情報から試合情報を生成し、DBへ登録する。
        await registerGame(

            gameElements.date.value,

            gameElements.opponent.value,

            Number(gameElements.type.value),

            gameElements.memo.value
        );

        // 登録成功後は試合一覧へ戻る。
        await showGameList(
            "試合情報を登録しました。",
            "success"
        );

    } catch (error) {

        // 登録失敗時は現在の画面および入力内容を維持する。
        showGameMessage(
            gameElements.registerStatus,
            `登録に失敗しました：${error.message}`,
            "error"
        );

    } finally {

        // DB処理中状態を解除する。
        isGameBusy = false;

        updateGameRegisterControls();
    }
}


/* ============================================================
 * 試合情報登録取消処理
 * ============================================================ */

/**
 * 概要   ：試合情報を登録せずに試合一覧画面へ戻る。
 *
 * 引数   ：なし
 * 戻り値 ：Promise<void>
 */
async function cancelGameRegister() {

    // 登録処理中は画面遷移を禁止する。
    if (isGameBusy) {

        return;
    }

    await showGameList();
}


/* ============================================================
 * 試合情報削除処理
 * ============================================================ */

/**
 * 概要   ：指定された試合情報をDBから削除する。
 *
 * 引数   ：game - 削除対象の試合情報
 * 戻り値 ：Promise<void>
 */
async function removeGame(game) {

    // 操作可能状態を確認する。
    if (isGameBusy || !isGameListReady) {

        return;
    }

    // 削除対象試合を表示し、実行確認を行う。
    const result = window.confirm(

        `${game.gameDate} ${game.opponent}との試合を削除しますか？\n` +
        "オーダーや交代履歴も削除されます。"
    );

    if (!result) {

        return;
    }

    // DB処理中状態へ移行する。
    isGameBusy = true;

    updateGameListControls();

    try {

        // 指定試合をDBから削除する。
        await deleteGame(game.gameId);

        // 最新の試合一覧を表示する。
        await showGameList(
            "試合情報を削除しました。",
            "success"
        );

    } catch (error) {

        showGameMessage(
            gameElements.listStatus,
            `削除に失敗しました：${error.message}`,
            "error"
        );

    } finally {

        // DB処理中状態を解除する。
        isGameBusy = false;

        updateGameListControls();
    }
}


/* ============================================================
 * 選手マスタ画面表示処理
 * ============================================================ */

/**
 * 概要   ：試合一覧画面から選手マスタ管理画面へ遷移する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function openPlayerMasterScreen() {

    // DB処理中は画面遷移を禁止する。
    if (isGameBusy) {

        return;
    }

    // 選手マスタ管理画面へ切り替える。
    showScreen(gameElements.playerScreen);
}


/* ============================================================
 * 選手マスタ画面終了処理
 * ============================================================ */

/**
 * 概要   ：選手マスタ管理画面から試合一覧画面へ戻る。
 *
 * 引数   ：なし
 * 戻り値 ：Promise<void>
 *
 * 備考   ：未保存変更が存在する場合は確認を行う。
 */
async function closePlayerMasterScreen() {

    // DB処理中は画面遷移を禁止する。
    if (isBusy) {

        return;
    }

    // 入力欄に未反映の入力内容があるか確認する。
    const hasInput =
        editingNumber !== null ||
        elements.number.value !== "" ||
        elements.lastName.value !== "" ||
        elements.firstName.value !== "" ||
        elements.grade.value !== "" ||
        editingPhotoDataUrl !== null;

    // 選手一覧の未保存変更、または入力中の内容が
    // 存在する場合は画面遷移の確認を行う。
    if (hasChanges() || hasInput) {

        const result = window.confirm(
            "未保存の変更を取り消して試合一覧へ戻りますか？"
        );

        if (!result) {

            return;
        }
    }

    // 編集中選手情報を保存済み状態へ戻す。
    workingPlayers = structuredClone(savedPlayers);

    // 入力欄および選手一覧を初期化する。
    resetPlayerForm();

    renderPlayers();

    // 正常に初期化済みの場合はメッセージを解除する。
    if (isReady) {

        showMessage("");
    }

    // 試合一覧画面へ戻る。
    await showGameList();
}


/* ============================================================
 * 試合管理画面イベント登録処理
 * ============================================================ */

/**
 * 概要   ：試合管理画面および画面遷移に必要な
 *          イベントを登録する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function registerGameEvents() {

    // 試合設定画面表示イベント
    mainElements.settings.addEventListener(
        "click",
        openGameSettings
    );

    // 試合設定保存イベント
    settingsElements.save.addEventListener(
        "click",
        saveGameSettings
    );

    // 試合設定キャンセルイベント
    settingsElements.cancel.addEventListener(
        "click",
        cancelGameSettings
    );

    // DB処理中のESCキーによる画面閉鎖を禁止する。
    settingsElements.dialog.addEventListener(
        "cancel",
        event => {

            if (isGameBusy) {
                event.preventDefault();
            }
        }
    );

    /* ===== 代打・代打予約関連イベント ===== */

    // 代打ダイアログの閉じるボタン
    pinchHitElements.close.addEventListener(
        "click",
        closePinchHitDialog
    );


    // 代打確定ボタン
    pinchHitElements.confirm.addEventListener(
        "click",
        () => {

            executePinchHitAction("confirm");
        }
    );


    // 代打予約ボタン
    pinchHitElements.reserve.addEventListener(
        "click",
        () => {

            executePinchHitAction("reserve");
        }
    );


    // キャンセル・予約取消ボタン
    pinchHitElements.cancel.addEventListener(
        "click",
        () => {

            executePinchHitAction("cancel");
        }
    );


    // Escキーによるダイアログ終了制御
    pinchHitElements.dialog.addEventListener(
        "cancel",
        event => {

            // 保存処理中は終了操作を禁止する。
            if (isGameBusy) {

                event.preventDefault();
            }
        }
    );


    // ダイアログ終了時の後処理
    pinchHitElements.dialog.addEventListener(
        "close",
        () => {

            // 代打操作中の一時情報を初期化する。
            if (!pinchHitElements.dialog.open) {

                pinchHitTarget = null;
            }
        }
    );

    /* ===== 選手交代関連イベント ===== */

    // 交代ボタン押下イベント
    mainElements.substitution.addEventListener(
        "click",
        openSubstitutionDialog
    );


    // 交代確認画面の閉じるボタン
    substitutionElements.close.addEventListener(
        "click",
        closeSubstitutionDialog
    );


    // 交代確定ボタン
    substitutionElements.confirm.addEventListener(
        "click",
        () => {

            finishSubstitutionEditing(true);
        }
    );

    // 交代クリアボタン
    substitutionElements.cancel.addEventListener(
        "click",
        () => {

            // 未確定の交代内容を全て破棄するため確認を行う。
            const result = window.confirm(
                "未確定の交代内容を全てクリアしますか？\n\n" +
                "直前に確定した状態に戻ります。"
            );

            if (!result) {
                return;
            }

            finishSubstitutionEditing(false);
        }
    );

    // Escキーによるダイアログ終了制御
    substitutionElements.dialog.addEventListener(
        "cancel",
        event => {

            // 保存処理中は閉じる操作を禁止する。
            if (isGameBusy) {

                event.preventDefault();
            }
        }
    );

    // 交代履歴ボタン
    mainElements.history.addEventListener(
        "click",
        openSubstitutionHistory
    );

    // 交代履歴画面の閉じるボタン
    substitutionElements.historyClose.addEventListener(
        "click",
        () => {

            substitutionElements.historyDialog.close();
        }
    );

    // 試合新規作成ボタン
    gameElements.newGame.addEventListener(
        "click",
        openGameRegister
    );

    // 試合情報登録フォーム
    gameElements.form.addEventListener(
        "submit",
        submitGameRegister
    );

    // 試合情報登録キャンセルボタン
    gameElements.cancel.addEventListener(
        "click",
        cancelGameRegister
    );

    // 選手マスタ表示ボタン
    gameElements.openPlayerMaster.addEventListener(
        "click",
        openPlayerMasterScreen
    );

    // 選手マスタ画面終了ボタン
    gameElements.playerBack.addEventListener(
        "click",
        closePlayerMasterScreen
    );

    // 試合メイン画面終了ボタン
    mainElements.back.addEventListener(
        "click",
        closeGameMain
    );

    // ベンチ展開・収納ボタン
    mainElements.benchToggle.addEventListener(
        "click",
        () => {

            // 試合中のみ開閉操作を許可する。
            if (currentGame === null ||
                currentGame.status !== GAME_PLAYING ||
                isGameBusy) {

                return;
            }

            // 現在の展開状態を取得する。
            const expanded =
                mainElements.screen.classList.contains(
                    "is-bench-open"
                );

            // 展開状態を反転する。
            setGameBenchExpanded(!expanded);
        }
    );

    // ベンチ登録画面表示ボタン
    mainElements.benchRegister.addEventListener(
        "click",
        openBenchRegister
    );

    // ベンチ登録確定ボタン
    benchElements.submit.addEventListener(
        "click",
        submitBenchRegister
    );

    // ベンチ登録キャンセルボタン
    benchElements.cancel.addEventListener(
        "click",
        cancelBenchRegister
    );

    // Escキーなどによるダイアログ閉鎖イベント
    benchElements.dialog.addEventListener(
        "cancel",
        (event) => {

            // DB保存処理中はダイアログを閉じない。
            if (isGameBusy) {

                event.preventDefault();
            }
        }
    );

    // 対象学年の全チェックボタン押下イベント
    benchElements.gradeSelectAll.addEventListener("click", () => {
        setAllBenchGradeFilters(true);
    });

    // 対象学年の全チェック解除ボタン押下イベント
    benchElements.gradeClearAll.addEventListener("click", () => {
        setAllBenchGradeFilters(false);
    });

    // 参加選手の全チェックボタン押下イベント
    benchElements.playerSelectAll.addEventListener("click", () => {
        setAllBenchPlayers(true);
    });

    // 参加選手の全チェック解除ボタン押下イベント
    benchElements.playerClearAll.addEventListener("click", () => {
        setAllBenchPlayers(false);
    });

    /* ========================================
       試合状態変更イベント
       ======================================== */

    // 試合開始ボタン押下イベント
    mainElements.start.addEventListener("click", () => {

        executeGameStateChange(
            startGame,
            "現在のオーダーで試合を開始しますか？",
            "試合を開始しました。"
        );
    });


    // オーダークリアボタン押下イベント
    mainElements.orderClear.addEventListener("click", () => {

        executeGameStateChange(
            clearGameOrder,
            "オーダーをクリアしますか？\n" +
            "配置済みの選手は全員ベンチに戻ります。",
            "オーダーをクリアしました。"
        );
    });


    // オーダー編集ボタン押下イベント
    mainElements.orderEdit.addEventListener("click", () => {

        executeGameStateChange(
            returnToOrderEditing,
            "オーダー編集状態に戻りますか？\n\n" +
            "試合開始時のオーダーに戻り、\n" +
            "交代履歴・出場情報・代打予約がリセットされます。",
            "オーダー編集状態に戻りました。"
        );
    });


    // 試合終了ボタン押下イベント
    mainElements.finish.addEventListener("click", () => {

        executeGameStateChange(
            finishGame,
            "試合を終了しますか？\n" +
            "終了後はオーダーや選手交代の変更ができなくなります。",
            "試合を終了しました。"
        );
    });
}

/* ============================================================
 * 試合メイン画面表示処理
 * ============================================================ */

/**
 * 概要   ：指定された試合情報をDBから取得し、
 *          試合メイン画面を表示する。
 *
 * 引数   ：gameId - 表示対象の試合ID
 * 戻り値 ：Promise<void>
 */
async function openGameMain(gameId) {

    // 操作可能状態を確認する。
    if (isGameBusy || !isGameListReady) {

        return;
    }

    // 選手マスタの初期化が完了していることを確認する。
    if (!isReady) {

        showGameMessage(
            gameElements.listStatus,
            "選手情報が正常に読み込まれていません。",
            "error"
        );

        return;
    }

    // DB処理中状態へ移行する。
    isGameBusy = true;

    updateGameListControls();

    try {

        // 指定された試合情報をDBから取得する。
        const game = await loadGame(gameId);

        // 試合情報が存在することを確認する。
        if (!game) {

            throw new Error("指定された試合が存在しません。");
        }

        // 現在の操作対象試合として保持する。
        currentGame = game;

        // ベンチの展開状態を初期化する。
        setGameBenchExpanded(false);

        // 前回の選択情報が残らないように初期化する。
        selectedOrderTarget = null;

        // 試合情報の読み込みが完了したため、
        // 処理中状態を解除する。
        isGameBusy = false;

        // メイン画面を表示する。
        renderGameMain();

        // 試合メイン画面へ切り替える。
        showScreen(mainElements.screen);

    } catch (error) {

        // 操作対象試合を解除する。
        currentGame = null;

        // 試合一覧画面にエラーを表示する。
        showGameMessage(
            gameElements.listStatus,
            `試合情報の取得に失敗しました：${error.message}`,
            "error"
        );

    } finally {

        // DB処理中状態を解除する。
        isGameBusy = false;

        updateGameListControls();
    }
}


/* ============================================================
 * 試合基本情報表示処理
 * ============================================================ */

/**
 * 概要   ：操作対象試合の基本情報を表示する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function renderGameMainInfo() {

    // 試合日を画面表示用形式へ変換する。
    const date = currentGame.gameDate.replace(/-/g, "/");

    // 試合日および対戦相手を表示する。
    mainElements.title.textContent =
        `${date} vs ${currentGame.opponent}`;

    // 試合種別を表示する。
    mainElements.type.textContent =
        GAME_TYPE_NAMES[currentGame.gameType];

    // 試合状態を表示する。
    mainElements.state.textContent =
        GAME_STATUS_NAMES[currentGame.status] || "不明";

    // 以前の試合状態に対応するスタイルを解除する。
    mainElements.state.className = "game-status";

    // 現在の試合状態に対応するスタイルを設定する。
    switch (currentGame.status) {

        case GAME_PREPARING:

            mainElements.state.classList.add(
                "game-status-preparing"
            );

            break;

        case GAME_PLAYING:

            mainElements.state.classList.add(
                "game-status-playing"
            );

            break;

        case GAME_FINISHED:

            mainElements.state.classList.add(
                "game-status-finished"
            );

            break;
    }
}


/* ============================================================
 * オーダー表示処理
 * ============================================================ */

/**
 * オーダーに表示する代打予約ボタンを生成する。
 *
 * @param {Object} reservation 代打予約情報
 * @returns {HTMLButtonElement} 代打予約ボタン
 */
function createPinchHitReservationButton(reservation) {

    // 選手マスタから代打予約選手を取得する。
    const player = findPlayer(
        savedPlayers,
        reservation.number
    );

    // 代打予約ボタンを生成する。
    const button = document.createElement("button");

    button.type = "button";
    button.className = "game-pinch-hit-reservation";

    // 代打予約表示ラベルを生成する。
    const label = document.createElement("span");

    label.className = "pinch-hit-reservation-label";
    label.textContent = "代打予約";

    // 予約選手の背番号と氏名を表示する。
    const name = document.createElement("span");

    name.className = "pinch-hit-reservation-name";

    name.textContent =
        `${reservation.number} ${getFullName(player)}`;

    button.appendChild(label);
    button.appendChild(name);

    // ----------------------------------------
    // ボタン操作可否判定
    // ----------------------------------------

    // 試合中かつ守備交代編集中でない場合に
    // 代打予約ボタンの操作を許可する。
    button.disabled =
        isGameBusy ||
        currentGame.status !== GAME_PLAYING ||
        currentGame.isEditingSubstitution ||
        selectedOrderTarget !== null;

    // ----------------------------------------
    // ボタン押下イベント
    // ----------------------------------------
    button.addEventListener("click", () => {

        // 予約済み代打の確認画面を表示する。
        openPinchHitDialog(
            reservation.battingOrder,
            reservation.number,
            true
        );
    });

    return button;
}

/**
 * 概要   ：現在の編集中オーダーを1番から9番まで表示する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function renderMainOrder() {

    // 既存のオーダー表示を全て削除する。
    mainElements.orderList.replaceChildren();

    // 現在のオーダー情報を取得する。
    const order = currentGame.temporaryOrder;

    // 打順ごとの表示要素を生成する。
    for (let index = 0; index < order.length; index++) {

        const item = order[index];

        // オーダー選手表示用ボタンを生成する。
        const button = document.createElement("button");

        button.type = "button";

        button.className = "game-order-item";

        // 配列位置から打順を設定する。
        button.dataset.battingOrder = String(index + 1);


        /* ----------------------------------------------------
         * 打順表示
         * ---------------------------------------------------- */

        const battingOrder = document.createElement("span");

        battingOrder.className = "game-order-number";
        battingOrder.textContent = `${index + 1}番`;

        button.appendChild(battingOrder);

        // 選手写真表示領域を生成する。
        const photo = document.createElement("span");

        photo.className = "game-order-photo";

        button.appendChild(photo);


        /* ----------------------------------------------------
         * 選手情報表示
         * ---------------------------------------------------- */

        const playerName = document.createElement("span");

        playerName.className = "game-order-player-name";

        if (item.number === null) {

            // 選手未配置の場合
            playerName.textContent = "未設定";

            button.classList.add("is-empty");

        } else {

            // 背番号をキーに選手マスタから情報を取得する。
            const player = findPlayer(
                savedPlayers,
                item.number
            );

            // 選手写真を表示する。
            photo.appendChild(
                createPlayerAvatar(player)
            );

            // 背番号・選手氏名を表示する。
            playerName.textContent =
                `${item.number} ${getFullName(player)}`;
        }

        button.appendChild(playerName);


        /* ----------------------------------------------------
         * 守備位置表示
         * ---------------------------------------------------- */

        const position = document.createElement("span");

        if (item.position === null) {

            position.textContent = "－";

        } else {

            position.textContent =
                POSITION_SHORT_NAMES[item.position];
        }

        button.appendChild(position);

        // オーダーボタンの選択状態と操作可否を設定する。
        configureOrderSelectionButton(
            button,
            SELECTION_ORDER,
            Number(button.dataset.battingOrder)
        );

        // オーダー表示領域に追加する。
        // 対象打順の代打予約情報を取得する。
        const reservation = getPinchHitReservation(
            currentGame,
            Number(button.dataset.battingOrder)
        );

        // ----------------------------------------
        // 代打予約あり
        // ----------------------------------------
        if (reservation !== null) {

            // 現在の選手と代打予約選手を
            // 横並びに表示するための領域を生成する。
            const row = document.createElement("div");

            row.className = "game-order-reserved-row";

            // 現在の選手ボタンを追加する。
            row.appendChild(button);

            // 代打予約選手ボタンを追加する。
            row.appendChild(
                createPinchHitReservationButton(reservation)
            );

            // オーダー一覧に追加する。
            mainElements.orderList.appendChild(row);

        } else {

            // 代打予約がない場合は通常通り表示する。
            mainElements.orderList.appendChild(button);
        }
    }
}

/* ========================================
   オーダー設定時の選択操作処理
   ======================================== */

/**
 * 試合状態に応じて選択操作の可否を判定する。
 *
 * @param {Object} game 試合情報
 * @param {Object} first 選択元
 * @param {Object|null} second 選択先
 * @returns {boolean} 操作可能な場合はtrue
 */
function canSelectGameTarget(
    game,
    first,
    second = null
) {

    // 試合情報が存在しない場合は操作不可。
    if (!game) {
        return false;
    }

    // 試合開始前の場合はオーダー設定判定を行う。
    if (game.status === GAME_PREPARING) {

        return canSelectOrderTarget(
            game,
            first,
            second
        );
    }

    // 試合中の場合は選手交代判定を行う。
    if (game.status === GAME_PLAYING) {

        return canSelectSubstitutionTarget(
            game,
            first,
            second
        );
    }

    // 試合終了後などは操作不可とする。
    return false;
}

/**
 * オーダー、守備位置、ベンチ選手の
 * 選択操作を処理する。
 *
 * 最初の選択では選択情報のみ保持し、
 * 2回目の選択で配置・入れ替えを実施する。
 *
 * @param {Object} selection 選択情報
 */
async function handleOrderSelection(selection) {

    // 試合情報が存在しない場合、または保存処理中の場合は操作不可。
    if (!currentGame || isGameBusy) {
        return;
    }

    // 試合前・試合中のみ選択操作を許可する。
    if (currentGame.status !== GAME_PREPARING &&
        currentGame.status !== GAME_PLAYING) {

        return;
    }

    // ----------------------------------------
    // 最初の選択操作
    // ----------------------------------------
    if (selectedOrderTarget === null) {

        // 試合状態に応じて選択対象が有効か確認する。
        if (!canSelectGameTarget(currentGame, selection)) {
            return;
        }

        // 選択情報を保持する。
        selectedOrderTarget = selection;

        // 選択状態を画面に反映する。
        renderGameMain();

        // 選択のみのためDB保存は行わない。
        return;
    }

    // ----------------------------------------
    // 同一箇所の再選択
    // ----------------------------------------
    if (isSameSelection(selectedOrderTarget, selection)) {

        // 選択情報をクリアする。
        selectedOrderTarget = null;

        // 選択解除状態を画面に反映する。
        renderGameMain();

        // 選択解除のみのためDB保存は行わない。
        return;
    }

    // ----------------------------------------
    // 2回目の選択操作
    // ----------------------------------------

    // 選択元と選択先の組み合わせを確認する。
    if (!canSelectGameTarget(
        currentGame,
        selectedOrderTarget,
        selection
    )) {
        return;
    }

    // ----------------------------------------
    // 試合中の代打選択処理
    // ----------------------------------------
    if (currentGame.status === GAME_PLAYING) {

        // オーダーとベンチ選手の組み合わせか確認する。
        const pinchHit = getPinchHitSelection(
            selectedOrderTarget,
            selection
        );

        // 代打操作の場合
        if (pinchHit !== null) {

            // 通常の選手選択状態を解除する。
            selectedOrderTarget = null;

            // 選択解除状態を画面に反映する。
            renderGameMain();

            // 代打確認ダイアログを表示する。
            openPinchHitDialog(
                pinchHit.battingOrder,
                pinchHit.number,
                false
            );

            // 通常の守備交代処理は実行しない。
            return;
        }
    }

    // 選択元の情報を退避する。
    const firstSelection = selectedOrderTarget;

    // 選択状態を解除する。
    selectedOrderTarget = null;

    // 保存処理中の連続操作を禁止する。
    isGameBusy = true;

    let errorMessage = "";

    try {

        // ボタンを操作不可の状態にする。
        renderGameMain();

        // 変更後の試合情報を格納する変数
        let nextGame;

        // ----------------------------------------
        // 試合状態による処理の振り分け
        // ----------------------------------------

        if (currentGame.status === GAME_PREPARING) {

            // 試合開始前はオーダー設定処理を実施する。
            nextGame = applyOrderSelection(
                currentGame,
                firstSelection,
                selection
            );

        } else {

            // 試合中は選手の仮交代処理を実施する。
            nextGame = applySubstitutionSelection(
                currentGame,
                firstSelection,
                selection
            );
        }

        // 変更後の試合情報をDBに保存する。
        await saveGame(nextGame);

        // 保存成功後に現在の試合情報を更新する。
        currentGame = nextGame;

    } catch (error) {

        // 保存失敗時は現在の試合情報を維持する。
        console.error(error);

        // エラー情報を保持する。
        errorMessage =
            "オーダーの変更に失敗しました：" + error.message;

    } finally {

        // 保存処理中状態を解除する。
        isGameBusy = false;

        // 最新の試合情報を画面に反映する。
        renderGameMain();
    }

    // 画面更新後にエラーメッセージを表示する。
    if (errorMessage !== "") {

        showGameMessage(
            mainElements.message,
            errorMessage,
            "error"
        );
    }
}

/**
 * 指定された表示対象について、
 * 直前確定状態との差分が存在するか判定する。
 *
 * @param {Object} selection 選択情報
 * @returns {boolean} 差分がある場合はtrue
 */
function isGameTargetChanged(selection) {

    // 試合中以外は差分表示を行わない。
    if (!currentGame ||
        currentGame.status !== GAME_PLAYING) {

        return false;
    }

    // 交代編集中以外は差分表示を行わない。
    if (!currentGame.isEditingSubstitution) {
        return false;
    }

    const confirmed = currentGame.confirmedOrder;
    const temporary = currentGame.temporaryOrder;


    switch (selection.type) {

        // ----------------------------------------
        // オーダーの差分確認
        // ----------------------------------------
        case SELECTION_ORDER: {

            // 打順を配列インデックスに変換する。
            const index = selection.value - 1;

            // 背番号または守備位置が異なれば差分あり。
            return confirmed[index].number !==
                temporary[index].number ||

                confirmed[index].position !==
                temporary[index].position;
        }


        // ----------------------------------------
        // 守備位置の差分確認
        // ----------------------------------------
        case SELECTION_FIELD: {

            // 確定済み守備位置の選手を取得する。
            const before = confirmed.find(
                item => item.position === selection.value
            );

            // 仮交代後の守備位置の選手を取得する。
            const after = temporary.find(
                item => item.position === selection.value
            );

            // 配置されている選手が異なれば差分あり。
            return before?.number !== after?.number;
        }


        // ----------------------------------------
        // ベンチ選手の差分確認
        // ----------------------------------------
        case SELECTION_BENCH: {

            // 確定済みオーダーに存在していた選手か確認。
            const wasActive = confirmed.some(
                item => item.number === selection.value
            );

            // 現在の仮オーダーに存在するか確認。
            const isActive = temporary.some(
                item => item.number === selection.value
            );

            // 仮交代によってベンチに移動した場合は
            // 差分ありとする。
            return wasActive && !isActive;
        }

        default:
            return false;
    }
}

/**
 * オーダー設定用ボタンの状態と
 * クリックイベントを設定する。
 *
 * @param {HTMLButtonElement} button 対象ボタン
 * @param {string} type 選択対象種別
 * @param {number} value 選択対象の識別値
 */
function configureOrderSelectionButton(button, type, value) {

    // 選択情報を生成する。
    const selection = {
        type: type,
        value: value
    };

    // 現在選択中の対象か判定する。
    const isSelected = isSameSelection(
        selectedOrderTarget,
        selection
    );

    // 選択中の場合は選択表示用クラスを追加する。
    button.classList.toggle("is-selected", isSelected);

    // 直前確定状態との差分を確認する。
    const isChanged = isGameTargetChanged(selection);

    // 差分がある場合は強調表示用クラスを追加する。
    button.classList.toggle("is-changed", isChanged);

    // ----------------------------------------
    // ボタンの操作可否判定
    // ----------------------------------------

    // 保存処理中は操作不可とする。
    if (isGameBusy) {

        button.disabled = true;

    } else if (selectedOrderTarget === null) {

        // 未選択状態の場合は、
        // 最初の選択対象として有効か判定する。
        button.disabled = !canSelectGameTarget(
            currentGame,
            selection
        );

    } else {

        // 選択中の場合は、
        // 入れ替え先として有効か判定する。
        button.disabled = !canSelectGameTarget(
            currentGame,
            selectedOrderTarget,
            selection
        );
    }


    // ボタン押下イベントを登録する。
    button.addEventListener("click", () => {

        handleOrderSelection(selection);
    });
}

/* ============================================================
 * 守備位置表示処理
 * ============================================================ */

/**
 * 概要   ：グラウンド上に各守備位置の選手情報を表示する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function renderMainField() {

    // 試合中かどうかを判定する。
    const isPlaying = currentGame.status === GAME_PLAYING;

    // 試合状態に応じてメイン画面の表示形式を切り替える。
    mainElements.screen.classList.toggle(
        "is-playing",
        isPlaying
    );

    // 試合中以外はベンチの展開状態を初期化する。
    if (!isPlaying) {

        setGameBenchExpanded(false);
    }

    // 既存の守備位置表示を全て削除する。
    mainElements.fieldPositions.replaceChildren();

    // 試合前の場合はグラウンド上に状態を表示する。
    if (currentGame.status === GAME_PREPARING) {

        const preparingMessage =
            document.createElement("div");

        preparingMessage.className =
            "game-field-preparing-message";

        preparingMessage.textContent = "試合前";

        mainElements.fieldPositions.appendChild(
            preparingMessage
        );
    }

    // 現在のオーダー情報を取得する。
    const order = currentGame.temporaryOrder;

    // 全守備位置について表示要素を生成する。
    for (const position of POSITION_LIST) {

        // 対象守備位置の選手を検索する。
        const item = order.find(
            (entry) => entry.position === position
        );

        // 守備位置表示用ボタンを生成する。
        const button = document.createElement("button");

        button.type = "button";

        button.className = "game-field-player";

        // CSSで守備位置の表示座標を決定するための情報
        button.dataset.position = String(position);


        /* ----------------------------------------------------
         * 守備位置名称表示
         * ---------------------------------------------------- */

        const positionName = document.createElement("span");

        positionName.textContent = POSITION_NAMES[position];

        button.appendChild(positionName);

        // 守備位置名称と選手名の間で改行する。
        button.appendChild(document.createElement("br"));


        /* ----------------------------------------------------
         * 選手情報表示
         * ---------------------------------------------------- */

        const playerName = document.createElement("span");

        if (!item || item.number === null) {

            // 選手未配置の場合
            playerName.textContent = "未設定";

            button.classList.add("is-empty");

        } else {

            // 選手マスタから対象選手を取得する。
            const player = findPlayer(
                savedPlayers,
                item.number
            );

            // 守備位置では簡略名を表示する。
            playerName.textContent =
                `${item.number} ${getShortName(player)}`;

            // 試合中は選手キャラクターを表示する。
            if (isPlaying) {

                const playerImage = document.createElement("img");

                playerImage.className = "game-field-character";
                playerImage.src = "./player-field.png";
                playerImage.alt = "";
                playerImage.draggable = false;

                button.prepend(playerImage);
            }
        }

        button.appendChild(playerName);

        // 守備位置ボタンの選択状態と操作可否を設定する。
        configureOrderSelectionButton(
            button,
            SELECTION_FIELD,
            Number(button.dataset.position)
        );

        // 守備位置表示領域へ追加する。
        mainElements.fieldPositions.appendChild(button);
    }
}


/* ============================================================
 * ベンチ選手表示処理
 * ============================================================ */

/* ===== ベンチ展開・収納処理 ===== */
/**
 * 概要   ：試合中のベンチ表示状態を変更する。
 * 引数   ：expanded - true：展開、false：収納
 * 戻り値 ：なし
 */
function setGameBenchExpanded(expanded) {

    // メイン画面のベンチ展開状態を変更する。
    mainElements.screen.classList.toggle(
        "is-bench-open",
        expanded
    );

    // 現在の表示状態に応じて矢印を切り替える。
    mainElements.benchToggle.textContent =
        expanded ? "▶" : "◀";

    // 展開状態を設定する。
    mainElements.benchToggle.setAttribute(
        "aria-expanded",
        String(expanded)
    );

    // ボタンの操作名称を変更する。
    mainElements.benchToggle.setAttribute(
        "aria-label",
        expanded ? "ベンチを閉じる" : "ベンチを開く"
    );
}

/**
 * 概要   ：ベンチ登録選手のうち、現在オーダーに
 *          配置されていない選手を表示する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function renderMainBench() {

    // 既存のベンチ選手表示を全て削除する。
    mainElements.benchList.replaceChildren();

    /* --------------------------------------------------------
     * 現在出場中の選手一覧生成
     * -------------------------------------------------------- */

    // 現在のオーダーから出場中選手の背番号を取得する。
    const activeNumbers = new Set();

    for (const item of currentGame.temporaryOrder) {

        // 背番号0も有効なためnullで判定する。
        if (item.number !== null) {

            activeNumbers.add(item.number);
        }
    }

    /* --------------------------------------------------------
     * ベンチ選手抽出
     * -------------------------------------------------------- */

    // ベンチ登録選手から現在出場中の選手を除外する。
    const benchPlayers =
        currentGame.registeredPlayers.filter(
            (player) => !activeNumbers.has(player.number)
        );

    // 再出場可否に応じてベンチ選手を整列する。
    benchPlayers.sort((a, b) => {

        // 再出場不可の場合は出場済み選手を後方に配置する。
        if (!currentGame.allowReentry) {

            const playedDifference =
                Number(Boolean(a.hasPlayed)) -
                Number(Boolean(b.hasPlayed));

            if (playedDifference !== 0) {
                return playedDifference;
            }
        }

        // 同一グループ内は背番号の昇順とする。
        return a.number - b.number;
    });

    // ベンチ選手数を表示する。
    mainElements.benchCount.textContent = `${benchPlayers.length}人`;

    /* --------------------------------------------------------
     * ベンチ選手未登録時の表示
     * -------------------------------------------------------- */
    if (benchPlayers.length === 0) {

        if (currentGame.registeredPlayers.length === 0) {

            mainElements.benchList.textContent =
                "ベンチ未登録";

        } else {

            mainElements.benchList.textContent =
                "ベンチ選手なし";
        }

        return;
    }

    /* --------------------------------------------------------
     * ベンチ選手表示
     * -------------------------------------------------------- */
    for (const benchPlayer of benchPlayers) {

        // 選手マスタから選手情報を取得する。
        const player = findPlayer(
            savedPlayers,
            benchPlayer.number
        );

        // ベンチ選手表示用ボタンを生成する。
        const button = document.createElement("button");

        button.type = "button";

        button.className = "game-bench-item";

        button.dataset.number =
            String(benchPlayer.number);

        // 選手写真を表示する。
        const avatar = createPlayerAvatar(player);

        avatar.classList.add("game-bench-avatar");

        button.appendChild(avatar);

        // 背番号・選手氏名を表示する。
        const playerName = document.createElement("span");

        playerName.className = "game-bench-player-name";

        playerName.textContent =
            `${benchPlayer.number} ${getFullName(player)}`;

        button.appendChild(playerName);

        // ベンチ選手ボタンの選択状態と操作可否を設定する。
        configureOrderSelectionButton(
            button,
            SELECTION_BENCH,
            Number(button.dataset.number)
        );

        // 試合中または試合終了後は、
        // ベンチ選手の出場済み状態を表示する。
        if (currentGame.status !== GAME_PREPARING) {

            const registeredPlayer =
                currentGame.registeredPlayers.find(
                    item =>
                        item.number === Number(button.dataset.number)
                );

            // 一度でも出場確定している場合は
            // 出場済みと表示する。
            if (registeredPlayer?.hasPlayed) {

                playerName.append("（出場済）");
            }
            // 代打予約中のベンチ選手か確認する。
            const isReserved =
                currentGame.pinchHitReservations.some(
                    item =>
                        item.number === Number(button.dataset.number)
                );

            // 代打予約中の場合は予約状態を表示する。
            if (isReserved) {

                playerName.append("（予約中）");
            }
        }

        mainElements.benchList.appendChild(button);
    }
}

/* ========================================
   試合状態変更処理
   ======================================== */

/**
 * 試合状態変更およびオーダークリアの
 * 共通処理を実施する。
 *
 * 確認ダイアログ、保存中の操作禁止、
 * 画面更新、エラー表示を共通化する。
 *
 * @param {Function} action 実行する処理
 * @param {string} confirmMessage 確認メッセージ
 * @param {string} successMessage 正常終了メッセージ
 */
async function executeGameStateChange(
    action,
    confirmMessage,
    successMessage
) {

    // 試合情報が存在しない場合、
    // または保存処理中の場合は操作不可。
    if (!currentGame || isGameBusy) {
        return;
    }

    // 選手選択中は試合状態変更を禁止する。
    if (selectedOrderTarget !== null) {
        return;
    }

    // ユーザーに実行確認を行う。
    if (!window.confirm(confirmMessage)) {
        return;
    }

    // メニューを閉じる。
    mainElements.menu.open = false;

    // 保存処理中状態に変更する。
    isGameBusy = true;

    let errorMessage = "";

    try {

        // 保存処理中の画面状態を反映する。
        renderGameMain();

        // 指定された処理を実行する。
        // 保存成功後に現在の試合情報を更新する。
        currentGame = await action(currentGame);

        // 選択状態を初期化する。
        selectedOrderTarget = null;

    } catch (error) {

        console.error(error);

        errorMessage =
            "処理に失敗しました：" + error.message;

    } finally {

        // 画面描画前に保存処理中状態を解除する。
        isGameBusy = false;

        // 最新の試合情報で画面を更新する。
        renderGameMain();
    }

    // 処理結果を画面に表示する。
    if (errorMessage !== "") {

        showGameMessage(
            mainElements.message,
            errorMessage,
            "error"
        );

    } else {

        showGameMessage(
            mainElements.message,
            successMessage,
            "success"
        );
    }
}

/* ===== 交代確認ダイアログ処理 ===== */
/* ===== 代打ダイアログ処理 ===== */

/**
 * 代打ダイアログ内の選手情報を表示する。
 *
 * @param {HTMLElement} target 表示先
 * @param {string} label 選手情報の見出し
 * @param {number} number 背番号
 */
function renderPinchHitPlayerCard(
    target,
    label,
    number
) {

    // 選手マスタから選手情報を取得する。
    const player = findPlayer(savedPlayers, number);

    // 前回の表示内容をクリアする。
    target.replaceChildren();


    // 選手情報の見出しを生成する。
    const labelElement = document.createElement("span");

    labelElement.className = "pinch-hit-player-label";
    labelElement.textContent = label;


    // 背番号を生成する。
    const numberElement = document.createElement("span");

    numberElement.className = "pinch-hit-player-number";
    numberElement.textContent = String(number);


    // 氏名を生成する。
    const nameElement = document.createElement("span");

    nameElement.className = "pinch-hit-player-name";
    nameElement.textContent = getFullName(player);


    // 選手情報を画面に追加する。
    target.appendChild(labelElement);
    target.appendChild(numberElement);
    target.appendChild(nameElement);
}


/**
 * 代打ダイアログ内の操作ボタンを制御する。
 */
function updatePinchHitDialogControls() {

    // 代打情報が存在するか確認する。
    const hasTarget = pinchHitTarget !== null;

    // 予約済み代打か確認する。
    const isReserved =
        hasTarget && pinchHitTarget.isReserved;

    // 現在の試合状態で代打が可能か確認する。
    const canUse =
        hasTarget &&
        canUsePinchHit(
            currentGame,
            pinchHitTarget.battingOrder,
            pinchHitTarget.number
        );


    // 確定ボタンの操作可否を設定する。
    pinchHitElements.confirm.disabled =
        isGameBusy || !canUse;

    // 予約済みの場合は予約ボタンを非表示とする。
    pinchHitElements.reserve.hidden = isReserved;

    pinchHitElements.reserve.disabled =
        isGameBusy || !canUse || isReserved;

    // 保存処理中は取消・閉じる操作を禁止する。
    pinchHitElements.cancel.disabled =
        isGameBusy || !hasTarget;

    pinchHitElements.close.disabled =
        isGameBusy;
}

/**
 * 代打確認ダイアログを表示する。
 *
 * @param {number} battingOrder 交代対象打順
 * @param {number} number 代打選手の背番号
 * @param {boolean} isReserved 予約済み代打の場合true
 */
function openPinchHitDialog(
    battingOrder,
    number,
    isReserved
) {

    // 操作可能状態を確認する。
    if (!currentGame ||
        isGameBusy ||
        currentGame.status !== GAME_PLAYING ||
        currentGame.isEditingSubstitution ||
        pinchHitElements.dialog.open) {

        return;
    }

    // ----------------------------------------
    // 予約状態の確認
    // ----------------------------------------
    if (isReserved) {

        // 予約情報を取得する。
        const reservation = getPinchHitReservation(
            currentGame,
            battingOrder
        );

        // 対象の予約が存在するか確認する。
        if (!reservation ||
            reservation.number !== number) {

            return;
        }

    } else {

        // 新規代打の場合は選手使用可否を確認する。
        if (!canUsePinchHit(
            currentGame,
            battingOrder,
            number
        )) {

            return;
        }
    }

    // ----------------------------------------
    // 操作対象の代打情報を保持
    // ----------------------------------------

    pinchHitTarget = {
        battingOrder: battingOrder,
        number: number,
        isReserved: isReserved
    };

    // 現在出場中の選手情報を取得する。
    const before =
        currentGame.temporaryOrder[battingOrder - 1];

    // ----------------------------------------
    // ダイアログ表示内容の設定
    // ----------------------------------------

    // 新規代打と予約済み代打で見出しを変更する。
    pinchHitElements.title.textContent =
        isReserved ? "代打予約" : "代打";

    // 対象打順を表示する。
    pinchHitElements.battingOrder.textContent =
        `${battingOrder}番打者`;

    // 交代元選手情報を表示する。
    renderPinchHitPlayerCard(
        pinchHitElements.before,
        "現在の選手",
        before.number
    );

    // 代打選手情報を表示する。
    renderPinchHitPlayerCard(
        pinchHitElements.after,
        isReserved ? "予約中の選手" : "代打選手",
        number
    );

    // キャンセルボタンの表示名を変更する。
    pinchHitElements.cancel.textContent =
        isReserved ? "予約取消" : "キャンセル";

    // 前回のメッセージをクリアする。
    showGameMessage(
        pinchHitElements.status,
        ""
    );

    // ボタンの操作可否を設定する。
    updatePinchHitDialogControls();

    // ダイアログを表示する。
    pinchHitElements.dialog.showModal();


    // 予約後に再出場可否などの設定が変更され、
    // 代打として使用できなくなった場合の表示。
    if (isReserved &&
        !canUsePinchHit(
            currentGame,
            battingOrder,
            number
        )) {

        showGameMessage(
            pinchHitElements.status,
            "現在の設定では代打を確定できません。",
            "error"
        );
    }
}

/**
 * 代打ダイアログを閉じる。
 *
 * 実際のオーダー・代打予約は変更しない。
 */
function closePinchHitDialog() {

    // 保存処理中は閉じる操作を禁止する。
    if (isGameBusy) {
        return;
    }

    // 操作中の代打情報を初期化する。
    pinchHitTarget = null;

    // ダイアログを閉じる。
    pinchHitElements.dialog.close();
}

/**
 * 代打の確定・予約・予約取消を実施する。
 *
 * @param {string} action 操作種別
 *     "confirm" : 代打確定
 *     "reserve" : 代打予約
 *     "cancel"  : キャンセル・予約取消
 */
async function executePinchHitAction(action) {

    // 操作可能状態を確認する。
    if (!currentGame ||
        isGameBusy ||
        !pinchHitTarget ||
        !pinchHitElements.dialog.open ||
        currentGame.status !== GAME_PLAYING ||
        currentGame.isEditingSubstitution) {

        return;
    }

    // 現在の操作対象情報を取得する。
    const target = pinchHitTarget;

    // ----------------------------------------
    // 新規代打のキャンセル
    // ----------------------------------------

    // 新規代打の場合はまだDBを変更していないため、
    // ダイアログを閉じるだけで終了する。
    if (action === "cancel" && !target.isReserved) {

        closePinchHitDialog();

        return;
    }

    // ----------------------------------------
    // データ変更処理
    // ----------------------------------------

    // 保存処理中状態に移行する。
    isGameBusy = true;

    let success = false;
    let successMessage = "";

    // 操作ボタンを無効化する。
    updatePinchHitDialogControls();

    // 前回のメッセージをクリアする。
    showGameMessage(
        pinchHitElements.status,
        ""
    );

    try {

        let nextGame;

        switch (action) {

            // ----------------------------------------
            // 代打確定
            // ----------------------------------------
            case "confirm":

                nextGame = confirmPinchHit(
                    currentGame,
                    target.battingOrder,
                    target.number
                );

                successMessage =
                    "代打を確定しました。";

                break;

            // ----------------------------------------
            // 代打予約
            // ----------------------------------------
            case "reserve":

                nextGame = reservePinchHit(
                    currentGame,
                    target.battingOrder,
                    target.number
                );

                successMessage =
                    `${target.battingOrder}番の代打を予約しました。`;

                break;

            // ----------------------------------------
            // 代打予約取消
            // ----------------------------------------
            case "cancel":

                nextGame = cancelPinchHitReservation(
                    currentGame,
                    target.battingOrder
                );

                successMessage =
                    "代打予約を取り消しました。";

                break;


            default:

                throw new Error("未対応の代打操作です。");
        }

        // 変更後の試合情報をDBに保存する。
        await saveGame(nextGame);

        // 保存成功後に現在の試合情報を更新する。
        currentGame = nextGame;

        // 各選択情報を初期化する。
        selectedOrderTarget = null;
        pinchHitTarget = null;

        // ダイアログを閉じる。
        pinchHitElements.dialog.close();

        success = true;

    } catch (error) {

        console.error(error);

        // 保存失敗時は現在の試合情報を維持する。
        showGameMessage(
            pinchHitElements.status,
            `処理に失敗しました：${error.message}`,
            "error"
        );

    } finally {

        // 保存処理中状態を解除する。
        isGameBusy = false;

        // ダイアログ内のボタン制御を更新する。
        updatePinchHitDialogControls();

        // 最新の試合情報でメイン画面を更新する。
        renderGameMain();
    }

    // 正常終了メッセージを表示する。
    if (success) {

        showGameMessage(
            mainElements.message,
            successMessage,
            "success"
        );
    }
}

/**
 * 交代確認ダイアログの操作ボタンを制御する。
 */
function updateSubstitutionDialogControls() {

    // DB保存処理中は全操作を禁止する。
    substitutionElements.confirm.disabled = isGameBusy;
    substitutionElements.cancel.disabled = isGameBusy;
    substitutionElements.close.disabled = isGameBusy;
}

// ===== 交代内容表示共通処理 =====

/**
 * 概要   ：交代内容文字列から画面表示用要素を生成する。
 *
 * 引数   ：change - 交代内容文字列
 * 戻り値 ：DocumentFragment
 *
 * 備考   ：保存済み交代履歴の内容は変更しない。
 */
function createSubstitutionChangeContent(change) {

    const fragment = document.createDocumentFragment();

    // 矢印を区切りとして交代内容を分割する。
    const tokens = change.split(
        /\s*(⇔|⇒|⇐|↔|→|←)\s*/
    );

    // 矢印種別定義
    const arrowDirections = {
        "⇒": "right",
        "→": "right",
        "⇐": "left",
        "←": "left",
        "⇔": "both",
        "↔": "both"
    };

    for (const token of tokens) {

        if (token.trim() === "") {
            continue;
        }


        // ===== 矢印表示 =====

        const direction = arrowDirections[token];

        if (direction) {

            const arrow = document.createElement("span");

            arrow.className =
                `substitution-arrow substitution-arrow-${direction}`;

            arrow.setAttribute("role", "img");
            arrow.setAttribute("aria-label", token);

            // 矢印の軸部分を生成する。
            const line = document.createElement("span");

            line.className = "substitution-arrow-line";

            arrow.appendChild(line);

            fragment.appendChild(arrow);

            continue;
        }


        // ===== 補足情報の分離 =====

        const noteMatch = token.trim().match(/（[^）]*）$/);

        const note = noteMatch ? noteMatch[0] : "";

        const label = noteMatch
            ? token.trim().slice(0, -note.length)
            : token.trim();


        // ===== 交代情報表示 =====

        const item = document.createElement("span");

        // 守備位置名称に対応する守備番号を取得する。
        const position = Object.keys(POSITION_NAMES).find(
            key => POSITION_NAMES[key] === label
        );

        if (position !== undefined) {

            // 守備位置は簡略名称で表示する。
            item.className =
                "substitution-position-badge";

            item.textContent =
                POSITION_SHORT_NAMES[position];

            item.title = label;

        } else if (/^背番号\d+$/.test(label)) {

            // 背番号は選手交代用の表示形式とする。
            item.className =
                "substitution-number-badge";

            item.textContent = label;

        } else if (/^\d+番$/.test(label)) {

            // 代打などの打順表示
            item.className =
                "substitution-batting-badge";

            item.textContent = label;

        } else {

            // その他の文字列はそのまま表示する。
            item.textContent = label;
        }

        fragment.appendChild(item);


        // ===== 補足情報表示 =====

        if (note !== "") {

            const noteElement =
                document.createElement("span");

            noteElement.className =
                "substitution-change-note";

            noteElement.textContent = note;

            fragment.appendChild(noteElement);
        }
    }

    return fragment;
}

/**
 * 現在の仮交代内容を表示する。
 */
function openSubstitutionDialog() {

    // 試合中かつ交代編集中のみ表示可能とする。
    if (!currentGame ||
        isGameBusy ||
        currentGame.status !== GAME_PLAYING ||
        !currentGame.isEditingSubstitution ||
        substitutionElements.dialog.open) {

        return;
    }

    // 直前確定状態との差分を取得する。
    const changes = getSubstitutionChanges(currentGame);

    // 前回の表示内容をクリアする。
    substitutionElements.list.replaceChildren();

    // 前回のメッセージをクリアする。
    showGameMessage(
        substitutionElements.status,
        ""
    );


    // ----------------------------------------
    // 交代内容表示
    // ----------------------------------------
    if (changes.length === 0) {

        // 差分が存在しない場合
        const item = document.createElement("div");

        item.className = "substitution-empty";
        item.textContent = "変更内容はありません。";

        substitutionElements.list.appendChild(item);

    } else {

        // 審判申告用の交代内容を1件ずつ表示する。
        changes.forEach(change => {

            const item = document.createElement("div");

            item.className = "substitution-change-item";

            item.appendChild(
                createSubstitutionChangeContent(change)
            );

            substitutionElements.list.appendChild(item);
        });
    }

    // ダイアログのボタン状態を更新する。
    updateSubstitutionDialogControls();

    // ダイアログを表示する。
    substitutionElements.dialog.showModal();
}


/**
 * 交代確認ダイアログを閉じる。
 *
 * 仮交代内容は変更せず、そのまま維持する。
 */
function closeSubstitutionDialog() {

    // 保存処理中は閉じる操作を禁止する。
    if (isGameBusy) {
        return;
    }

    substitutionElements.dialog.close();
}


/**
 * 仮交代内容の確定またはキャンセルを行う。
 *
 * @param {boolean} shouldConfirm
 *     true  : 交代確定
 *     false : 交代キャンセル
 */
async function finishSubstitutionEditing(shouldConfirm) {

    // 操作可能状態を確認する。
    if (!currentGame ||
        isGameBusy ||
        currentGame.status !== GAME_PLAYING ||
        !currentGame.isEditingSubstitution ||
        !substitutionElements.dialog.open) {

        return;
    }

    // 交代確定前の差分有無を取得する。
    const hasDifference =
        hasSubstitutionDifference(currentGame);

    // 保存処理中状態に移行する。
    isGameBusy = true;

    let success = false;

    // ダイアログ内の操作ボタンを無効化する。
    updateSubstitutionDialogControls();

    // メッセージをクリアする。
    showGameMessage(
        substitutionElements.status,
        ""
    );

    try {

        let nextGame;

        if (shouldConfirm) {

            // 仮交代内容を正式に確定する。
            nextGame = confirmSubstitution(currentGame);

        } else {

            // 直前の確定済みオーダーへ戻す。
            nextGame = cancelSubstitution(currentGame);
        }

        // 変更後の試合情報をDBに保存する。
        await saveGame(nextGame);

        // 保存成功後に現在の試合情報を更新する。
        currentGame = nextGame;

        // 選択中の選手情報を初期化する。
        selectedOrderTarget = null;

        // ダイアログを閉じる。
        substitutionElements.dialog.close();

        success = true;

    } catch (error) {

        console.error(error);

        // 保存失敗時は仮交代内容を維持し、
        // ダイアログ内にエラーを表示する。
        showGameMessage(
            substitutionElements.status,
            `処理に失敗しました：${error.message}`,
            "error"
        );

    } finally {

        // 保存処理中状態を解除する。
        isGameBusy = false;

        // ダイアログの操作ボタンを更新する。
        updateSubstitutionDialogControls();

        // メイン画面を更新する。
        renderGameMain();
    }


    // ----------------------------------------
    // 正常終了メッセージ
    // ----------------------------------------
    if (success) {

        let message;

        if (shouldConfirm) {

            // 差分がない場合は履歴を追加していないことを表示。
            message = hasDifference
                ? "選手交代を確定しました。"
                : "変更内容はありませんでした。";

        } else {

            message = "選手交代を取り消しました。";
        }

        showGameMessage(
            mainElements.message,
            message,
            "success"
        );
    }
}

/* ===== 交代履歴表示処理 ===== */

/**
 * 確定済みの交代履歴を表示する。
 *
 * 最新の交代履歴から順番に表示する。
 */
function openSubstitutionHistory() {

    // 操作可能状態を確認する。
    if (!currentGame ||
        isGameBusy ||
        currentGame.status === GAME_PREPARING ||
        currentGame.isEditingSubstitution ||
        selectedOrderTarget !== null ||
        substitutionElements.historyDialog.open) {

        return;
    }

    // 前回の表示内容をクリアする。
    substitutionElements.historyList.replaceChildren();

    // 元の履歴配列を変更しないようにコピーし、
    // 最新の交代履歴から順番に取得する。
    const history = [
        ...currentGame.substitutionHistory
    ].reverse();


    // ----------------------------------------
    // 履歴未登録時の表示
    // ----------------------------------------
    if (history.length === 0) {

        const item = document.createElement("div");

        item.className = "substitution-empty";
        item.textContent = "交代履歴はありません。";

        substitutionElements.historyList.appendChild(item);
    }


    // ----------------------------------------
    // 交代履歴の表示
    // ----------------------------------------
    history.forEach(record => {

        // 1回分の交代履歴表示領域
        const container = document.createElement("div");

        container.className = "substitution-history-item";


        // 交代回数・確定時刻表示領域
        const heading = document.createElement("div");

        heading.className = "substitution-history-heading";


        // 交代回数を表示する。
        const title = document.createElement("span");

        title.textContent =
            `第${record.sequence}回交代`;


        // 交代確定時刻を表示する。
        const time = document.createElement("span");

        time.className = "substitution-history-time";

        // 保存された日時を端末の現地時刻に変換する。
        time.textContent =
            new Date(record.confirmedAt).toLocaleTimeString(
                "ja-JP",
                {
                    hour: "2-digit",
                    minute: "2-digit"
                }
            );

        heading.appendChild(title);
        heading.appendChild(time);

        container.appendChild(heading);


        // その回の交代内容を1件ずつ表示する。
        record.changes.forEach(change => {

            const item = document.createElement("div");

            item.className = "substitution-history-change";

            item.appendChild(
                createSubstitutionChangeContent(change)
            );

            container.appendChild(item);
        });

        // 履歴一覧に追加する。
        substitutionElements.historyList.appendChild(
            container
        );
    });

    // 交代履歴ダイアログを表示する。
    substitutionElements.historyDialog.showModal();
}

/**
 * 試合状態に応じてメイン画面の
 * 各操作ボタンの有効・無効を設定する。
 */
function updateGameMainControls() {

    // 試合前・試合中の状態を取得する。
    const isPreparing =
        currentGame.status === GAME_PREPARING;

    const isPlaying =
        currentGame.status === GAME_PLAYING;

    // オーダー設定時の選択状態を取得する。
    const hasSelection =
        selectedOrderTarget !== null;

    // 交代編集中状態を取得する。
    const isEditing =
        currentGame.isEditingSubstitution;

    // オーダーに選手が配置されているか確認する。
    const hasOrder =
        currentGame.temporaryOrder.some(
            item => item.number !== null
        );

    // 試合状態を変更できない条件をまとめる。
    const isLocked =
        isGameBusy || hasSelection || isEditing;


    // ----------------------------------------
    // 試合開始ボタン
    // ----------------------------------------
    mainElements.start.disabled =
        isLocked || !canStartGame(currentGame);


    // ----------------------------------------
    // オーダー編集ボタン
    // ----------------------------------------
    mainElements.orderEdit.disabled =
        isLocked || !isPlaying;


    // ----------------------------------------
    // オーダークリアボタン
    // ----------------------------------------
    mainElements.orderClear.disabled =
        isLocked || !isPreparing || !hasOrder;


    // ----------------------------------------
    // ベンチ登録ボタン
    // ----------------------------------------
    mainElements.benchRegister.disabled =
        isGameBusy || !isPreparing;


    // ----------------------------------------
    // 試合終了ボタン
    // ----------------------------------------
    mainElements.finish.disabled =
        isLocked || !isPlaying;


    // ----------------------------------------
    // 試合一覧へ戻るボタン
    // ----------------------------------------
    mainElements.back.disabled =
        isGameBusy;

    // 試合前および試合中のみ設定変更を許可する。
    mainElements.settings.disabled =
        isGameBusy || (!isPreparing && !isPlaying);

    // ----------------------------------------
    // 交代ボタン
    // ----------------------------------------

    // 仮交代が発生している場合のみ操作可能。
    mainElements.substitution.disabled =
        isGameBusy || !isPlaying || !isEditing;

    // 交代編集中マークの表示を制御する。
    mainElements.substitutionMark.hidden =
        !isPlaying || !isEditing;

    // ----------------------------------------
    // 交代履歴ボタン
    // ----------------------------------------

    // 試合前、交代編集中、選択中、
    // または履歴未登録の場合は操作不可。
    mainElements.history.disabled =
        isGameBusy ||
        isPreparing ||
        hasSelection ||
        isEditing ||
        currentGame.substitutionHistory.length === 0;
}

/* ============================================================
 * 試合メイン画面全体表示処理
 * ============================================================ */

/**
 * 概要   ：試合メイン画面の全表示領域を更新する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function renderGameMain() {

    // 操作対象試合が存在しない場合は処理しない。
    if (currentGame === null) {

        return;
    }

    // 試合基本情報を表示する。
    renderGameMainInfo();

    // オーダーを表示する。
    renderMainOrder();

    // 守備位置を表示する。
    renderMainField();

    // ベンチ選手を表示する。
    renderMainBench();

    // 試合状態に応じた操作ボタンの状態を設定する。
    updateGameMainControls();

    // メッセージ表示を初期化する。
    showGameMessage(
        mainElements.message,
        ""
    );
}


/* ============================================================
 * 試合メイン画面終了処理
 * ============================================================ */

/**
 * 概要   ：試合メイン画面を終了し、
 *          試合一覧画面へ戻る。
 *
 * 引数   ：なし
 * 戻り値 ：Promise<void>
 */
async function closeGameMain() {

    // DB操作中は画面遷移を禁止する。
    if (isGameBusy) {

        return;
    }

    // 操作対象試合を解除する。
    currentGame = null;

    // メニューを閉じる。
    mainElements.menu.open = false;

    // 試合一覧画面へ戻る。
    await showGameList();
}

/* ============================================================
 * ベンチ登録画面表示処理
 * ============================================================ */

/**
 * 概要   ：ベンチ登録・編集ダイアログを表示する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function openBenchRegister() {

    // 操作可能状態を確認する。
    if (isGameBusy ||
        currentGame === null ||
        currentGame.status !== GAME_PREPARING ||
        benchElements.dialog.open) {

        return;
    }

    // 試合メイン画面のメニューを閉じる。
    mainElements.menu.open = false;


    /* --------------------------------------------------------
     * 選手選択状態初期化
     * -------------------------------------------------------- */

    // 現在登録されている参加選手を取得する。
    const registeredNumbers = new Set(
        currentGame.registeredPlayers.map(
            (player) => player.number
        )
    );

    // 選手マスタに存在する登録済み選手を
    // 選択済み状態として初期化する。
    benchSelectedNumbers = new Set(
        savedPlayers.filter(
            (player) => registeredNumbers.has(player.number)
        ).map(
            (player) => player.number
        )
    );


    /* --------------------------------------------------------
     * ダイアログ表示
     * -------------------------------------------------------- */

    // 学年絞り込み項目を生成する。
    createBenchGradeFilters();

    // ベンチ登録選手一覧を表示する。
    renderBenchRegisterList();

    // メッセージを初期化する。
    showGameMessage(
        benchElements.status,
        ""
    );

    // 操作可能状態を更新する。
    updateBenchRegisterControls();

    // ベンチ登録ダイアログを表示する。
    benchElements.dialog.showModal();
}


/* ============================================================
 * 学年絞り込み項目生成処理
 * ============================================================ */

/**
 * 対象学年のチェック状態を一括変更する。
 *
 * 全解除時は、選択済み選手が所属する学年を
 * 解除対象から除外する。
 *
 * @param {boolean} checked
 *     true  : 全学年をチェックする
 *     false : 選択済み選手の所属学年以外を解除する
 */
function setAllBenchGradeFilters(checked) {

    // 保存処理中、または登録画面が閉じている場合は処理しない。
    if (isGameBusy || !benchElements.dialog.open) {
        return;
    }

    // 対象学年のチェックボックスを全て取得する。
    const checkboxes =
        benchElements.gradeFilter.querySelectorAll(
            'input[type="checkbox"]'
        );

    // 選択済み選手が所属する学年を格納する。
    const selectedGrades = new Set();

    // 全解除の場合のみ、解除対象外となる学年を取得する。
    if (!checked) {

        savedPlayers.forEach(player => {

            // 選択済みの選手か確認する。
            if (benchSelectedNumbers.has(player.number)) {

                // 選手の現在の学年を解除対象外として登録する。
                selectedGrades.add(getGradeName(player));
            }
        });
    }

    // 全チェックボックスの状態を変更する。
    checkboxes.forEach(checkbox => {

        // 全解除時、選択済み選手が所属する学年は変更しない。
        if (!checked && selectedGrades.has(checkbox.value)) {
            return;
        }

        // チェック状態を変更する。
        checkbox.checked = checked;
    });

    // 変更後の対象学年に従って選手一覧を再表示する。
    renderBenchRegisterList();
}

/**
 * 概要   ：表示対象選手の選択状態を一括変更する。
 *
 * 引数   ：checked - true：全選択、false：全解除
 * 戻り値 ：なし
 *
 * 備考   ：非表示の選手の選択状態は変更しない。
 */
function setAllBenchPlayers(checked) {

    // 操作可能状態を確認する。
    if (isGameBusy || !benchElements.dialog.open) {
        return;
    }

    // 表示対象学年を取得する。
    const checkedGrades =
        benchElements.gradeFilter.querySelectorAll(
            "input:checked"
        );

    const visibleGrades = new Set(
        Array.from(
            checkedGrades,
            (checkbox) => checkbox.value
        )
    );

    // 表示対象選手のみ選択状態を変更する。
    for (const player of savedPlayers) {

        if (!visibleGrades.has(getGradeName(player))) {
            continue;
        }

        if (checked) {

            benchSelectedNumbers.add(player.number);

        } else {

            benchSelectedNumbers.delete(player.number);
        }
    }

    // 選手一覧及び選択人数を更新する。
    renderBenchRegisterList();
}

/**
 * 概要   ：ベンチ登録画面の学年別チェックボックスを
 *          生成する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 *
 * 備考   ：初期状態では全学年を表示対象とする。
 *          年少・年中・年長は幼児にまとめる。
 */
function createBenchGradeFilters() {

    // 既存の絞り込み項目を削除する。
    benchElements.gradeFilter.replaceChildren();

    // 絞り込み対象学年一覧を生成する。
    // 小学生の学年名称は共通定義から取得する。
    const gradeNames = [
        "幼児",
        ...GRADE_LIST.filter(
            (grade) => grade >= 1
        ).map(
            (grade) => GRADE_NAMES[grade]
        ),
        "卒業"
    ];


    /* --------------------------------------------------------
     * 学年別チェックボックス生成
     * -------------------------------------------------------- */

    for (const gradeName of gradeNames) {

        // 選択項目を生成する。
        const label = document.createElement("label");

        // チェックボックスを生成する。
        const checkbox = document.createElement("input");

        checkbox.type = "checkbox";

        checkbox.value = gradeName;

        // 初期状態では全学年を表示する。
        checkbox.checked = true;

        // 表示対象学年が変更された場合は一覧を更新する。
        checkbox.addEventListener("change", () => {

            renderBenchRegisterList();
        });

        // チェックボックスを選択項目へ追加する。
        label.appendChild(checkbox);

        // 学年名称を表示する。
        const name = document.createElement("span");

        name.textContent = gradeName;

        label.appendChild(name);

        // 学年絞り込み領域へ追加する。
        benchElements.gradeFilter.appendChild(label);
    }
}


/* ============================================================
 * 選択人数表示更新処理
 * ============================================================ */

/**
 * 概要   ：ベンチ登録画面の選択済み選手数を表示する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 *
 * 備考   ：学年絞り込みで非表示となっている選手も
 *          選択人数に含める。
 */
function updateBenchSelectedCount() {

    benchElements.selectedCount.textContent =
        `選択中：${benchSelectedNumbers.size}人`;
}


/* ============================================================
 * ベンチ登録選手一覧表示処理
 * ============================================================ */

/**
 * 概要   ：選手マスタから絞り込み条件に一致する選手を
 *          抽出し、参加選手選択領域に表示する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function renderBenchRegisterList() {

    // 既存の選手一覧表示を削除する。
    benchElements.list.replaceChildren();


    /* --------------------------------------------------------
     * 表示対象学年取得
     * -------------------------------------------------------- */

    // チェック済みの学年を取得する。
    const checkedGrades =
        benchElements.gradeFilter.querySelectorAll(
            "input:checked"
        );

    const visibleGrades = new Set();

    for (const checkbox of checkedGrades) {

        visibleGrades.add(checkbox.value);
    }


    /* --------------------------------------------------------
     * 表示対象選手抽出
     * -------------------------------------------------------- */

    const visiblePlayers = savedPlayers.filter(
        (player) => visibleGrades.has(getGradeName(player))
    );

    // 背番号の昇順に整列する。
    visiblePlayers.sort((a, b) => a.number - b.number);


    /* --------------------------------------------------------
     * 表示対象選手なしの場合
     * -------------------------------------------------------- */

    if (visiblePlayers.length === 0) {

        benchElements.list.textContent =
            "表示対象の選手がいません。";

        updateBenchSelectedCount();

        return;
    }


    /* --------------------------------------------------------
     * 選手選択項目生成
     * -------------------------------------------------------- */

    for (const player of visiblePlayers) {

        // 選手選択項目を生成する。
        const label = document.createElement("label");

        label.className = "bench-register-item";


        /* ----------------------------------------------------
         * 選手選択チェックボックス
         * ---------------------------------------------------- */

        const checkbox = document.createElement("input");

        checkbox.type = "checkbox";

        // 現在の選択状態を反映する。
        checkbox.checked =
            benchSelectedNumbers.has(player.number);

        // DB処理中は操作不可とする。
        checkbox.disabled = isGameBusy;


        /* ----------------------------------------------------
         * 選手選択状態変更イベント
         * ---------------------------------------------------- */

        checkbox.addEventListener("change", () => {

            if (checkbox.checked) {

                // 選択された選手を追加する。
                benchSelectedNumbers.add(player.number);

            } else {

                // 選択解除された選手を削除する。
                benchSelectedNumbers.delete(player.number);
            }

            // 選択人数を更新する。
            updateBenchSelectedCount();
        });

        label.appendChild(checkbox);


        /* ----------------------------------------------------
         * 背番号表示
         * ---------------------------------------------------- */

        const number = document.createElement("span");

        number.className = "bench-register-number";

        number.textContent = String(player.number);

        label.appendChild(number);


        /* ----------------------------------------------------
         * 選手氏名・学年表示
         * ---------------------------------------------------- */

        const playerInfo = document.createElement("span");

        playerInfo.className =
            "bench-register-player-info";


        // 選手氏名を生成する。
        const playerName = document.createElement("span");

        playerName.className =
            "bench-register-player-name";

        playerName.textContent = getFullName(player);

        playerInfo.appendChild(playerName);


        // 選手学年を生成する。
        const playerGrade = document.createElement("span");

        playerGrade.className =
            "bench-register-player-grade";

        playerGrade.textContent = getGradeName(player);

        playerInfo.appendChild(playerGrade);


        // 氏名・学年表示領域を追加する。
        label.appendChild(playerInfo);

        // 選手写真を追加する。
        const avatar = createPlayerAvatar(player);

        avatar.classList.add("bench-register-avatar");

        label.appendChild(avatar);

        // 選手一覧へ追加する。
        benchElements.list.appendChild(label);
    }

    // 現在の選択人数を表示する。
    updateBenchSelectedCount();
}


/* ============================================================
 * ベンチ登録画面操作可否制御処理
 * ============================================================ */

/**
 * 概要   ：DB保存処理中のダイアログ操作を制御する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function updateBenchRegisterControls() {

    // 保存処理中は学年の一括操作を禁止する。
    benchElements.gradeSelectAll.disabled = isGameBusy;
    benchElements.gradeClearAll.disabled = isGameBusy;

    // 保存処理中は参加選手の一括操作を禁止する。
    benchElements.playerSelectAll.disabled = isGameBusy;
    benchElements.playerClearAll.disabled = isGameBusy;

    // 登録確定およびキャンセルボタン制御
    benchElements.submit.disabled = isGameBusy;

    benchElements.cancel.disabled = isGameBusy;

    // ダイアログ内の全チェックボックスを取得する。
    const checkboxes =
        benchElements.dialog.querySelectorAll(
            'input[type="checkbox"]'
        );

    // DB処理中は全チェックボックスを操作不可とする。
    for (const checkbox of checkboxes) {

        checkbox.disabled = isGameBusy;
    }
}


/* ============================================================
 * ベンチ登録確定処理
 * ============================================================ */

/**
 * 概要   ：編集中の参加選手情報を試合情報へ反映し、
 *          DBへ保存する。
 *
 * 引数   ：なし
 * 戻り値 ：Promise<void>
 */
async function submitBenchRegister() {

    // 操作可能状態を確認する。
    if (isGameBusy ||
        currentGame === null ||
        currentGame.status !== GAME_PREPARING ||
        !benchElements.dialog.open) {

        return;
    }

    // DB処理中状態へ移行する。
    isGameBusy = true;

    updateBenchRegisterControls();

    showGameMessage(
        benchElements.status,
        "保存中です。"
    );

    try {

        // 選択済み背番号を配列へ変換する。
        const selectedNumbers = [...benchSelectedNumbers];

        // ベンチ登録選手情報を更新し、DBへ保存する。
        // 保存成功時のみ操作対象試合情報を更新する。
        currentGame = await updateRegisteredPlayers(
            currentGame,
            selectedNumbers
        );

    } catch (error) {

        // 保存失敗時はダイアログおよび選択内容を維持する。
        showGameMessage(
            benchElements.status,
            `保存に失敗しました：${error.message}`,
            "error"
        );

        return;

    } finally {

        // DB処理中状態を解除する。
        isGameBusy = false;

        updateBenchRegisterControls();
    }

    // 保存成功時はダイアログを閉じる。
    benchElements.dialog.close();

    // ベンチ登録内容が変更されたため、
    // オーダー設定時の選択情報を初期化する。
    selectedOrderTarget = null;

    // 試合メイン画面を最新情報で再表示する。
    renderGameMain();

    // 保存完了メッセージを表示する。
    showGameMessage(
        mainElements.message,
        "ベンチ登録を保存しました。",
        "success"
    );
}


/* ============================================================
 * ベンチ登録取消処理
 * ============================================================ */

/**
 * 概要   ：編集中のベンチ登録情報を破棄し、
 *          ダイアログを閉じる。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 *
 * 備考   ：試合情報およびDBには変更を行わない。
 */
function cancelBenchRegister() {

    // DB処理中は取消不可とする。
    if (isGameBusy) {

        return;
    }

    // 選択情報を初期化する。
    benchSelectedNumbers.clear();

    // ダイアログを閉じる。
    benchElements.dialog.close();
}

/* ============================================================
 * アプリケーション初期化処理
 * ============================================================ */

/**
 * 概要   ：画面イベントの登録および選手情報の読み込みを行う。
 *
 * 引数   ：なし
 * 戻り値 ：Promise<void>
 */
async function initialize() {

    // 試合管理画面のイベントを登録する。
    registerGameEvents();

    // 初期化完了までは試合一覧の操作を禁止する。
    isGameBusy = true;

    updateGameListControls();

    /* --------------------------------------------------------
     * 画面イベント登録
     * -------------------------------------------------------- */
    elements.form.addEventListener(
        "submit",
        applyPlayer
    );

    elements.editCancel.addEventListener(
        "click",
        cancelPlayerEdit
    );

    // ===== 個人写真操作イベント登録 =====

    // 写真選択ボタン押下イベント
    photoElements.select.addEventListener(
        "click",
        () => {

            photoElements.file.click();
        }
    );

    // 写真ファイル選択イベント
    photoElements.file.addEventListener(
        "change",
        () => {

            // 選択された写真ファイルを取得する。
            const file = photoElements.file.files[0];

            // 同じ写真を再度選択できるように初期化する。
            photoElements.file.value = "";

            // 写真が選択された場合のみ読み込む。
            if (file) {

                selectPlayerPhoto(file);
            }
        }
    );

    // 写真削除ボタン押下イベント
    photoElements.remove.addEventListener(
        "click",
        removePlayerPhoto
    );

    /* ========================================
       選手マスタ共有機能のイベント登録
       ======================================== */

    // エクスポートボタン押下イベント
    playerTransferElements.exportButton.addEventListener(
        "click",
        () => {
            exportPlayerMaster();
        }
    );


    // インポートボタン押下イベント
    playerTransferElements.importButton.addEventListener(
        "click",
        () => {

            // ファイル選択ダイアログを表示する。
            playerTransferElements.importFile.click();
        }
    );


    // インポートファイル選択イベント
    playerTransferElements.importFile.addEventListener(
        "change",
        () => {

            // 選択されたファイルを取得する。
            const file =
                playerTransferElements.importFile.files[0];

            // 同じファイルを再度選択した場合も
            // changeイベントが発生するように初期化する。
            playerTransferElements.importFile.value = "";

            // ファイルが選択された場合のみ処理する。
            if (file) {

                importPlayerMaster(file);
            }
        }
    );

    elements.save.addEventListener(
        "click",
        savePlayerMaster
    );

    elements.discard.addEventListener(
        "click",
        discardPlayerChanges
    );


    /* --------------------------------------------------------
     * 画面初期化
     * -------------------------------------------------------- */

    resetPlayerForm();

    // DB処理完了まで操作不可とする。
    isBusy = true;

    updateControls();

    showMessage("選手情報を読み込み中です。");


    /* --------------------------------------------------------
     * 選手マスタ読み込み
     * -------------------------------------------------------- */

    try {

        // DBから選手情報を取得する。
        savedPlayers = await loadPlayers();

        // 編集用の選手一覧を生成する。
        workingPlayers = structuredClone(savedPlayers);

        // 初期化完了状態に移行する。
        isReady = true;

        showMessage("");

    } catch (error) {

        // 読み込み失敗時は操作不可のままとする。
        // 正常にESデータを取得できない状態で保存することを
        // 防止するため、初期化完了フラグは立てない。
        showMessage(
            `読み込みに失敗しました：${error.message}`,
            "error"
        );

    } finally {

        // DB処理中状態を解除する。
        isBusy = false;

        // 選手一覧を表示する。
        renderPlayers();
    }

    // アプリケーションの初期画面として、
    // 試合一覧画面を表示する。
    await showGameList();

    // オフライン動作用サービスワーカーを登録する。
    await registerServiceWorker();
}


/* ============================================================
 * アプリケーション起動
 * ============================================================ */

initialize();

/* ==================================================
* 試合設定画面関連処理
* ================================================== */

/**
 * 概要   ：試合設定画面を表示する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function openGameSettings() {

    // 試合情報および操作可能状態を確認する。
    if (!currentGame ||
        isGameBusy ||
        settingsElements.dialog.open) {

        return;
    }

    // 試合前または試合中のみ設定変更を許可する。
    if (currentGame.status !== GAME_PREPARING &&
        currentGame.status !== GAME_PLAYING) {

        return;
    }

    // メニューを閉じる。
    mainElements.menu.open = false;

    // 現在保存されている設定値を画面に反映する。
    settingsElements.allowReentry.checked =
        currentGame.allowReentry === true;

    // 前回のメッセージをクリアする。
    showGameMessage(settingsElements.status, "");

    // 画面の操作可否を更新する。
    updateGameSettingsControls();

    // 設定画面を表示する。
    settingsElements.dialog.showModal();
}

/**
 * 概要   ：試合設定画面の操作可否を更新する。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function updateGameSettingsControls() {

    // DB処理中は画面操作を禁止する。
    settingsElements.allowReentry.disabled = isGameBusy;
    settingsElements.cancel.disabled = isGameBusy;
    settingsElements.save.disabled = isGameBusy;
}

/**
 * 概要   ：試合設定情報を保存する。
 *
 * 引数   ：なし
 * 戻り値 ：Promise<void>
 */
async function saveGameSettings() {

    // 操作可能状態を確認する。
    if (!currentGame ||
        isGameBusy ||
        !settingsElements.dialog.open) {

        return;
    }

    // 画面から再出場可否設定を取得する。
    const allowReentry =
        settingsElements.allowReentry.checked;

    // 設定変更がない場合はDB保存を行わず画面を閉じる。
    if (currentGame.allowReentry === allowReentry) {

        settingsElements.dialog.close();

        return;
    }

    // DB処理中状態に移行する。
    isGameBusy = true;

    updateGameSettingsControls();

    showGameMessage(
        settingsElements.status,
        "保存中です。"
    );

    // 保存結果を保持する。
    let isSaved = false;

    try {

        // 試合設定情報を更新し、DBへ保存する。
        currentGame = await updateGameReentry(
            currentGame,
            allowReentry
        );

        // 設定変更により選択可能な選手が変わるため、
        // 現在の選手選択状態を解除する。
        selectedOrderTarget = null;

        // 設定画面を閉じる。
        settingsElements.dialog.close();

        isSaved = true;

    } catch (error) {

        // 保存失敗時は設定画面を閉じず、
        // エラーメッセージを表示する。
        showGameMessage(
            settingsElements.status,
            `設定の保存に失敗しました：${error.message}`,
            "error"
        );

    } finally {

        // DB処理中状態を解除する。
        isGameBusy = false;

        // 各画面の操作可否および表示内容を更新する。
        updateGameSettingsControls();

        renderGameMain();
    }

    // 保存成功時はメイン画面にメッセージを表示する。
    if (isSaved) {

        showGameMessage(
            mainElements.message,
            "試合設定を保存しました。",
            "success"
        );
    }
}

/**
 * 概要   ：設定変更を破棄して設定画面を閉じる。
 *
 * 引数   ：なし
 * 戻り値 ：なし
 */
function cancelGameSettings() {

    // DB処理中はキャンセルを禁止する。
    if (isGameBusy) {
        return;
    }

    // 設定内容を保存せず画面を閉じる。
    settingsElements.dialog.close();
}