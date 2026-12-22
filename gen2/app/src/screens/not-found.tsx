import { Button, Empty, Stack, Title } from '@inflite/ui';
export default function NotFound() { return <Stack><Title title="Nothing here" /><Empty title="There’s nothing at that address" action={<Button href="/">Go to your day</Button>}>It may have been removed, or the link may be wrong.</Empty></Stack>; }
