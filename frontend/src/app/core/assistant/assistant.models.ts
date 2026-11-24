import type { LonLat, MobilityOverrides, Place, RouteResult } from '../routing/routing.models';

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export type AssistantReply =
  | { kind: 'question'; text: string }
  | {
      kind: 'route';
      from: Place;
      to: Place;
      profile: string;
      overrides: MobilityOverrides;
      route: RouteResult;
      explanation: string | null;
    };

export interface AssistantRequest {
  message: string;
  history: ChatTurn[];
  here?: LonLat;
  profileSlug?: string;
}
