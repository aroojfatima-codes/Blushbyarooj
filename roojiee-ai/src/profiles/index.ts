import type { Env } from '../config/env';
import type { Profile } from '../config/profile';
import { demoProfile } from './demo';
import { storeProfile } from './store';

export const loadProfile = (env: Env): Profile => (env.PROFILE === 'store' ? storeProfile(env) : demoProfile(env));
