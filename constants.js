/**
 * ============================================================
 * ファイル名：constants.js
 * 概要      ：共通定数定義
 *
 * アプリケーション全体で使用する定数を管理する。
 * 各処理ファイルでは、本ファイルから必要な定数を
 * importすることで参照する。
 * ============================================================
 */


/* ============================================================
 * データベース関連定義
 * ============================================================ */

// データベース名
export const DB_NAME = "BaseballMemberManager";

// データベースバージョン
// テーブル構成を変更する場合はバージョンを更新する。
// 初期動作確認時のバージョンが1であるため、今回は2とする。
export const DB_VERSION = 2;

// オブジェクトストア名（DBのテーブル名に相当）
export const STORE_PLAYERS = "Players"; // 選手マスタ
export const STORE_GAMES = "Games";     // 試合情報


/* ============================================================
 * 試合状態定義
 * ============================================================ */

export const GAME_PREPARING = 0;    // 試合前（オーダー作成中）
export const GAME_PLAYING = 1;      // 試合中
export const GAME_FINISHED = 2;     // 試合終了

// 試合状態の画面表示名称
export const GAME_STATUS_NAMES = Object.freeze({
    [GAME_PREPARING]: "試合前",
    [GAME_PLAYING]: "試合中",
    [GAME_FINISHED]: "試合終了"
});


/* ============================================================
 * 試合種別定義
 * ============================================================ */

export const GAME_TYPE_PRACTICE = 0;  // 練習試合
export const GAME_TYPE_OFFICIAL = 1;  // 公式戦

// 試合種別の画面表示名称
export const GAME_TYPE_NAMES = Object.freeze({
    [GAME_TYPE_PRACTICE]: "練習試合",
    [GAME_TYPE_OFFICIAL]: "公式戦"
});


/* ============================================================
 * オーダー関連定義
 * ============================================================ */

// スターティングメンバー人数
// 本アプリケーションでは9人制の試合のみを対象とする。
export const STARTING_MEMBER_COUNT = 9;


/* ============================================================
 * 守備位置定義
 *
 * 野球の一般的な守備番号と同じ値を使用する。
 * ============================================================ */

export const POSITION_P  = 1;  // 投手
export const POSITION_C  = 2;  // 捕手
export const POSITION_1B = 3;  // 一塁手
export const POSITION_2B = 4;  // 二塁手
export const POSITION_3B = 5;  // 三塁手
export const POSITION_SS = 6;  // 遊撃手
export const POSITION_LF = 7;  // 左翼手
export const POSITION_CF = 8;  // 中堅手
export const POSITION_RF = 9;  // 右翼手

// 守備位置の名称（交代内容表示などで使用）
export const POSITION_NAMES = Object.freeze({
    [POSITION_P]: "投手",
    [POSITION_C]: "捕手",
    [POSITION_1B]: "ファースト",
    [POSITION_2B]: "セカンド",
    [POSITION_3B]: "サード",
    [POSITION_SS]: "ショート",
    [POSITION_LF]: "レフト",
    [POSITION_CF]: "センター",
    [POSITION_RF]: "ライト"
});

// 守備位置の簡略名称（オーダー表などで使用）
export const POSITION_SHORT_NAMES = Object.freeze({
    [POSITION_P]: "投",
    [POSITION_C]: "捕",
    [POSITION_1B]: "一",
    [POSITION_2B]: "二",
    [POSITION_3B]: "三",
    [POSITION_SS]: "遊",
    [POSITION_LF]: "左",
    [POSITION_CF]: "中",
    [POSITION_RF]: "右"
});

// 守備位置検索順序
// 空いている守備位置への自動配置時にも使用する。
export const POSITION_LIST = Object.freeze([
    POSITION_P,
    POSITION_C,
    POSITION_1B,
    POSITION_2B,
    POSITION_3B,
    POSITION_SS,
    POSITION_LF,
    POSITION_CF,
    POSITION_RF
]);


/* ============================================================
 * 学年関連定義
 *
 * 小学校1年生を基準とした連続値で管理する。
 * 幼児も連続した値とすることで、入学年度から
 * 現在の学年を共通の計算式で算出できるようにする。
 * ============================================================ */

export const GRADE_YOUNGEST = -2;   // 年少
export const GRADE_MIDDLE = -1;     // 年中
export const GRADE_OLDEST = 0;      // 年長
export const GRADE_1 = 1;           // 小学1年生
export const GRADE_2 = 2;           // 小学2年生
export const GRADE_3 = 3;           // 小学3年生
export const GRADE_4 = 4;           // 小学4年生
export const GRADE_5 = 5;           // 小学5年生
export const GRADE_6 = 6;           // 小学6年生

// 学年の最小値・最大値
export const GRADE_MIN = GRADE_YOUNGEST;
export const GRADE_MAX = GRADE_6;

// 年度切り替え月（4月）
export const SCHOOL_YEAR_START_MONTH = 4;

// 選手登録時の学年選択名称
export const GRADE_NAMES = Object.freeze({
    [GRADE_YOUNGEST]: "年少",
    [GRADE_MIDDLE]: "年中",
    [GRADE_OLDEST]: "年長",
    [GRADE_1]: "1年生",
    [GRADE_2]: "2年生",
    [GRADE_3]: "3年生",
    [GRADE_4]: "4年生",
    [GRADE_5]: "5年生",
    [GRADE_6]: "6年生"
});

// 学年選択肢の表示順序
export const GRADE_LIST = Object.freeze([
    GRADE_YOUNGEST,
    GRADE_MIDDLE,
    GRADE_OLDEST,
    GRADE_1,
    GRADE_2,
    GRADE_3,
    GRADE_4,
    GRADE_5,
    GRADE_6
]);


/* ============================================================
 * 試合設定の初期値
 * ============================================================ */

// 再出場可否の初期値
// false：再出場不可
// true ：再出場可能
export const DEFAULT_ALLOW_REENTRY = false;

// 試合種別の初期値
export const DEFAULT_GAME_TYPE = GAME_TYPE_PRACTICE;