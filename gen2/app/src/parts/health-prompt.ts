// What to say to Shortcuts on an iPhone, which since iOS 27 makes a shortcut from a description of one. It names each action as Shortcuts does, and says what's sent
// word for word, as that's what's read at the other end (connectors/apple-health.ts).
const GET = [['heart', 'Heart Rate', '1 day'], ['hrv', 'Heart Rate Variability', '1 day'], ['rhr', 'Resting Heart Rate', '7 days'], ['sleep', 'Sleep', '1 day']] as const;
export const healthPrompt = (to: string, key: string): string => `Make a shortcut called “Heart to InFlite”. It reads my Health data and sends it to a web address. It must not ask me anything or show anything.

${GET.map(([is, type, long], i) => `${i + 1}. Find Health Samples where Type is ${type} and Start Date is in the last ${long}, sorted by Start Date, latest first${is === 'heart' ? ', limit 2000' : ''}. From them get the Value of every sample as “${is}”, the Start Date of every sample as “${is}_at”${is === 'sleep' ? ', and the End Date of every sample as “sleep_to”' : ''}.`).join('\n')}
5. Write every date as ISO 8601 with its time.
6. Get Contents of URL:
URL: ${to}
Method: POST
Header: Authorization = ${key}
Request Body: JSON, with these text fields, each holding its whole list with one item on each line: ${GET.flatMap(([is]) => [is, `${is}_at`, ...(is === 'sleep' ? ['sleep_to'] : [])]).join(', ')}`;
