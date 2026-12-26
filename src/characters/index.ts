/** 原創角色名冊：設定、解鎖條件、台詞。 */
import { crane } from './art-crane.ts';
import { rabbit } from './art-rabbit.ts';
import { redpanda } from './art-redpanda.ts';
import { tanuki } from './art-tanuki.ts';
import { toad } from './art-toad.ts';
import type { Mood, Pen } from './kit.ts';

export type CharacterId = 'crane' | 'tanuki' | 'redpanda' | 'toad' | 'rabbit';
export type LineEvent =
  | 'greet' | 'call' | 'nocall' | 'rob' | 'norob' | 'double' | 'super' | 'pass' | 'lead' | 'combo' | 'plane'
  | 'bomb' | 'rocket' | 'hit' | 'last' | 'win' | 'lose' | 'spring' | 'slow';

export interface Character {
  id: CharacterId;
  name: string;
  title: string;
  bio: string;
  /** 主題色：名牌、光暈 */
  color: string;
  glow: string;
  /** 解鎖所需總勝場；0 = 一開始就有 */
  unlockWins: number;
  draw(mood: Mood, pen: Pen): string;
  lines: Record<LineEvent, string[]>;
}

export const CHARACTERS: Record<CharacterId, Character> = {
  rabbit: {
    id: 'rabbit', name: '兔小禾', title: '俏皮農家妹', color: '#5aa75f', glow: '#d8f5a8', unlockWins: 0, draw: rabbit,
    bio: '天沒亮就下田，天黑了就來燈市打牌。算牌跟算收成一樣，一顆都不漏。',
    lines: {
      greet: ['今天的蘿蔔特別甜，手氣也是！', '哈囉，留個位子給我～'],
      call: ['這塊地，我來種！', '輪到兔兔當家啦！'], nocall: ['先讓你們忙吧～', '這把我想歇會兒。'],
      rob: ['欸欸，鋤頭放下，我要！', '跑得快的先拿！'], norob: ['好嘛，給你給你。'],
      double: ['肥料加倍，收成加倍！'], super: ['整片田都押上去啦！'],
      pass: ['不要～', '兔兔不跟。', '你先請。'], lead: ['跟著我的腳步來！', '一二三，種下去！'],
      combo: ['一壟接一壟，整整齊齊！'], plane: ['蘿蔔起飛囉——！'],
      bomb: ['拔蘿蔔——砰！'], rocket: ['連根拔起，誰也擋不住！'], hit: ['哇啊！我的菜園！', '耳朵都嚇直了！'],
      last: ['只剩一點點，要收工囉！'], win: ['大豐收！今晚加菜！', '嘿嘿，兔兔贏了！'], lose: ['嗚…下次多澆點水。', '沒關係，明天再種！'],
      spring: ['春天來啦，滿山都是花！'], slow: ['太陽都要下山囉～'],
    },
  },
  redpanda: {
    id: 'redpanda', name: '阿焰', title: '熱血少俠', color: '#e2632a', glow: '#ffd08a', unlockWins: 0, draw: redpanda,
    bio: '拜師學武三年，師父只教他一句話：手要快，心要熱，牌要敢出。',
    lines: {
      greet: ['來得正好，活動一下筋骨！', '今天要打個痛快！'],
      call: ['擂台我先上！', '這局，算我的！'], nocall: ['先蹲個馬步，等下一局。'],
      rob: ['慢著！我也要上！', '想當地主？先過我這關！'], norob: ['行，讓你三招。'],
      double: ['熱度再升一級！'], super: ['火力全開，不留退路！'],
      pass: ['先收招。', '這招我不接。', '過！'], lead: ['看招！', '跟得上就來！'],
      combo: ['連環腿，一氣呵成！'], plane: ['乘風而起！'],
      bomb: ['吃我一記爆炎拳！'], rocket: ['燃到最高點，衝啊！'], hit: ['好強的內力！', '唔！頭巾都飛了！'],
      last: ['最後一擊，接好了！'], win: ['打得漂亮！再來一場！', '熱血，從不冷場！'], lose: ['輸得服氣，回去練功！', '可惡，差一步！'],
      spring: ['一招都不讓你們出！'], slow: ['別發呆，出招啊！'],
    },
  },
  tanuki: {
    id: 'tanuki', name: '狸小滑', title: '無厘頭怪咖', color: '#a56a2c', glow: '#e5c4ff', unlockWins: 0, draw: tanuki,
    bio: '自稱會用樹葉變錢，至今沒人看他成功過。但他的牌，常常莫名其妙就贏了。',
    lines: {
      greet: ['我頭上這片葉子，今天是幸運色。', '借過借過，天才要入座。'],
      call: ['地主？聽起來有包吃住，我當！', '我昨晚夢到自己是一塊地。'], nocall: ['我對土地過敏。', '這牌醜得很有個性，不叫。'],
      rob: ['你叫你的，我搶我的，很公平。', '手滑了，剛好滑到搶地主。'], norob: ['算了，搬家好麻煩。'],
      double: ['一片葉子不夠，兩片！'], super: ['我把明天的早餐也押了！'],
      pass: ['我在等公車，你們先走。', '這張牌長得好兇，不要。', '略略略～過。'], lead: ['看我變！欸沒變成功，先出這個。', '這幾張跟我不熟，送你。'],
      combo: ['排好隊排好隊，不要推！'], plane: ['各位旅客請繫好圍巾！'],
      bomb: ['咦？這不是我的便當嗎？'], rocket: ['葉子！變！身！'], hit: ['我的毛！剛吹好的毛！', '這跟說好的不一樣！'],
      last: ['噓…我快走光了，牌的那種。'], win: ['我也不知道為什麼，但是我贏了。', '天才總是孤單的，謝謝大家。'], lose: ['其實我是在測試你們。', '輸了？那這局不算狸生。'],
      spring: ['你們有來上班嗎？'], slow: ['我的葉子都枯了…'],
    },
  },
  toad: {
    id: 'toad', name: '金蟾員外', title: '富甲一方', color: '#8b3aa0', glow: '#ffe08a', unlockWins: 3, draw: toad,
    bio: '半條燈市都是他的鋪子。最大的嗜好，是聽算珠和元寶碰在一起的聲音。',
    lines: {
      greet: ['呵呵，老夫今日心情甚好。', '來，給各位看茶。'],
      call: ['此地契，老夫收下了！', '論當家，捨我其誰？'], nocall: ['這筆買賣，不划算。'],
      rob: ['老夫出雙倍！', '且慢，價高者得！'], norob: ['罷了，讓後生一回。'],
      double: ['再添一箱元寶！'], super: ['開庫房，全數抬上來！'],
      pass: ['不急，利息會自己長。', '老夫且看看。', '不要。'], lead: ['小錢開路。', '帳，要一筆一筆算。'],
      combo: ['算盤一撥，順順當當！'], plane: ['來人，備轎，啊不，備機！'],
      bomb: ['拿元寶砸你！'], rocket: ['老夫的家底，見識一下！'], hit: ['哎喲我的庫房！', '呱——！'],
      last: ['準備結帳！'], win: ['承讓承讓，帳記下了。', '呵呵呵，入帳！'], lose: ['罷了，當作行善。', '這…這得賣幾間鋪子？'],
      spring: ['連本帶利，一次收齊！'], slow: ['一寸光陰一寸金吶。'],
    },
  },
  crane: {
    id: 'crane', name: '鶴九', title: '賭神殿牌師', color: '#3c56a4', glow: '#cfe0ff', unlockWins: 8, draw: crane,
    bio: '燈市最高那層樓的主人。據說他從不看自己的牌，只看對手翻牌的手。',
    lines: {
      greet: ['茶還熱，慢慢來。', '請坐。燈亮到幾時，便陪到幾時。'],
      call: ['這一局，由我落第一子。', '風起了，我來。'], nocall: ['時候未到。', '靜觀。'],
      rob: ['此局，借我一用。', '你看的是牌，我看的是你。'], norob: ['你既有意，便請。'],
      double: ['水漲，船也該高了。'], super: ['既已看清，何必留手。'],
      pass: ['不必。', '讓它過去。', '且慢，不急。'], lead: ['請接。', '一葉知秋。'],
      combo: ['步步皆在月下。'], plane: ['振翅，不過一瞬。'],
      bomb: ['驚雷，總在無聲處。'], rocket: ['日月同升，此局已定。'], hit: ['……有意思。', '竟留了這一手。'],
      last: ['收官。'], win: ['承讓，茶剛好涼了。', '勝負，早在第三手。'], lose: ['好牌。值得再沏一壺。', '是我看漏了一步。'],
      spring: ['滿城花開，未聞一聲。'], slow: ['猶豫，也是一種答案。'],
    },
  },
};

export const CHARACTER_LIST: readonly Character[] = [
  CHARACTERS.rabbit, CHARACTERS.redpanda, CHARACTERS.tanuki, CHARACTERS.toad, CHARACTERS.crane,
];

export function pickLine(id: CharacterId, ev: LineEvent): string {
  const pool = CHARACTERS[id].lines[ev];
  return pool[Math.floor(Math.random() * pool.length)]!;
}
