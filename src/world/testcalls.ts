/**
 * Debug only: a call each from the team owner and the lead mechanic, so that several calls can wait at once. They are not the real thing:
 * those two get their own feelings and memories at the home-team stage, and nothing said here changes anything.
 */
import type { Talk } from './talk.ts';

export interface TestCaller { id: 'owner' | 'mechanic' | 'trial'; name: string; role: string }
export const TEST_CALLERS: TestCaller[] = [{ id: 'owner', name: 'The old man', role: 'Team owner · test call' }, { id: 'mechanic', name: 'Your mechanic', role: 'Lead mechanic · test call' }];

/** the call for looking at the trial character's face: its replies walk him through a spread of expressions */
export const TRIAL_CALLER: TestCaller = { id: 'trial', name: 'New face', role: 'Character trial · test call' };
function trialCall(): Talk {
  let step = 0, temp = 0;
  const more = [
    { line: 'So be honest. What do you think of the new look?', emotion: 'smug' as const, choices: [
      { tone: 'Warm' as const, text: 'It suits you. Really.', preview: 'warm' as const }, { tone: 'Joking' as const, text: 'You finally grew a face.', preview: 'amused' as const },
      { tone: 'Blunt' as const, text: 'I preferred the old one.', preview: 'hurt' as const }, { tone: 'Cocky' as const, text: 'Still not as good as mine.', preview: 'skeptical' as const }] },
    { line: 'One more. I’m taking your seat next season.', emotion: 'skeptical' as const, choices: [
      { tone: 'Cocky' as const, text: 'You couldn’t keep it warm.', preview: 'furious' as const }, { tone: 'Joking' as const, text: 'Take it. The spring’s broken.', preview: 'amused' as const },
      { tone: 'Cold' as const, text: 'Hang up.', preview: 'surprised' as const }] },
  ];
  const after = [['warm', 'amused', 'hurt', 'skeptical'], ['furious', 'amused', 'surprised']] as const;
  const said = [['Huh. Thank you. I mean it.', 'Ha! About time, right?', 'Oh. Right. Good to know.', 'Keep telling yourself that.'], ['Say that again. Go on.', 'You are unbelievable.', 'Wait, what?']];
  return {
    vibe: () => temp, first: more[0],
    pick(i) {
      const at = step++, emotion = after[at][i];
      temp += emotion === 'warm' || emotion === 'amused' ? 1.2 : -1.2;
      return { back: said[at][i], emotion, next: at === 0 ? more[1] : null, end: at === 0 ? null : { status: 'Call ended.' } };
    },
  };
}

export function testCall(id: TestCaller['id']): Talk {
  if (id === 'trial') return trialCall();
  let step = 0, temp = id === 'owner' ? 0.5 : -1.5;
  if (id === 'owner') return {
    vibe: () => temp,
    first: { line: 'Still awake? Good. I’ve been looking at your sectors, and I’ve got opinions.', emotion: 'skeptical', choices: [
      { tone: 'Warm', text: 'I’d like to hear them.', preview: 'warm' }, { tone: 'Joking', text: 'Only opinions? I was braced for a lecture.', preview: 'amused' }, { tone: 'Blunt', text: 'Can it wait? I’m shattered.', preview: 'hurt' }] },
    pick(i) {
      temp += [1.2, 0.6, -1][i];
      const back = ['Sit down, then. You’re quick. You’re also greedy on the way in, same as I was.', 'Ha! The lecture’s at eight. Bring tea.', 'Aye. Course it can. Get your head down.'][i];
      return { back, emotion: (['warm', 'amused', 'hurt'] as const)[i], next: null, end: { status: 'Call ended.' } };
    },
  };
  return {
    vibe: () => temp,
    first: { line: 'Who taught you to treat a floor like that? Because it wasn’t me.', emotion: 'angry', choices: [
      { tone: 'Sorry', text: 'Sorry. I got carried away.', preview: 'softening' }, { tone: 'Cocky', text: 'It’s still attached, isn’t it?', preview: 'furious' }, { tone: 'Joking', text: 'The kerb started it.', preview: 'amused' }] },
    pick(i) {
      if (step++ === 0) {
        temp += [1.6, -1, 1][i];
        const back = ['…Alright. I can fix carried away. I can’t fix not caring.', 'Attached. ATTACHED. With one bolt.', 'Don’t make me laugh, I’m holding a grinder.'][i];
        return { back, emotion: (['softening', 'furious', 'amused'] as const)[i], end: null, next: { line: 'Are you coming down to help, or am I doing this on my own again?', emotion: temp < -1.5 ? 'angry' : 'neutral', choices: [
          { tone: 'Warm', text: 'On my way. I’ll bring food.', preview: 'warm' }, { tone: 'Cold', text: 'That’s what you’re paid for.', preview: 'hurt' }] } };
      }
      temp += [1, -1.5][i];
      return { back: ['Good answer. Chips. Not the soggy ones.', 'Right. Lovely. I’ll remember that one.'][i], emotion: (['warm', 'hurt'] as const)[i], next: null, end: { status: 'Call ended.' } };
    },
  };
}
