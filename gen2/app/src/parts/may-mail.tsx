// Whether Mail is theirs to use. The owner always has it, a guest never, and anyone else once the owner turns it on: until
// it's known that they have, nothing of Mail is shown to them. The server asks for itself, whatever's shown here.
import { Empty } from '@inflite/ui';
import { answer, failed, me, useRoute, type Read } from '../data.ts';
import type { AnswerOf } from '@inflite/contract';

/** (a server from before anyone had to be let in doesn't know the question, and everyone but a guest had it then) */
const before = (e: { code: string } | null | undefined) => e?.code === 'not_found';
/** `may` is undefined while it isn't known, and `of` is what was asked, for a page that has to say so. */
export function useMailAccess(): { may: boolean | undefined; of: Read<AnswerOf<'mail.access'>> } {
  const role = me.value?.role, of = useRoute('mail.access', role === 'member' ? {} : null, { fresh: 60e3 });
  return { may: role === 'owner' ? true : role !== 'member' ? false : before(of.error) ? true : of.data?.on, of };
}
export const useMayMail = (): boolean => useMailAccess().may === true;
/** The same, for what isn't on the screen. */
export async function mayMail(): Promise<boolean> {
  const role = me.peek()?.role; if (role !== 'member') return role === 'owner'; try { return (await answer('mail.access', {})).data.on; } catch (e) { return before(failed(e)); }
}
export const NO_MAIL = 'You don’t have Mail here. The owner of this InFlite can turn it on for you.';
/** Where a link into Mail comes to, for someone who hasn't got it. */
export const NoMail = () => <Empty title="You don’t have Mail here">The owner of this InFlite can turn it on for you. If you’ve had Mail here before, everything in it is kept.</Empty>;
