/** The Handbook's tutorials. `clip` names a short film of the real game (assets/clips, made by scripts/clips/render.mjs). Numbers come from the rules themselves so they cannot drift. */
import { UPKEEP, money } from '../core/parts.ts';
import { LIMITS } from '../race/sim.ts';
import { DEFAULT_CONFIG as config } from '../world/config.ts';
import { LOAN_INTEREST, LOAN_LIMIT, LOAN_SHARE, prizeFor } from '../world/sponsors.ts';

/** Only the lessons that are unlikely to change are filmed: how to actually race. */
export const CLIPS = ['drive', 'ride', 'pit', 'limits'] as const;
export type ClipId = (typeof CLIPS)[number];

export interface Topic { id: string; group: 'Driving' | 'Race weekend' | 'The car' | 'Money' | 'Life'; title: string; text: string[]; clip?: ClipId }

export function topics(): Topic[] {
  const league = config.leagues[config.leagues.length - 1], points = config.points[0].points;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return [
    { id: 'drive', group: 'Driving', title: 'Driving the car', clip: 'drive', text: [
      'W goes forward, S reverses, A and D steer. The arrow keys do the same.',
      'The car hovers, so it slides more than a wheeled car. Ease off and set it up before a corner; full steering with the power on can bring the rear round.'] },
    { id: 'ride', group: 'Driving', title: 'Ride height', clip: 'ride', text: [
      'Space cycles low, mid and high. A change waits half a second, then the emitters travel, so decide early.',
      'Low turns in sharply and accelerates and brakes hardest, but the rear can step out, bumps slow you and ramps slam you. High is very stable and soaks up bumps and landings, but steers late and is slower to accelerate and brake. Mid is the balance.',
      'Rough sections are marked on the map and by yellow boards.',
      'Only your team can change height during a race. Every rival picks one before the start: the letter beside each name in the timing tower (L, M, H) is what they chose.'] },
    { id: 'ai', group: 'Driving', title: 'Handing over to the AI', text: [
      'You and AI driver at the top right of a race swap who is driving, at any moment.',
      'While the AI drives, choose its approach: aggressive, balanced or defensive.'] },
    { id: 'camera', group: 'Driving', title: 'Cameras', text: [
      'Every session starts in Follow Cam, low and close. The button beside Look back switches to Race Cam, raised above the car.',
      'Hold C to look directly behind. The mouse wheel zooms. Hold the left button and drag to swing the camera round the car.'] },
    { id: 'limits', group: 'Driving', title: 'Track limits', clip: 'limits', text: [
      'The painted line is the edge of the racing surface. The paved area beyond it is for mistakes.',
      `Put the whole car beyond the line for more than ${LIMITS.grace} seconds and race control warns you. After ${LIMITS.warnings} warnings, the next one costs ${pct(LIMITS.cut)} of your car's performance for ${LIMITS.secs} seconds.`,
      'Being knocked off or spun does not count.'] },
    { id: 'weekend', group: 'Race weekend', title: 'How a weekend runs', text: [
      'Choose Race weekend in your headquarters to travel to the circuit.',
      'In the trackside garage, make your last changes and confirm for qualifying: one flying lap, no practice. Your time sets your grid place.',
      'Then make changes again and confirm for the race. You can drive either session yourself or watch the AI drive it.',
      'Abandoning a weekend scores nothing, and the season moves on.'] },
    { id: 'points', group: 'Race weekend', title: 'Points and championships', text: [
      `The top ${points.length} score: ${points.join(', ')}.`,
      `A season is ${config.calendar.length} rounds, split into ${config.terms.length} terms.`] },
    { id: 'leagues', group: 'Race weekend', title: 'Promotion and relegation', text: [
      `There are ${config.leagues.length} leagues. You start in the ${league.name}.`,
      `Finish the season in the top ${league.promotion?.eligible ?? 10} to be in the running for promotion. Up to ${league.promotion?.offers ?? 5} places are offered, through the promotion sprints, the crowd's favourite and a wildcard. You may turn an offer down.`,
      'Above the Feeder League, finishing near the bottom can send a team down.'] },
    { id: 'parts', group: 'The car', title: 'Building your car', text: [
      'Choose Configure car in the garage. Every part trades something for something else, and the build report sums up what you have.',
      'Some parts need a higher league. A few are only sold to a manufacturer’s partners.',
      'Engines need cooling: each needs a number of cooling units, and the car has to be able to carry them.'] },
    { id: 'upkeep', group: 'The car', title: 'Maintenance', text: [
      'Set it under Configure car, with the engines.',
      `${UPKEEP.full.name}: no risk. ${UPKEEP.minimum.name}: ${pct(1 - UPKEEP.minimum.cost)} cheaper servicing, but each race an engine may fade or, rarely, fail. ${UPKEEP.none.name}: free, and trouble is likely.`] },
    { id: 'pits', group: 'The car', title: 'Damage and pit stops', clip: 'pit', text: [
      'Hits damage emitters, bodywork, control surfaces and engines. The car diagram above your speed shows what is hurt.',
      'Press B and the car drives itself in at the next entry. You can also steer into the pit lane yourself; a damaged car that does will stop.',
      'The worse the damage, the longer the stop. Your box is the highlighted one.',
      'Repairs cost money, billed with the next running costs. A damaged part costs the share of it that is broken; only a lost part is bought new.'] },
    { id: 'costs', group: 'Money', title: 'Running costs', text: [
      'Emitters, cooling units and engine servicing wear out with every race. The bill, with any repairs, arrives at the end of each term.',
      'Finances shows what the next one will be.'] },
    { id: 'prize', group: 'Money', title: 'Prize money', text: [
      `Every finishing place pays. In the ${league.name} a win is ${money(prizeFor(1, 0))}, fourth ${money(prizeFor(4, 0))} and last ${money(prizeFor(league.capacity, 0))}. Higher leagues pay far more.`,
      'Prize money alone will not run a team. Sponsors are the main income.'] },
    { id: 'sponsors', group: 'Money', title: 'Sponsors', text: [
      'You may carry one major sponsor and several minors. Some pay a big fee and little on top; others a small fee and a lot for winning. Each has a target that earns a bonus.',
      'Each company has a representative. You may make one counter-offer on each offer: they may agree, meet you halfway, stick to their terms or, on richer deals, walk away.',
      'How you drive gets noticed. Clean driving draws tidy firms and rough driving draws showy brands; a company that dislikes your style offers less or not at all.',
      'Stay loyal and a sponsor makes you a Partner: a stronger perk, their paint scheme and, from a parts maker, a part no one else can buy.',
      'Safe deals pay the same however well you are doing, and one safe sponsor on offer always halves engine servicing. Take those and even a team that finishes last can pay its bills.',
      'Only hard hits that you drive into count against you. Brushes and nudges are part of racing in a pack.',
      'Companies that are rivals will not share a car. A parts maker as major supplies parts that must stay on the car, or it does not pay.',
      'Some sponsors offer damage cover, and you pick how when you sign: a limit on every race, or one pool for the whole season. The limit is lost if unused; the pool saves what you do not break for a truly bad day, but it can run out.',
      'A deal lasts the season. A sponsor who likes what it sees may offer an extension near the end.',
      'Leaving a deal early costs an exit fee, and you lose any parts that came with it.'] },
    { id: 'loan', group: 'Money', title: 'Running out of money', text: [
      `If the money runs out, a lender covers you at ${pct(LOAN_INTEREST)} interest and takes ${pct(LOAN_SHARE)} of what comes in until it is repaid. While you owe, full engine service is not allowed.`,
      'If you are in debt and cannot pay an exit fee, the lender adds it to the loan, so you can always swap to safer deals.',
      `The lender helps ${LOAN_LIMIT} times. Run out again without having cleared the debt and the team folds.`] },
    { id: 'home', group: 'Life', title: 'Your home', text: [
      'Go home from your headquarters. WASD walks, Shift walks briskly, E uses what is in front of you and Esc leaves.',
      'Decorate changes the rooms and furniture. Character changes how you look and dress.'] },
  ];
}
