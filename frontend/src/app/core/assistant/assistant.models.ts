import type { LonLat, MobilityOverrides, Place, RouteResult } from '../routing/routing.models';

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface NearbyPlace {
  title: string;
  address: string | null;
  lon: number;
  lat: number;
  distanceM: number;
  details: string | null;
}

export type AssistantReply =
  | { kind: 'question'; text: string }
  | { kind: 'places'; layer: 'aseos' | 'aparcamiento-pmr'; layerName: string; near: Place; places: NearbyPlace[] }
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
