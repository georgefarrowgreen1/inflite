// Telling whoever runs InFlite that something went wrong, or about a person. Opened from a screen that broke, from Settings, and from someone's page.
import type { ComponentType } from 'preact';

export type Reported = { kind: 'problem'; /** what broke, when a screen did */ broke?: string } | { kind: 'person'; account: string; name: string; /** where they know them from */ space?: string };
export type ReportSheet = ComponentType<{ of: Reported; onClose: () => void }>;
const Report: ReportSheet | null = null;
export default Report;
