// The How to play sheet. Must say exactly what game.ts does: if a rule changes there, change it here too.
import * as art from "./art";

const part = (picture: string, title: string, points: string[], cls = "") => `<section class="rule ${cls}"><h3>${picture}${title}</h3><ul>${points.map((p) => `<li>${p}</li>`).join("")}</ul></section>`;
const example = (text: string) => `<em class="eg"><b>Example:</b> ${text}</em>`;

export const rulesHtml = (): string => `<h2>How to play</h2>
  <p class="goal">Deal with <b>every card in the deck</b> before your health runs out. You start with <b>20 health</b>, which is also the most you can ever have. At 0 you lose.</p>
  ${part("", "Taking a turn", [
    "Each room has <b>4 cards</b>. Deal with any <b>3</b> of them, one at a time, in any order.",
    "The <b>4th card isn't discarded</b>. It comes with you into the next room, and 3 new cards join it.",
    "Once the deck is empty, there is no next room. You must deal with <b>every card left</b>, and then you've escaped.",
    "Pick a card to see your choices and what each one will cost. Nothing happens until you press one of the circles on it. Click anywhere else to let go.",
  ])}
  ${part("", "Fleeing", [
    "You can flee a room only <b>before dealing with any of its cards</b>. All 4 go to the bottom of the deck, so you'll meet them again, and 4 new cards are dealt.",
    "You <b>can't flee two rooms in a row</b>, and you can't flee once the deck is empty.",
    "A room you flee still counts as a room in your score.",
  ])}
  ${part(art.monster("♠", "9"), "Bad guys (spades and clubs)", [
    "The number on the card is how much damage it does. J is 11, Q is 12, K is 13 and A is 14.",
    "With <b>bare hands</b>, you lose that much health.",
    `With your <b>weapon</b>, take its power off the damage first. Damage never goes below 0. ${example("a 10 damage bad guy against a power 7 weapon costs you 3 health.")}`,
    "Either way, the bad guy is beaten and its card is gone. The choice is yours every time.",
  ])}
  ${part(art.weapon(9), "Weapons (diamonds)", [
    "You hold <b>one weapon at a time</b>. Taking another replaces the one you have for good, even if the new one is weaker.",
    "<b>Power</b> is the number on the card. Wear never lowers it.",
    "<b>Durability</b> is the strongest bad guy the weapon can still hit. A new weapon has 15, enough for anything.",
    `After a fight, durability drops to <b>one less than the damage on the card you beat</b>. If it's already lower than that, it stays put. ${example("beat an 8 damage bad guy with a new weapon and its durability drops from 15 to 7. It can now hit bad guys of 7 or less.")}`,
    "Fighting with bare hands doesn't wear your weapon. A worn weapon is thrown away by itself once nothing it could still be used on is left.",
  ])}
  ${part(`<span class="types">${(["slashing", "piercing", "bludgeoning", "holy"] as const).map((t) => art.typeIcon(t)).join("")}</span>`, "Weak and resists", [
    "Every weapon does one type of damage: slashing, piercing, bludgeoning or holy. Bare hands have no type.",
    `<b class="weak">Weak</b> to your weapon's type: you can hit it <b>however low your durability is</b>. You don't do extra damage, and the fight still wears the weapon.`,
    `<b class="resists">Resists</b> your weapon's type: your weapon has <b>half its power</b>, rounded down, and you still need enough durability. ${example("a power 7 weapon counts as power 3.")}`,
  ])}
  ${part(art.potion(8), "Potions (hearts)", [
    "A potion heals the number on its card. Anything over 20 health is wasted.",
    "Only the <b>first potion you use in each room</b> heals you, even if you were already at full health. Any others in that room do nothing, but still count as cards you've dealt with.",
  ])}
  ${part(art.spark(), "Abilities", [
    "Every bad guy except the BBEG has an ability that <b>goes off by itself</b>. The card tells you when: as it's dealt, when you fight it, when you do something else in its room, when it's the card left for last, or when you flee from it.",
    "If an ability changes a number on a card, the change lasts until that card goes back into the deck.",
    "Every weapon has an ability you can use <b>once</b>. Using it doesn't count as dealing with a card.",
    "Weapon abilities that change a hit are a <b>purple circle</b> on the bad guy's card. Pressing it attacks right away with the weapon and the ability together. For the others, pick the weapon in your hand.",
  ])}
  ${part(art.chest(), "Mimics (the 2 jokers)", [
    "Once the whole room is dealt, a mimic turns into a copy of the <b>next card in the deck</b>. Treat it as that card. The real one is still coming.",
    "If the next card is the other joker, the deck is shuffled until it isn't.",
    "If a mimic is the card <b>left for last</b>, it doesn't follow you. It's shuffled back into the deck and the next room gets 4 new cards. It's also shuffled back if you flee from it.",
  ])}
  ${part(art.bbeg(), "The BBEG", [
    "A mimic becomes the BBEG when there's <b>nothing left in the deck to copy</b>, or when <b>both jokers are dealt into the same room</b>. Those two fuse into one BBEG.",
    "It always does <b>15 damage</b>. It has no ability, and abilities can't change its damage. It's weak only to holy.",
    "Durability is 14 at most once a weapon has been used, so only a <b>new weapon</b> or a <b>holy one</b> can hit it.",
    "A fused BBEG acts like any other bad guy: left for last, it follows you, and if you flee, it goes to the bottom of the deck.",
  ], "boss-rule")}
  ${part("", "Who did best", [
    "Best of all is beating the BBEG <b>and</b> escaping. Beating it doesn't count if you fall later.",
    "Next is escaping without beating it. For both of those, <b>fewer rooms</b> is better.",
    "If nobody escapes, whoever got through <b>more rooms</b> wins.",
    "The same seed deals the same stronghold, so share yours to challenge a friend.",
  ])}
  <p class="keys">Keys: <kbd>1</kbd>–<kbd>4</kbd> look at a card, <kbd>W</kbd> your weapon, <kbd>F</kbd> flee, <kbd>Esc</kbd> let go of a card.</p>
  <form method="dialog"><button class="molten"><span>Got it</span></button></form>`;
