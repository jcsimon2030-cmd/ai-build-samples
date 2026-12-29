// node 1-worn-answer-checker/demo.ts
import { answerProblem } from './src/check.ts';
import { answerProblemBefore } from './src/check-before.ts';
import { makeTurn, sentences, type Piece } from './src/closet.ts';
import type { Answer } from './src/contract.ts';

const closet: Piece[] = Array.from({ length: 1200 }, (_, i) => ({ id: `tee-${i}`, name: `Tee ${i}`, category: 'top', standing: 'ready' }));
closet.push({ id: 'boots', name: 'Brown boots', category: 'footwear', standing: 'ready' });

const { turn } = makeTurn(closet, 'gaps');
const say = (gaps: Answer['gaps']): Answer => ({ kind: 'gap', outfit: [], reasons: [], gaps, tips: [], ask: null });
const show = (answer: Answer, problem: string | null) => problem ? `blocked (${problem})` : `shown: "${sentences(answer, turn).join(' ')}"`;

console.log(`The closet, counted by code: ${turn.facts.ready.top} tops, ${turn.facts.ready.footwear} pair of shoes, ${turn.facts.ready.bottom} bottoms.\n`);
for (const [label, answer] of [['A made-up answer says tops are thin', say(['top'])], ['A made-up answer says bottoms are thin', say(['bottom'])]] as const) {
  console.log(label);
  console.log(`  before the review: ${show(answer, answerProblemBefore(answer, turn))}`);
  console.log(`  after the review:  ${show(answer, answerProblem(answer, turn))}\n`);
}
