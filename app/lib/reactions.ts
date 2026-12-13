/**
 * The emoji members react with, to posts, direct messages and group chat
 * messages alike, in the order the pickers show them (after the ones the
 * browser used last, for posts). The site takes any emoji; these are what
 * the pickers offer.
 */
export const AVAILABLE_REACTIONS: readonly { emoji: string; label: string }[] =
  [
    { emoji: "❤️", label: "좋아요" },
    { emoji: "🎉", label: "축하" },
    { emoji: "😂", label: "웃김" },
    { emoji: "😲", label: "놀람" },
    { emoji: "🤔", label: "생각" },
    { emoji: "😢", label: "슬픔" },
    { emoji: "👀", label: "주목" },
    { emoji: "👍", label: "좋아" },
    { emoji: "🙏", label: "감사" },
    { emoji: "😭", label: "오열" },
    { emoji: "😡", label: "화남" },
    { emoji: "🥺", label: "애원" },
    { emoji: "💀", label: "해골" },
    { emoji: "🔥", label: "불" },
    { emoji: "✨", label: "반짝" },
    { emoji: "👏", label: "박수" },
    { emoji: "⚔️", label: "전투" },
    { emoji: "🩸", label: "피" },
    { emoji: "🕯️", label: "촛불" },
    { emoji: "🎲", label: "주사위" },
    { emoji: "💤", label: "잠" },
    // Christmas
    { emoji: "🎄", label: "크리스마스 트리" },
    { emoji: "🎅", label: "산타" },
    { emoji: "🤶", label: "산타 할머니" },
    { emoji: "🧑‍🎄", label: "산타 (사람)" },
    { emoji: "🦌", label: "순록" },
    { emoji: "🛷", label: "썰매" },
    { emoji: "🎁", label: "선물" },
    { emoji: "🎀", label: "리본" },
    { emoji: "🧦", label: "양말" },
    { emoji: "🔔", label: "종" },
    { emoji: "🌟", label: "별" },
    { emoji: "⛄", label: "눈사람" },
    { emoji: "☃️", label: "눈 오는 눈사람" },
    { emoji: "❄️", label: "눈송이" },
    { emoji: "🌨️", label: "눈 내림" },
    { emoji: "🌲", label: "전나무" },
    { emoji: "👼", label: "아기 천사" },
    { emoji: "🍪", label: "쿠키" },
    { emoji: "🥛", label: "우유" },
    { emoji: "🍬", label: "사탕" },
    { emoji: "🧣", label: "목도리" },
    { emoji: "🧤", label: "장갑" },
  ];

/**
 * Whether a chat message's reaction picker should open below its button
 * rather than above: on whichever side has more room in the scrolling
 * message list, so the picker (several rows tall) isn't cut off.
 */
export function pickerOpensBelow(button: HTMLElement): boolean {
  let list = button.parentElement;
  while (list && !/auto|scroll/.test(getComputedStyle(list).overflowY)) {
    list = list.parentElement;
  }
  const area = list?.getBoundingClientRect() ?? {
    top: 0,
    bottom: window.innerHeight,
  };
  const at = button.getBoundingClientRect();
  return at.top - area.top < area.bottom - at.bottom;
}
