// Whether Mail is theirs to use (./mail-access.ts), and what's shown to someone it isn't.
import { Empty } from '@inflite/ui';

export { mayMail, useMailAccess, useMayMail } from './mail-access.ts'; export { NO_MAIL } from './no-mail.ts';
/** Where a link into Mail comes to, for someone who hasn't got it. */
export const NoMail = () => <Empty title="You don’t have Mail here">The owner of this InFlite can turn it on for you. If you’ve had Mail here before, everything in it is kept.</Empty>;
