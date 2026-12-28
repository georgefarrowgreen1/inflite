// What to say to Shortcuts on an iPhone, which since iOS 27 makes a shortcut from a description of one. The names of what's sent are word for word what's read at the
// other end (connectors/apple-health.ts), and it's kept short: it's read by a person first.
// Nothing goes through the readings one by one: a day of a heart is hundreds, and an iPhone takes many minutes over them.
export const healthPrompt = (to: string, key: string): string => `Make a shortcut called “Heart to InFlite”. It never asks or shows me anything.

1. Do this for each of Heart Rate, Heart Rate Variability, Resting Heart Rate and Sleep:
Find Health Samples of that type from the last 1 day, latest first, limit 1000.
Get the Value of all those Health Samples in one go, and Combine Text with New Lines.
Get the Start Date of all those same Health Samples in one go, and Combine Text with New Lines. For Sleep, do the End Date too. Leave the dates as they are.
Never use Repeat, List or Format Date: they’re too slow.

2. Get Contents of URL
${to}
Method: POST
Header: Authorization: ${key}
Request Body: JSON, with these text fields, each its own Combined Text:
heart, heart_at
hrv, hrv_at
rhr, rhr_at
sleep, sleep_at, sleep_to
(_at is the Start Date and _to is the End Date)`;
