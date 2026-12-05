export type InputMode = "text" | "audio" | "image";
export type DecisionType =
  | "noul"
  | "choice"
  | "score"
  | "text"
  | "number"
  | "date"
  | "box"
  | "boxes";

export type DecisionSettings = {
  criteria: string;
  yes: string;
  no: string;
  low: string;
  high: string;
  step: string;
  max: string;
};

export type Example = {
  title: string;
  expected: string;
  question: string;
  state?: string;
  file?: { mode: "audio" | "image"; name: string; mime: string };
  settings?: Partial<DecisionSettings>;
};

type Format = {
  type: DecisionType;
  label: string;
  modelName: string;
  guide: string;
  example: Example;
};

const greenhouseLog =
  "植え替え記録\n区画名: 月影いろは棚\n植え替え日: 2027-02-17\n用土の使用量（リットル）: 9.5";
const scene = {
  mode: "image",
  name: "marker-board.png",
  mime: "image/png",
} as const;

export const formats = {
  noul: {
    type: "noul",
    label: "Yes / No",
    modelName: "noul",
    guide:
      "はい・いいえで答えられる質問を入力します。結果の数値は Yes の確率です。",
    example: {
      title: "観測台の点検記録を確認",
      state:
        "潮見観測台の作業記録。強風のため屋上の風見灯点検を延期した。地下の湿度計は予定どおり交換した。",
      question: "屋上の作業は延期されましたか？",
      expected: "Yes とその確率",
    },
  },
  choice: {
    type: "choice",
    label: "1つ選ぶ",
    modelName: "choice",
    guide:
      "候補を criteria に入れると、最も当てはまる1つと各候補の確率が返ります。",
    example: {
      title: "星空上映に使う機材を選ぶ",
      state: "星座の図を天井のドームに映す準備をしています。",
      question: "この準備で使う機材はどれですか？",
      expected: "投影機材",
      settings: {
        criteria:
          "投影機材: 天井に映像を映す装置\n音響機材: ナレーションや音楽を流す装置\n計測機材: 室内の温度や湿度を記録する装置",
      },
    },
  },
  multiple: {
    type: "choice",
    label: "複数選ぶ",
    modelName: "choice, multiple: true",
    guide:
      "criteria の候補をそれぞれ独立して判定します。0件以上の候補と、候補ごとの該当確率が返ります。",
    example: {
      title: "標本作りで完了した作業を選ぶ",
      state:
        "標本の幅を定規で測り、ラベルの用紙をはさみで切った。重さを測る作業は明日に回した。",
      question: "今日実際に完了した作業はどれですか？",
      expected: "長さの測定・裁断",
      settings: {
        criteria:
          "長さの測定: 定規で幅を調べる\n裁断: 用紙をはさみで切る\n重さの測定: はかりで質量を調べる",
      },
    },
  },
  score: {
    type: "score",
    label: "段階で評価",
    modelName: "score",
    guide:
      "criteria に2〜10段階を低い順で入れます。結果は0から始まる段階番号と、各段階の確率です。",
    example: {
      title: "灯台模型の組み立て進捗を評価",
      state:
        "灯台模型の部品をすべて組み立てた。電池はまだ取り付けておらず、ランプの点灯試験はこれから行う。",
      question: "いまの模型はどの段階ですか？",
      expected: "組み立て済み（段階 1）",
      settings: { criteria: "未組み立て\n組み立て済み\n点灯試験済み" },
    },
  },
  text: {
    type: "text",
    label: "文字列を抽出",
    modelName: "text",
    guide:
      "資料に書かれている文字列を取り出します。元の文のどこかは、詳細データの span で確認できます。",
    example: {
      title: "温室の記録から区画名を読む",
      state: greenhouseLog,
      question: "植え替えをした区画の名前は何ですか？",
      expected: "月影いろは棚",
    },
  },
  number: {
    type: "number",
    label: "数値を抽出",
    modelName: "number",
    guide: "資料に書かれている数字を、読み取れる場合は単位とともに返します。",
    example: {
      title: "温室の記録から用土の量を読む",
      state: greenhouseLog,
      question: "用土の使用量は何リットルですか？",
      expected: "9.5",
    },
  },
  estimate: {
    type: "number",
    label: "数値を推定",
    modelName: "number, range",
    guide:
      "最小値と最大値を指定して、数や量を推定します。推定の中央値と、10〜90パーセンタイルの範囲が返ります。",
    example: {
      title: "工房の合図を数える",
      file: { mode: "audio", name: "workshop-taps.wav", mime: "audio/wav" },
      question: "木の作業台を叩くコツッという音が何回聞こえますか？",
      expected: "4 回付近",
      settings: { low: "1", high: "8", step: "1" },
    },
  },
  date: {
    type: "date",
    label: "日付を抽出",
    modelName: "date",
    guide:
      "資料に書かれている日付を探します。読み取れた日付は YYYY-MM-DD 形式で返ります。",
    example: {
      title: "温室の記録から作業日を読む",
      state: greenhouseLog,
      question: "植え替えをした日はいつですか？",
      expected: "2027-02-17",
    },
  },
  box: {
    type: "box",
    label: "1つの位置を検出",
    modelName: "box",
    guide:
      "画像から対象を1つ探します。見つかると、画像全体に対する上下左右の位置が返ります。",
    example: {
      title: "見本板のオレンジ色の三角形を探す",
      file: scene,
      question: "左上のオレンジ色の三角形はどこですか？",
      expected: "左上のオレンジ色の三角形の範囲",
    },
  },
  boxes: {
    type: "boxes",
    label: "複数の位置を検出",
    modelName: "boxes",
    guide:
      "画像から同じ種類の対象を探します。見つかった件数と各対象の位置が返ります。",
    example: {
      title: "見本板の緑のひし形をすべて探す",
      file: scene,
      question: "緑のひし形を一つずつ囲んでください。",
      expected: "緑のひし形の範囲が2件",
      settings: { max: "4" },
    },
  },
} satisfies Record<string, Format>;

export type FormatId = keyof typeof formats;

export function decisionSettings(example?: Example): DecisionSettings {
  return {
    criteria: "",
    yes: "",
    no: "",
    low: "",
    high: "",
    step: "",
    max: "",
    ...example?.settings,
  };
}
