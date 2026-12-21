import { type Card, createDeck, deal, isRed, shuffle } from "./deck";

let deck: Card[] = shuffle(createDeck());

const handEl = document.querySelector<HTMLDivElement>("#hand")!;
const statusEl = document.querySelector<HTMLParagraphElement>("#status")!;
const dealBtn = document.querySelector<HTMLButtonElement>("#deal")!;

function renderCard(card: Card): HTMLElement {
  const el = document.createElement("div");
  el.className = `card ${isRed(card) ? "red" : "black"}`;
  el.innerHTML = `<span class="corner">${card.rank}${card.suit}</span><span class="pip">${card.suit}</span>`;
  return el;
}

function dealHand() {
  if (deck.length < 5) deck = shuffle(createDeck());
  const { hand, rest } = deal(deck, 5);
  deck = rest;
  handEl.replaceChildren(...hand.map(renderCard));
  statusEl.textContent = `${deck.length} cards left in the deck`;
}

dealBtn.addEventListener("click", dealHand);
dealHand();
