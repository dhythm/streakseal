import type { DashboardData, Report } from '../lib/types';
export type Action = (
  path: string,
  data: unknown,
  message: string,
  completed?: () => void,
) => Promise<void>;
export interface Preview {
  sequence: number;
  request?: DashboardData['requests'][number];
}
export interface PrizeDisplay {
  name: string;
  rolling?: boolean;
}
export interface ReviewState {
  report?: Report;
  error?: boolean;
}
