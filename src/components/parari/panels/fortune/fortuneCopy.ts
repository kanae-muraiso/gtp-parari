import {easternCopy} from "./fortuneEasternCopy";
import {phase2Copy} from "./fortunePhase2Copy";
import {fortuneTranslations} from "./fortuneTranslations";
import type {UiLocale} from "@/lib/parari/i18n/locale";
import type { FortuneConfig, FortunePeriod } from "./fortuneSsot";
import type { FortuneResult } from "./fortuneEngine";
const ja = {
  methods: ["12星座占い","数秘術","おみくじ"],
  styles: ["優しい","実用的","神秘的","ユーモラス"],
  periods: ["今日の運勢","今週の運勢","今月の運勢"],
  labels: ["占いの種類","タイトル（任意）","語り口","鑑定期間","生年月日","おみくじを引く","結果を閉じる","あなたの星座","ライフパスナンバー"],
  signs: ["牡羊座","牡牛座","双子座","蟹座","獅子座","乙女座","天秤座","蠍座","射手座","山羊座","水瓶座","魚座"],
  fortunes: ["大吉","中吉","小吉","吉","末吉"],
  themes: ["新しい始まり","日常の安定","人との交流","心の整理","創造と挑戦","振り返りと準備"],
  advice: [["小さな新しいことを試してみましょう。","気になることを一つ始めてみましょう。","いつもと違う方法を選んでみましょう。","次の一歩を具体的に考えてみましょう。"],["身近なものを丁寧に扱ってみましょう。","生活のリズムを整えてみましょう。","今あるものに目を向けてみましょう。","無理のない計画を立ててみましょう。"],["気になる人に声をかけてみましょう。","相手の話に耳を傾けてみましょう。","新しい視点に触れてみましょう。","感謝を言葉にしてみましょう。"],["自分の気持ちを言葉にしてみましょう。","静かな時間を大切にしましょう。","考えを紙に書き出してみましょう。","自分のペースを取り戻しましょう。"],["アイデアを一つ形にしてみましょう。","好きなことに時間を使ってみましょう。","いつものやり方を工夫してみましょう。","小さな目標を設定してみましょう。"],["最近の経験を振り返ってみましょう。","積み残したことを一つ整理しましょう。","次の予定に余裕を持たせましょう。","今後やりたいことを書き出しましょう。"]],
  prefixes:["焦らず、自分のペースで。","まず具体的な行動から。","静かな心で、この時期のテーマを受け取りましょう。","宇宙の宿題は、まず小さな一歩から。"],
  disclaimer:"娯楽用の占いです。科学的な予測ではありません。12星座は生年月日による目安で、出生図や精密な天体計算は行いません。入力は端末内で処理します。"
};
const en: typeof ja = {
  methods:["Zodiac horoscope","Numerology","Omikuji"],
  styles:["Gentle","Practical","Mystical","Playful"],
  periods:["Today","This week","This month"],
  labels:["Fortune method","Title (optional)","Tone","Periods","Date of birth","Draw a fortune","Close result","Your zodiac sign","Life path number"],
  signs:["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"],
  fortunes:["Great blessing","Middle blessing","Small blessing","Blessing","Future blessing"],
  themes:["New beginnings","Everyday stability","Connection","Inner reflection","Creativity and challenge","Review and preparation"],
  advice:[["Try one small new thing.","Start something that interests you.","Take a different approach.","Think about your next concrete step."],["Care for the things around you.","Find a steady daily rhythm.","Notice what you already have.","Make a manageable plan."],["Reach out to someone.","Listen carefully to others.","Explore a fresh perspective.","Put your gratitude into words."],["Put your feelings into words.","Make time for quiet.","Write down your thoughts.","Find your own pace."],["Bring one idea to life.","Make time for something you enjoy.","Experiment with your usual routine.","Set a small goal."],["Reflect on recent experiences.","Tidy up one unfinished task.","Leave space in your schedule.","Write down what you want to do next."]],
  prefixes:["Take it gently, at your own pace.","Start with a concrete action.","Receive the theme with a quiet mind.","Your cosmic homework begins with one small step."],
  disclaimer:"For entertainment, not scientific prediction. Zodiac signs are approximate date bands, not birth charts or precise astronomical calculations. Inputs stay on your device."
};
export function fortuneCopy(locale:string) { const base=locale === "ja" ? ja : fortuneTranslations[locale as UiLocale] ?? en; return {...base,methods:[...base.methods,...phase2Copy(locale).methods,...easternCopy(locale).methods]}; }
export function fortuneText(config:FortuneConfig,result:FortuneResult,locale:string):string {
 const c=fortuneCopy(locale);
 const tone=["gentle","practical","mystic","playful"].indexOf(config.style);
 return c.prefixes[Math.max(0,tone)]+" "+c.advice[result.theme][result.variant];
}

import {richCopy} from "./fortuneRichCopy";
import {periodCopy} from "./fortunePeriodCopy";
export function periodReading(config:FortuneConfig,result:FortuneResult,locale:string,period:FortunePeriod){const p=periodCopy(locale,period,result.theme);return [{label:p.labels[0],text:p.overview+" "+fortuneText(config,result,locale)},{label:p.labels[1],text:p.work},{label:p.labels[2],text:p.relationships}];}
export function fortuneParagraphs(config:FortuneConfig,result:FortuneResult,locale:string){const rich=richCopy(locale);return [rich.overview[result.theme],fortuneText(config,result,locale),rich.practical[result.theme]];}
