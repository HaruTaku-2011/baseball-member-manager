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
    GRADE_MAX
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
 * アプリケーション初期化処理
 * ============================================================ */

/**
 * 概要   ：画面イベントの登録および選手情報の読み込みを行う。
 *
 * 引数   ：なし
 * 戻り値 ：Promise<void>
 */
async function initialize() {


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

    // オフライン動作用サービスワーカーを登録する。
    await registerServiceWorker();
}


/* ============================================================
 * アプリケーション起動
 * ============================================================ */

initialize();