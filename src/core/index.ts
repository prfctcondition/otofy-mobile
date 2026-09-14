import { IOtofyService } from './IOtofyService';
import { RealOtofyService } from './realOtofyService';

export const otofyCore: IOtofyService = new RealOtofyService();
export * from './types';
export * from './IOtofyService';
export * from './mockOtofyService';
export * from './realOtofyService';
