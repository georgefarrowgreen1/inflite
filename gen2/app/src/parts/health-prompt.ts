// What to say to Shortcuts on an iPhone, which since iOS 27 makes a shortcut from a description of one. The names of what's sent are word for word what's read at the
// other end (connectors/apple-health.ts), and it's kept short: it's read by a person first.
export const healthPrompt = (to: string, key: string): string => `Make a shortcut called “Heart to InFlite”. It never asks or shows me anything.

1. Find my Health samples from the last 24 hours, latest first: Heart Rate (up to 2000), Heart Rate Variability, Resting Heart Rate and Sleep.

2. From each, make a list of the values and a list of the start dates, one on each line. Write dates as ISO 8601 with the time. For Sleep, list the end dates too.

3. Get Contents of URL
${to}
Method: POST
Header: Authorization: ${key}
Request Body: JSON, with these as text:
heart, heart_at
hrv, hrv_at
rhr, rhr_at
sleep, sleep_at, sleep_to
(_at is the start dates and _to is the end dates)`;
