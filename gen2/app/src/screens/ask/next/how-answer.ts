// An answer to a question that's on one of the pages about how they are, in words of their own: "Yes I have", "A bit", "No I haven't". The model's asked which of the page's two buttons it is, with the question in hand. The buttons themselves, and a plain yes or no, never come here. READING's.
import type { Field } from '../mind/types.ts';
import type { Asks } from './whole-types.ts';

export const ANSWERED = 'Somebody was asked something, and has answered in their own words. Say which of the two ways they mean. neither: they’ve said something else, or it can’t be told. Never guess.';
/** (its first field has to go on being called `answer`: app/test/mind-rig.ts tells it by that) */
export const answerShape = (ways: readonly [string, string]): readonly Field[] => [{ name: 'answer', is: 'choice', of: [...ways, 'neither'], about: 'what they mean' }];
/** `words`: more than that is never only an answer. */
export const ANSWER = { most: 16, words: 8 } as const;
/** Which of the two it is. Null: neither, or it couldn't be told, and it's taken as anything else they say is. */
export async function whichWay(o: { question: string; ways: readonly [string, string]; said: string; asks: Asks }): Promise<string | null> {
  const said = o.said.replace(/\s+/g, ' ').trim(), n = said ? said.split(' ').length : 0; if (!n || n > ANSWER.words || said.includes('?')) return null;
  const got = await o.asks({ instructions: ANSWERED, text: `THEY WERE ASKED\n${o.question.replace(/\s+/g, ' ').trim()}\n\nTHEY SAY\n“${said.replace(/[“”"]/g, '’')}”`, shape: answerShape(o.ways), most: ANSWER.most }).catch(() => null); return o.ways.find((w) => w === got?.['answer']) ?? null;
}
