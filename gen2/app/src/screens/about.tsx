// The pages anyone can read: what InFlite is, what it knows and who can read it, and whether it's working.
import { chatDays } from '@inflite/client';
import { Button, Card, Glyph, Hidden, Label, Line, Links, Prose, Row, Rows, Stack, StateMark, Text, Verdict, Waiting, Welcome } from '@inflite/ui';
import { home } from '../chat/home.ts';
import { online, state } from '../data.ts';
import { notFine, pageAt, spell, statusAt, verdict } from '../parts/known.ts';
import { useNow } from '../parts/now.ts';
import { useStanding } from '../parts/standing.ts';
import { whenName } from '../parts/words.ts';
import type { ScreenProps } from '../router.ts';
declare const INFLITE_VERSION: string; // (put in by tools/build.mjs)
const PAGES = [['about', 'About'], ['privacy', 'Privacy'], ['terms', 'Terms'], ['status', 'Status']] as const;
/** The ways to the others, at the foot of each. */
const Others = ({ but }: { but: string }) => <Text size={2} as="span"><Links items={[...PAGES.filter(([id]) => id !== but), ['contact', 'Get in touch'] as const].map(([id, label]) => ({ label, href: `/${id}` }))} /></Text>;
const Home = () => <Line><Button href="/">{state.value === 'in' ? 'Go to your day' : 'Open InFlite'}</Button></Line>;

