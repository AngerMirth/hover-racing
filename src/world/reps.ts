/**
 * The people you deal with: one representative for each sponsoring company, with a face, a temper and a way of talking.
 * The words are a first draft. `temper` also decides how a counter-offer goes down (world/sponsors.ts).
 */
import type { CompanyId } from './sponsors.ts';
import type { AvatarLook, BeardStyle, HairStyle } from '../art/people.ts';

export type Temper = 'easy' | 'firm' | 'hard';
export const TEMPERS: Record<Temper, string> = { easy: 'Easy to deal with', firm: 'Knows the price of things', hard: 'Drives a hard bargain' };
export interface Rep {
  name: string; temper: Temper; /** top, outer, trousers, shoes */ wear: [string, string, string, string]; look: Pick<AvatarLook, 'body' | 'build' | 'hair' | 'hairColour' | 'beard' | 'skin' | 'suit' | 'suitD'>;
  /** making the offer; agreeing to a counter; meeting halfway; holding firm; walking out; a word to a Partner */
  pitch: string; yes: string; half: string; held: string; walk: string; partner: string;
}
const look = (body: 'male' | 'female', build: 'slight' | 'average' | 'sturdy', hair: HairStyle, hairColour: string, beard: BeardStyle, skin: string, suit: string, suitD: string): Rep['look'] => ({ body, build, hair, hairColour, beard, skin, suit, suitD });
const W: Record<CompanyId, [string, string, string, string]> = {
  okabe: ['shirt-short.white', 'team-jacket.white', 'chinos.graphite', 'sneaker.white'],
  brannoch: ['flannel.rust', '', 'jeans.denim', 'boot.brown'],
  halberd: ['polo.charcoal', 'bomber.black', 'cargo.graphite', 'boot.black'],
  aurelle: ['dress-shirt.white', 'waistcoat.tan', 'slacks.cream', 'loafer.brown'],
  voltaic: ['tee-v.purple', 'leather.black', 'jeans-slim.black', 'boot.black'],
  strake: ['turtle.charcoal', 'blazer.teal', 'slacks.graphite', 'chelsea.black'],
  vesper: ['mandarin.burgundy', 'suit-jacket.black', 'slacks.black', 'chelsea.black'],
  ferrow: ['tee-logo.olive', 'denim-jacket.denim', 'jeans.denim', 'sneaker.white'],
  ferro: ['blouse.cream', 'blazer.navy', 'slacks.navy', 'loafer.black'],
  skyline: ['oxford.sky', 'suit-jacket.navy', 'slacks.navy', 'oxford-shoe.black'],
  prism: ['tee.white', 'blazer.purple', 'jeans-slim.black', 'sneaker.white'],
  nightingale: ['dress-shirt.white', 'pinstripe-jacket.navy', 'slacks-pin.navy', 'oxford-shoe.black'],
  riot: ['tee-big.red', 'bomber.pink', 'jeans-wide.black', 'sneaker-hi.white'],
  bramble: ['blouse-bow.mint', 'blazer.forest', 'slacks.charcoal', 'loafer.black'],
  zenko: ['henley.red', '', 'chinos.charcoal', 'canvas.black'],
  lumen: ['shirt-pin.white', 'blazer.navy', 'chinos.grey', 'chelsea.black'],
  harbour: ['polo-long.orange', 'gilet.navy', 'cargo.navy', 'boot.black'],
  copperpot: ['sweater.cream', 'cardigan.rust', 'jeans.denim', 'boot.brown'],
};
const rep = (id: CompanyId, name: string, temper: Temper, l: Rep['look'], pitch: string, yes: string, half: string, held: string, walk: string, partner: string): Rep => ({ name, temper, wear: W[id], look: l, pitch, yes, half, held, walk, partner });

