import { analyzeMessage, checkMessage } from '../src';
import type { PiiType } from '../src';

export const piiTypes = (text: string): PiiType[] => [...new Set(analyzeMessage(text).pii.map((h) => h.type))];

export const hasPii = (text: string, type?: PiiType): boolean => {
  const types = piiTypes(text);
  return type ? types.includes(type) : types.length > 0;
};

export const categories = (text: string) => analyzeMessage(text).categories;

export const warnings = (text: string) => analyzeMessage(text).softWarnings;

export const normal = (text: string) => checkMessage(text, { strict: false });

export const strict = (text: string) => checkMessage(text, { strict: true });
