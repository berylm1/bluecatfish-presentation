'use client';

import type React from 'react';
import { t, type UiString } from '@/lib/uiText';

/** A line with its {values} in bold (the end screen's achievements), in the lesson's language */
export const tb = (s: UiString, vars: Record<string, string | number>): React.ReactNode =>
  t(s).split(/(\{\w+\})/).map((part, i) => { const k = part.match(/^\{(\w+)\}$/)?.[1]; return k && k in vars ? <b key={i}>{vars[k]}</b> : part; });