export const REPS: Record<CompanyId, Rep> = {
  okabe: rep('okabe', 'Hana Okabe', 'easy', look('female', 'slight', 'bob', '#17141a', 'none', '#e8b890', '#cfd6de', '#8d97a3'),
    'We like drivers who bring it home. Nothing fancier than that.', 'That is reasonable. Agreed.', 'Let us split it and both sleep well.', 'This is the fair figure. I will leave it there.', 'I think we are not right for each other. Good luck.', 'You feel like part of the workshop now. My father says so too.'),
  brannoch: rep('brannoch', 'Mick Brannoch', 'easy', look('male', 'sturdy', 'crop', '#7a3a22', 'short', '#e8b890', '#8a5a34', '#5a3a22'),
    'Money is tight both sides of the table, eh? Here is what I have got.', 'Go on then. You have talked me round.', 'Meet you in the middle and I will buy the tea.', 'That is the lot, pal. No more in the tin.', 'Nah. I have got bills too. See you.', 'You are one of ours. Anything in the yard, you only ask.'),
  halberd: rep('halberd', 'Greta Voss', 'firm', look('female', 'sturdy', 'crop', '#b9bcc6', 'none', '#f3d3b8', '#2b2c33', '#17181d'),
    'Hit what you must. Finish what you start. We pay for both.', 'Agreed. Do not make me regret it.', 'Half. That is the offer now.', 'No. The figure holds.', 'Then we are done. We do not haggle with tourists.', 'Halberd does not forget who carried its name. Neither do I.'),
  aurelle: rep('aurelle', 'Lucien Aurelle', 'hard', look('male', 'slight', 'side', '#3a2a1c', 'goatee', '#e2b48f', '#e8e0cc', '#b8973f'),
    'Our name goes only on cars that stay beautiful. Can yours?', 'Very well. An exception, and we do not make many.', 'I can stretch half as far. Consider it a compliment.', 'The terms are as elegant as they are going to be.', 'How disappointing. We will find someone with patience.', 'You have taste, and you have kept our name clean. Welcome, properly.'),
  voltaic: rep('voltaic', 'Kit Sparrow', 'firm', look('female', 'slight', 'mohawk', '#7a4aa0', 'none', '#c68a62', '#5b2d8f', '#361b57'),
    'One big lap on a Saturday and everybody knows you. Want in?', 'Yes! I love the nerve. Done.', 'Ooh, half. Half I can sell upstairs.', 'That is as hot as it runs.', 'Buzzkill. Offer is off.', 'You are our lap now. We are making posters.'),
  strake: rep('strake', 'Dr. Anil Rao', 'firm', look('male', 'average', 'side', '#17141a', 'stubble', '#9a6a48', '#14575a', '#0c3739'),
    'I have modelled your season. The top ten is where we both profit.', 'The numbers allow it. Agreed.', 'The model supports half of that.', 'I cannot justify more from the data.', 'You are outside tolerance. I withdraw the offer.', 'Your results sit well above my forecast. I have never been so pleased to be wrong.'),
  vesper: rep('vesper', 'Celeste Marr', 'hard', look('female', 'average', 'long', '#7a3a22', 'none', '#e2b48f', '#8e1f27', '#5c141a'),
    'Fastest lap. Not nearly fastest. Are you that driver?', 'Bold. I like bold. Yes.', 'Half, because you asked nicely.', 'Darling, that is the number.', 'I do not chase. Goodbye.', 'Few people ever keep up with us. You did.'),
  ferrow: rep('ferrow', 'Teo Ferrow', 'easy', look('male', 'slight', 'curly', '#3a2a1c', 'none', '#b98a5e', '#4d8f24', '#2f5816'),
    'Attack. Pass people. We will cheer and we will pay.', 'Ha! Yes. You drive like you bargain.', 'Halfway. Shake on it before I think.', 'That is me at full stretch.', 'Too rich for me. Another time.', 'My whole family watches your races. No pressure.'),
  ferro: rep('ferro', 'Margaret Oyelaran', 'firm', look('female', 'average', 'bun', '#17141a', 'none', '#7a5236', '#274f9e', '#183266'),
    'We keep the lights on for a living. A top ten keeps our board happy.', 'Approved. I will put it through.', 'I can authorise half.', 'The budget is the budget.', 'I will have to take this elsewhere.', 'The board asked me to pass on their thanks. That has not happened before.'),
  skyline: rep('skyline', 'Julian Ashby', 'hard', look('male', 'average', 'quiff', '#d8b45a', 'none', '#f3d3b8', '#9fc4dd', '#2f5c86'),
    'Our passengers look up to the front of the grid. Be there.', 'First class it is. Agreed.', 'Business class. Halfway.', 'I am afraid that is our final fare.', 'Then this flight leaves without you.', 'You have been very good for bookings. Very good indeed.'),
  prism: rep('prism', 'Zadie Knox', 'firm', look('female', 'average', 'pony', '#2a9a9a', 'none', '#9a6a48', '#4b2a78', '#2e1a4c'),
    'Overtakes are clips and clips are money. Give me clips.', 'You are good television. Yes.', 'Halfway, and you do an interview.', 'No more money. The offer is still a good one.', 'We have lost the slot. Sorry.', 'People tune in for you now. I have the figures to prove it.'),
  nightingale: rep('nightingale', 'Arthur Penfold', 'easy', look('male', 'sturdy', 'bald', '#b9bcc6', 'moustache', '#e8b890', '#28365c', '#18223c'),
    'We insure things that break. Kindly do not be one of them.', 'A sensible request. Granted.', 'Let us say half, to be prudent.', 'I must stay with the figure in the policy.', 'I am obliged to decline further cover.', 'Not a claim in sight. You have no idea how happy that makes me.'),
  riot: rep('riot', 'Dex Rowe', 'easy', look('male', 'average', 'mohawk', '#e0709a', 'stubble', '#c68a62', '#c01f52', '#7c1435'),
    'We sell noise and bubbles. Rub some paint and we are friends.', 'YES. Crack one open.', 'Half! Half is a party.', 'That is all the fizz I have got.', 'Flat. Totally flat. Laters.', 'You are on the cans! The actual cans!'),
  bramble: rep('bramble', 'Priya Nair', 'firm', look('female', 'slight', 'bun', '#3a2a1c', 'none', '#b98a5e', '#1f4a35', '#122e21'),
    'Finish the race. That is genuinely all we ask.', 'I can make that work.', 'Shall we meet in the middle?', 'I am not able to go above this.', 'I do not think this is a risk the bank can take.', 'We have reviewed your account. You are our favourite customer.'),
  zenko: rep('zenko', 'Kenji Mori', 'easy', look('male', 'sturdy', 'crop', '#17141a', 'none', '#e2b48f', '#c4442f', '#83291b'),
    'Turn up, finish, eat noodles. It is a good life.', 'Sure, sure. Done.', 'Half for you, half for me.', 'This is what the shop can pay.', 'Sorry, friend. Come and eat anyway.', 'We named a bowl after you. It is very spicy.'),
  lumen: rep('lumen', 'Freya Lund', 'firm', look('female', 'average', 'side', '#d8b45a', 'none', '#f3d3b8', '#14324a', '#0b1e2e'),
    'Saturday is when we are on screen. Qualify up front.', 'Signal received. Agreed.', 'I can meet you part way.', 'That is our full range.', 'We are going to drop the call.', 'You have carried our signal all season. Loud and clear.'),
  harbour: rep('harbour', 'Big Sal Adeyemi', 'firm', look('male', 'sturdy', 'bald', '#17141a', 'full', '#55372a', '#c96d12', '#14233b'),
    'Freight pays when it arrives. So do I.', 'Load it up. Agreed.', 'Halfway down the road. Fine.', 'That is the rate for the run.', 'Then somebody else can haul it.', 'Every single delivery. You are a driver after my own heart.'),
  copperpot: rep('copperpot', 'Rosie Bell', 'easy', look('female', 'sturdy', 'curly', '#5a3a24', 'none', '#e8b890', '#a05a34', '#6b3a20'),
    'We are a family firm. Keep it civil and we will look after you.', 'Oh, go on. You are worth it.', 'Shall we say halfway, love?', 'I cannot stretch any further, sorry.', 'I do not care for being pushed. No thank you.', 'There is always a pot on for you. You are family.'),
};
