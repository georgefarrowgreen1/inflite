// What to say to Shortcuts on an iPhone, which since iOS 27 makes a shortcut from a description of one. The names of what's sent are word for word what's read at the
// other end (connectors/apple-health.ts), and it's kept short: it's read by a person first.
export const healthPrompt = (to: string, key: string): string => `Make a shortcut called “Heart to InFlite”. It never asks or shows me anything.

1. Do this for each of Heart Rate, Heart Rate Variability, Resting Heart Rate and Sleep:
Find Health Samples of that type from the last 1 day, latest first, limit 2000.
Repeat with each one. Inside, use one Text action with its Start Date, then |, then its Value. For Sleep: Start Date | End Date | Value. Write dates as ISO 8601 with Include Time on.
After End Repeat, use Combine Text on Repeat Results with New Lines.
Don’t use List actions.

2. Get Contents of URL
${to}
Method: POST
Header: Authorization: ${key}
Request Body: JSON, with four text fields, each the Combined Text of its own type:
heart, hrv, rhr, sleep`;