/* ---- whether it's working ---- */
// (the status page's own answer, asked of it directly, so that it's right when InFlite can't say anything)
const PAGE = statusAt(location.hostname);
/** An InFlite with no status page, such as one on somebody's own machine, can only say whether it answers. */
const Here = () => <Card title={online.value ? 'InFlite is answering' : 'InFlite can’t be reached from here'}>{online.value ? 'If one part of it isn’t working, that part says so.' : 'Check your connection. What this device already has still works.'}</Card>;
function Now({ page }: { page: string }) {
  const { is, up, looking, again } = useStanding(10e3), { now, zone, today } = useNow(), asking = is === undefined && up;
  const said = verdict({ is: is ?? null, up, reached: online.value }, { now, zone }), it = up && is ? is : null, { incident, works } = it ?? {};
  // (the answer's read out as it comes and as it changes, but not when it was looked at, which is new each minute)
  return <><Hidden live>{asking ? '' : said.title}</Hidden>{asking ? <Waiting label="Looking at how InFlite is" /> : <Verdict state={said.state} title={said.title} detail={said.detail} />}
    {incident && <Card title={incident.title === said.title ? spell(incident.since, { now, zone }) : incident.title} actions={<Button href={pageAt(page, incident.url)}>Every update</Button>}>{incident.title !== said.title && <p>{spell(incident.since, { now, zone })}</p>}{incident.words}</Card>}
    {works && <Card title={works.title}>{whenName({ starts: works.from, ends: works.to }, zone, today)}</Card>}
    {it && notFine(it).length > 0 && <div><Label>What isn’t right</Label><Rows>{notFine(it).map((p) => <Row wrap key={p.id} title={p.name} detail={p.group === 'relies' ? 'Not InFlite’s, but it needs it' : undefined} end={<StateMark state={p.state} />} />)}</Rows></div>}
    {up && !asking && <Line>{!is && <Button onClick={again}>{looking ? 'Looking' : 'Try again'}</Button>}<Button href={pageAt(page)}>The last ninety days</Button></Line>}</>;
}
const pages = {
  about: () => <Welcome title="About InFlite" orb lead="One product for your day, shared with your people." actions={<Home />}><Prose>
    <p>InFlite puts your calendar, reminders, notes, rides, messages, trips and bills in one place, and does the small jobs between them. It’s joined by invitation, and everyone invited gets all of it.</p>
    <p>Anything it changes by itself says why, and can be undone.</p></Prose>
    <Rows><Row lead={<Glyph name="lock" />} title="Privacy" detail="What’s kept, and who can read it" href="/privacy" /><Row lead={<Glyph name="note" />} title="Terms" detail="What’s asked of you, and of InFlite" href="/terms" /><Row lead={<Glyph name="gauge" />} title="Status" detail="Whether it’s all working" href="/status" /></Rows>
    <Text size={2} tone="mut">{`InFlite ${INFLITE_VERSION}`}</Text></Welcome>,
  privacy: () => <Welcome title="Privacy" lead="Everything here is one of three things, and says which." actions={<Home />}><Stack>
    <Card title="Sealed">Only your devices can read it: your chats, what Ask remembers, and your sealed notes. InFlite keeps it locked and hasn’t got the key.</Card>
    <Card title="Private">InFlite reads it to do its job, and shows it to no one else who uses InFlite: your calendar, your mail, your rides, your health readings.</Card>
    <Card title="Shared">People in that space can read it.</Card>
    <Prose>{/* (this is how it is here: in the older Chat photos and files go sooner) */ home.value === 'here' && <><h2>Your chats</h2><p>What’s said in a chat is sealed on your device and opened on theirs. InFlite carries it, and so it can see who’s in a chat, when each message was sent and roughly how big it was, a group’s name and picture, who’s named in a message, and that someone has answered something.</p>
      <p>It can’t see the words, photos or recordings, which mark somebody put on one, what they answered, what you’re still writing, a file’s name, a link, or what kind of thing you shared.</p>
      <p>{`Each message goes ${chatDays} days after it’s sent, for everyone, with its photos, recordings and files. It goes sooner if you delete it, or if the chat’s set to fade. Anything you’ve saved from a chat is yours, and stays.`}</p>
      <p>If you report someone from a chat, whoever runs InFlite sees the messages you tick and your note, and nothing else that was said. That’s kept for 30 days after it’s been dealt with, and never for more than 90.</p></>}
      <h2>What leaves InFlite</h2><p>The weather needs to know which place to look up, so the services it comes from are told that and not who asked.</p>
      <p>Your device fetches maps for itself, and the rain and wind drawn on them. The services they come from are told which part of the map to draw, but not your name, and they see your device’s internet address, as any website you visit does. So does whoever sent you a letter, if you show the pictures in it, and Hugging Face, if you download what Ask runs on.</p>
      <p>A service you connect yourself is told what you agree to when you connect it, and stops being told when you disconnect it.</p>
      <p>Share prices, charts and company news come from a service that’s told which company or fund to look up, or what was typed to find one. It isn’t told who asked, or how much anyone has.</p>
      <h2>If you keep files in Google Drive</h2><p>InFlite sees only the files it puts there itself, the folder they’re in, your Google address, and how much room your Drive has. It can’t see anything else in your Drive. It uses that to keep your files, to open them for you and for the people and apps you let see them, and to show you how full your Drive is. None of it is sold, used for adverts, or used to train AI.</p>
      <p>You can disconnect it in Settings whenever you like. InFlite then gives up its way in, and nothing in your Drive is deleted. What it does with what Google tells it follows the Google API Services User Data Policy, including its Limited Use requirements.</p>
      <h2>Apple Health, and the iPhone app</h2><p>InFlite only reads from Apple Health if you say so, and your iPhone asks about each thing. It reads your sleep, your heart rate, how much that varies, and your workouts. They go to your own account, for Fitness, and some are kept on your iPhone. Nobody else who uses InFlite sees them, unless you share a workout or let an app or an assistant read them. None of it is sold or used for adverts, and InFlite never writes to Health.</p>
      <p>To stop it, disconnect Apple Health in Settings, under Connections. You choose then whether what it brought is kept or deleted. What it sends of your heart through the day can be taken away by itself, in Fitness, under Heart.</p>
      <p>The app keeps your days, People, Fitness and Library’s front page on your iPhone, so they open at once. Of Library, that’s only the names of notes, lists and files, and the day a file came. Those pages can’t be read while it’s locked, aren’t backed up, and go when you sign out. It also keeps your day for its widgets, and names of your things for the iPhone’s own search. Those go when you sign out too.</p>
      <h2>What whoever runs InFlite can see</h2><p>The person who runs InFlite can see your name, your email address, when you joined and were last here, how many devices and apps you use it with, how much room you use and how many ways back in you have. They can also see who you’ve invited and the name you gave them, whether you use Mail, with its InFlite address and how many mailboxes you’ve connected, and what of yours is still in the older InFlite. People and access never shows them anything else you’ve put in. Your chats, sealed notes and what Ask remembers can’t be read by anyone but you. The rest is kept private, but not locked against whoever runs InFlite.</p><p>If you report a problem or <a href="/contact">get in touch</a>, they see what you wrote and who it’s from. What’s sent from that page is kept for up to a year.</p>
      <h2>What it doesn’t do</h2><p>There are no adverts and nothing follows you around. Nothing is sold.</p>
      <h2>What you can do</h2><p>In Settings you can take a copy of everything InFlite holds about you, see and end anything that can get in, and delete your account.</p>
      <h2>If you delete your account</h2><p>It’s deleted fourteen days after you ask, and until then you can keep it. Then everything in it goes, and can’t be brought back. What’s been added to spaces you share stays for the people in them, without your name on what you did there. Mail you’ve sent is still with whoever it went to.</p><p>Whoever runs InFlite can remove your account too. It goes fourteen days later, and only they can keep it.</p>
      <h2>If you report something</h2><p>What you write goes to the person who runs InFlite, with your name, the kind of device you’re on and, unless you say not to, which page it was, the version of InFlite and what broke. You’re shown all of it first. Email addresses, phone numbers and keys are taken out. Someone you report isn’t told. A report is kept for a year after it’s been dealt with, and without your name if you’ve left.</p></Prose><Others but="privacy" /></Stack></Welcome>,
  terms: () => <Welcome title="Terms" lead="InFlite is by invitation, and it’s free." actions={<Home />}><Prose>
    <p>Your account is yours: don’t let someone else use it, and tell the person who invited you if you think someone has. What you put in stays yours.</p>
    <p>Don’t use InFlite to harm anyone, to break the law, or to get at things that aren’t yours. An account that does can be ended.</p>
    <p>Weather, routes and leaving times are the best InFlite can work out, and they can be wrong. Check for yourself before you rely on one for your safety.</p>
    <p>InFlite can stop or change. If it’s going to close, you’ll be told in time to take a copy of what’s yours.</p></Prose><Others but="terms" /></Welcome>,
  status: () => <Welcome title="Status" actions={<Home />}><Stack>{PAGE ? <Now page={PAGE} /> : <Here />}<Others but="status" /></Stack></Welcome>,
};
export default function About({ params }: ScreenProps) { const Page = pages[params.page as keyof typeof pages] ?? pages.about; return <Page />; }
