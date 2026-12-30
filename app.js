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
    DEFAULT_GAME_TYPE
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
    getShortName
} from "./players.js";

import {
    getTodayDate,
    registerGame,
    loadGames,
    deleteGame
} from "./games.js";

/* ============================================================
 * 内部変数
 * ============================================================ */

// 保存済み選手一覧
// DBから読み込んだ情報、または直前に保存した情報を保持する。
let savedPlayers = [];

// 編集中選手一覧
// 選手の追加・編集・削除は本データに対して行う。
let workingPlayers = [];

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

        // 5列分を1つのセルとして表示する。
        cell.colSpan = 5;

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
                enrollmentYear: original.enrollmentYear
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
                Number(gradeValue)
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

        // 入力エラーなどを画面に表示する。
        showMessage(error.message, "error");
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

    // 全画面を非表示にする。
    gameElements.listScreen.hidden = true;
    gameElements.registerScreen.hidden = true;
    gameElements.playerScreen.hidden = true;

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

    // 試合一覧の削除ボタンを制御する。
    const deleteButtons =
        gameElements.list.querySelectorAll(".game-delete-button");

    for (const button of deleteButtons) {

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

        // メイン画面は今後実装するため、
        // 現段階では操作不可とする。
        openButton.disabled = true;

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
        elements.grade.value !== "";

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