// What a letter asks of whoever's reading it, and a signature as it will go.
import { useState } from 'preact/hooks';
import { Asks, Button, Letter, LetterHead, Signed, Stack } from '../src/index.ts';
import type { Views } from './all.ts';

const zara = <LetterHead id="zara" name="Zara Lane" address="hello@lane.example" to="To you" time="09:12" dateTime="2026-12-21T09:12:00Z" />, long = 'proofs-for-the-spring-catalogue-second-round@a-very-long-name-for-a-printing-company.example';
const Signing = ({ words }: { words: string }) => { const [on, set] = useState(true); return on ? <Signed action={<Button kind="plain" onClick={() => set(false)}>Leave it off</Button>}>{words}</Signed> : <Button kind="plain" onClick={() => set(true)}>Put your signature back</Button>; };
export const views: Views = {
  'asks pictures': () => <Letter>{zara}<Asks actions={<><Button>Show pictures</Button><Button kind="plain">Always from Zara</Button></>}>Pictures are off. Loading them can tell the sender you’ve opened it.</Asks></Letter>,
  'asks pictures, not sure who': () => <Letter>{zara}<Asks actions={<Button>Show pictures</Button>}>Pictures are off. Loading them can tell the sender you’ve opened it.</Asks></Letter>,
  'asks unsubscribe': () => <Letter>{zara}<Asks actions={<Button>Unsubscribe</Button>}>You haven’t opened their last 9.</Asks></Letter>,
  'asks doubt': () => <Letter>{zara}<Asks warn>InFlite couldn’t prove this came from help@bank.example. Don’t open its links or pay anything until you’ve checked with them another way.</Asks></Letter>,
  'asks long': () => <Letter>{zara}<Asks actions={<><Button>Show pictures</Button><Button kind="plain">Always from {long}</Button></>}>InFlite can’t be sure this is from {long}.</Asks></Letter>,
  'signed': () => <Stack><Signing words={'Ada Marsh\nMarsh and Lane'} /></Stack>,
  'signed one line': () => <Signed>Ada</Signed>,
  'signed long': () => <Signing words={`Ada Marsh, who looks after the catalogue and everything that goes with it\n${long}\n\nhttps://marsh.example/a/very/long/address/that/has/nowhere/to/break`} />,
};
