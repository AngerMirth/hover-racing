import { rng, shuffle } from './rng.ts';
/** PLACEHOLDER names, generated so the world has enough distinct people and teams. Replace with the user's real names when they exist. */
const TEAM_A = ['Aether', 'Brightwater', 'Calder', 'Dunmere', 'Eskarra', 'Fenwick', 'Garrick', 'Hollin', 'Ironvale', 'Jessamy', 'Lowrie', 'Marrow', 'Northgate', 'Orrin', 'Pellam', 'Quarry', 'Redfern', 'Saltmarsh', 'Thornby', 'Umber', 'Valemont', 'Westlake', 'Yarrow', 'Zephra', 'Ashgrove', 'Blackmoor', 'Corran', 'Dovecote', 'Elmstead', 'Fairhaven', 'Gantry', 'Harrow', 'Indigo', 'Juniper', 'Kingsway', 'Larkspur'];
const TEAM_B = ['Racing', 'Motorsport', 'Works', 'Hover Team', 'Competition', 'Dynamics', 'Engineering', 'Racing Club', 'Sport', 'Autosport', 'Performance', 'Aerosystems', 'Technologies', 'Collective'];
const FIRST = ['Ines', 'Kofi', 'Mara', 'Teodor', 'Yuki', 'Rafa', 'Delia', 'Oskar', 'Priya', 'Benno', 'Lucia', 'Anders', 'Naomi', 'Cass', 'Viktor', 'Soraya', 'Hale', 'Mirela', 'Jun', 'Amara', 'Bastien', 'Callum', 'Dara', 'Emil', 'Farah', 'Gideon', 'Hana', 'Ilya', 'Jonas', 'Keiko', 'Leon', 'Maya', 'Niko', 'Odile', 'Pavel', 'Quinn', 'Rosa', 'Sven', 'Tariq', 'Uma', 'Vera', 'Wren', 'Xavi', 'Yara', 'Zane', 'Alba', 'Bruno', 'Cleo', 'Dmitri', 'Elke', 'Finn', 'Greta', 'Hugo', 'Isla', 'Jori', 'Kalani', 'Lior', 'Mateo', 'Nadia', 'Otis'];
const LAST = ['Okafor', 'Brandt', 'Valdez', 'Nakamura', 'Ferreira', 'Holm', 'Duarte', 'Sato', 'Lindqvist', 'Mbeki', 'Rosen', 'Quill', 'Arden', 'Voss', 'Kerr', 'Novak', 'Sims', 'Tanaka', 'Wray', 'Abara', 'Bellamy', 'Castell', 'Dunne', 'Eriksen', 'Fontaine', 'Gallo', 'Haddad', 'Iyer', 'Jansen', 'Kowal', 'Laurent', 'Moreau', 'Nwosu', 'Ortega', 'Petrov', 'Quast', 'Reyes', 'Silva', 'Torres', 'Ueda', 'Varga', 'Weiss', 'Xu', 'Yilmaz', 'Zhou', 'Ahlberg', 'Bosch', 'Calloway', 'Delmar', 'Esposito', 'Fischer', 'Grayson', 'Hartley', 'Ibarra', 'Jovanovic', 'Kessler', 'Lindahl', 'Marchetti', 'Nilsson', 'Oyelaran'];
/** Hands out names without repeats (the pools hold 504 teams and 3,720 people). */
export function namer(seed: number) {
  const r = rng(seed, 'names');
  const teams = shuffle(TEAM_A.flatMap((a) => TEAM_B.map((b) => `${a} ${b}`)), r), people = shuffle(FIRST.flatMap((f) => LAST.map((l) => `${f} ${l}`)), r);
  let t = 0, p = 0;
  return { team: () => teams[t++] ?? `Team ${t}`, driver: () => people[p++] ?? `Driver ${p}` };
}
