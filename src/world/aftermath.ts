/**
 * What happens after a championship race, as plain facts and lines: where the scene is held, who has something to say, and what they say.
 * The words are a first draft in three voices: the owner (an old sea-dog, mellowed), the lead mechanic (his granddaughter, all business about
 * the car) and the rival you have had since you were both children, who has never once thought anything was their own fault.
 */
export interface AfterFacts {
  /** finishing place, null if the car did not finish */ place: number | null; /** grid slot */ start: number; of: number;
  round: string; circuit: string; /** climbs by one each round, so the same words never come twice running */ seed: number;
  /** the first three home */ top: { id: string; name: string; you: boolean; rival: boolean }[];
  rival: { name: string; place: number | null; /** seconds between your finishes */ gap: number | null; /** a heavy hit between you */ clashed: boolean } | null;
  damage: string[]; repairs: number; /** paid by sponsors' damage cover */ covered?: number; pits: number;
  money: { label: string; amount: number }[]; total: number; notes: string[];
  champ: { pos: number; of: number; points: number; gained: number }; seasonOver: boolean;
}
export type Speaker = 'owner' | 'mechanic' | 'rival';
export interface Line { who: Speaker; text: string }

/** A top-three finish goes to the podium; anything else ends in the trackside garage. */
export const setting = (f: AfterFacts): 'podium' | 'garage' => (f.place !== null && f.place <= 3 ? 'podium' : 'garage');

/** Why the rival comes over, if they do: you hit each other, or one of you only just beat the other. */
export function rivalMood(f: AfterFacts): 'clash' | 'beatYou' | 'beaten' | null {
  const r = f.rival; if (!r) return null;
  if (r.clashed) return 'clash';
  if (f.place === null || r.place === null) return null;
  if (Math.abs(f.place - r.place) > 2 && !(r.gap !== null && Math.abs(r.gap) < 1.5)) return null;
  return r.place < f.place ? 'beatYou' : 'beaten';
}

type Result = 'win' | 'podium' | 'climb' | 'solid' | 'poor' | 'dnf';
export function resultKind(f: AfterFacts): Result {
  if (f.place === null) return 'dnf';
  if (f.place === 1) return 'win';
  if (f.place <= 3) return 'podium';
  if (f.start - f.place >= 4) return 'climb';
  return f.place <= Math.ceil(f.of / 2) && f.place - f.start < 4 ? 'solid' : 'poor';
}

export const OWNER: Record<Result, string[]> = {
  win: ['Ha! Look at that. Forty years at this and it still gets in my eyes.', 'First home. Drink it in, kid. They don\u2019t come round as often as you\u2019d think.', 'You brought her in ahead of the lot of them. My old heart can barely take it.', 'That is how it\u2019s done. Steady hands, and not one thing wasted.'],
  podium: ['A trophy on the shelf. We had a bare shelf a long while.', 'Up on the steps with the big boats. Well sailed.', 'That\u2019s proper money and proper notice. They\u2019ll be asking who you are.', 'Good. Very good. Next time I want the middle step.'],
  climb: ['You made places the hard way. That\u2019s the kind I like.', 'Started back there and clawed forward. There\u2019s grit in you.', 'Most drivers sit where they\u2019re put. You didn\u2019t.'],
  solid: ['Brought her home in one piece and in decent company. I\u2019ll take that.', 'Not a day for the history books, but not a wasted one.', 'Fair run. Points in the hold and a car that still floats.'],
  poor: ['Rough water today. It happens to every skipper.', 'We\u2019ve had worse. I\u2019ve caused worse. Get some sleep.', 'Don\u2019t chew on it all night. Learn the one thing it taught you and throw the rest over the side.'],
  dnf: ['You\u2019re on your feet and talking. That\u2019s the part I care about.', 'No shame in limping home without her. The sea takes a few.', 'We fix her and we go again. That\u2019s the whole trade.'],
};
/** what the mechanic says about the car: untouched, marked, or badly knocked about */
export const MECHANIC: Record<'clean' | 'marked' | 'wrecked' | 'stopped', string[]> = {
  clean: ['Not a mark on her. I could get used to this.', 'She\u2019s come back exactly how I sent her out. Thank you.', 'Clean car. Emitters are happy, I\u2019m happy.'],
  marked: ['A few scars. I\u2019ve got the list: {parts}.', 'Nothing I can\u2019t sort: {parts}. She\u2019ll be right again.', 'You leaned on somebody. Here\u2019s what wants my attention: {parts}.'],
  wrecked: ['What did you DO to her? I\u2019ve got {parts}. Cancel my evening.', 'I\u2019m going to need a bigger box of parts: {parts}.', 'She got you home, which is more than she owed you. Look at this: {parts}.'],
  stopped: ['The stop did its job. She\u2019s tidy enough to work on in daylight.', 'We patched her on the run and it held. I\u2019ll do it properly now.', 'Whatever you broke, we fixed most of it in the box. Most.'],
};
export const RIVAL: Record<'clash' | 'beatYou' | 'beaten', string[]> = {
  clash: ['You drove into me. Again. Don\u2019t tell me there wasn\u2019t room.', 'Same old you. Elbows out and then the innocent face.', 'I\u2019ve got paint off your car all down mine. I\u2019ll be returning it.'],
  beatYou: ['Close. You always were good at nearly.', 'I could see you in my mirrors the whole way. Lovely view for me.', 'Don\u2019t look so pleased. You finished behind me.'],
  beaten: ['Enjoy it. I had a problem you wouldn\u2019t understand.', 'One race. You\u2019ve won one race against me and you\u2019ll talk about it for a year.', 'Next round I won\u2019t be that far off your nose. I\u2019ll be past it.'],
};

export function reactions(f: AfterFacts): Line[] {
  const pick = (list: string[], shift = 0) => list[(((f.seed + shift) % list.length) + list.length) % list.length];
  const car = f.damage.length >= 3 ? 'wrecked' : f.damage.length ? 'marked' : f.pits ? 'stopped' : 'clean';
  const parts = f.damage.slice(0, 3).join(', ').toLowerCase();
  const lines: Line[] = [{ who: 'owner', text: pick(OWNER[resultKind(f)]) }, { who: 'mechanic', text: pick(MECHANIC[car], 1).replace('{parts}', parts) }];
  const mood = rivalMood(f);
  if (mood) lines.push({ who: 'rival', text: pick(RIVAL[mood], 2) });
  return lines;
}
