export type ElectionYear = 2003 | 2005 | 2009 | 2013 | 2018 | 2022 | 2026;
export type ElectionYearStr = '2003' | '2005' | '2009' | '2013' | '2018' | '2022' | '2026';
export const ELECTION_YEARS: ElectionYear[] = [2026, 2022, 2018, 2013, 2009, 2005, 2003];

export type PartyCode =
  | 'CTP'
  | 'UBP'
  | 'TDP'
  | 'YDP'
  | 'DP'
  | 'HP'
  | 'TAM PARTİ'
  | 'BY'
  | 'BKP'
  | 'TKP-YG'
  | 'TKP'
  | 'MDP'
  | 'ÖRP'
  | 'HİS'
  | 'BDH'
  | 'MBP'
  | 'ÇABP'
  | 'KAP'
  | 'YP'
  | 'MAP'
  | 'BAGIMSIZ';

export type DistrictName =
  | 'Lefkoşa'
  | 'Gazimağusa'
  | 'Girne'
  | 'İskele'
  | 'Güzelyurt'
  | 'Lefke';

export interface PartyMeta {
  code: PartyCode;
  fullName: string;
  color: string;
  slug: string;
  logo: string;
  votes2026: number;
  muhur2026: number;
  share2026: number;
  seats2026: number;
  passedThreshold: boolean;
  history: Record<ElectionYearStr, number | null>;
  share2013VoterEq: number | null;
  delta22_26: number | null;
  delta13_26: number | null;
}

export interface HistoricalMacro {
  year: number;
  date: string;
  system: string;
  sandik: number;
  registered: number;
  cast: number;
  turnout: number;
  validBallots: number;
  invalidBallots: number;
  invalidRate: number;
  totalValidVotes: number;
}

export interface DhondtRow {
  rank: number;
  party: string;
  quotient: number;
}

export interface DistrictPartyStats {
  votes: number;
  muhur: number;
  share: number;
  delta22_26: number | null;
  delta13_26: number | null;
}

export interface DistrictHistoryPoint {
  turnout: number;
  invalidRate: number;
  registered: number;
  cast: number;
  sandik: number;
  shares: Record<string, number | null>;
}

export interface DistrictData {
  name: DistrictName;
  seatsTotal: number;
  seatsByParty: Record<string, number>;
  dhondt: DhondtRow[];
  seatNote?: string;
  sandikCount: number;
  mahalleCount: number;
  regionCount: number;
  registered: number;
  cast: number;
  validBallots: number;
  invalidBallots: number;
  turnout: number;
  invalidRate: number;
  winner2026: PartyCode;
  runnerUp2026: PartyCode;
  marginPts2026: number;
  parties2026: Record<string, DistrictPartyStats>;
  history: Record<ElectionYearStr, DistrictHistoryPoint>;
  electedMPs: string[];
  electedMPNames?: Array<{ party: string; name: string }>;
}

export interface TrajectorySummary {
  trajectory: string;
  mahalleCount: number;
  mahalleShare: number;
  registered2026: number;
  voterShare: number;
  isStronghold: boolean;
  byDistrict: Record<DistrictName, number>;
}

export interface ElectionMeta {
  election: {
    year: ElectionYear;
    prevYear: ElectionYear | null;
    title: string;
    shortTitle: string;
    date: string;
    system: string;
    hasKarma: boolean;
    hasCandidateData?: boolean;
    thresholdPct: number;
    thresholdVotes: number;
    totalSeats: number;
    majoritySeats: number;
    totalSandik: number;
    registeredVoters: number;
    votersCast: number;
    turnout: number;
    validBallots: number;
    invalidBallots: number;
    invalidRate: number;
    totalValidVotes: number;
    githubRepo: string;
    githubBranch: string;
    sourceLabel: string;
  };
  parties: PartyMeta[];
  nationalPartyHistory?: Record<string, Record<ElectionYearStr, number | null>>;
  historicalMacro: HistoricalMacro[];
  districts: DistrictData[];
  trajectories: TrajectorySummary[];
}

export interface RegionPartyStat {
  votes: number;
  muhur: number;
  share: number;
  deltaPrev?: number | null;
}

export interface RegionData {
  id: string;
  name: string;
  district: DistrictName;
  sandikCount: number;
  mahalleCount: number;
  registered: number;
  cast: number;
  validBallots: number;
  invalidBallots: number;
  turnout: number;
  invalidRate: number;
  winner: PartyCode;
  runnerUp: PartyCode;
  marginPts: number;
  parties: Record<string, RegionPartyStat>;
  topCandidates: Array<{ candId: string; tercih: number }>;
}

export interface NeighborhoodHistoryYear {
  sandik: number;
  registered: number;
  cast: number;
  turnout: number;
  invalidRate: number;
  winner: string | null;
  shares: Record<string, number | null>;
}

export interface NeighborhoodData {
  id: number;
  district: DistrictName;
  regionId: string;
  regionName: string;
  name: string;
  matchStatus: string;
  sandik2026: number;
  registered2026: number;
  cast2026: number;
  turnout2026: number;
  invalidRate2026: number;
  winner2026: string;
  runnerUp2026: string;
  marginPts2026: number;
  trajectory: string;
  isStronghold: boolean;
  flipped22_26: boolean;
  flipped13_26: boolean;
  shares2026: Record<string, number>;
  partyMuhur?: Record<string, number>;
  deltas22_26: Record<string, number | null>;
  history: Record<ElectionYearStr, NeighborhoodHistoryYear | null>;
}

export interface BallotBoxData {
  district: DistrictName;
  regionId: string;
  regionName: string;
  mahalle: string;
  mahalleId: number;
  sandikNo: number;
  registered: number;
  cast: number;
  valid: number;
  invalid: number;
  turnout: number;
  invalidRate: number;
  winner: string;
  runnerUp: string;
  marginPts: number;
  shares: Record<string, number>;
  muhur: Record<string, number>;
}

export interface CandidateNeighborhoodItem {
  mahalleId: number;
  name: string;
  district: DistrictName;
  tercih: number;
  partyMuhur: number;
  rate: number;
}

export interface CandidateData {
  id: string;
  party: PartyCode;
  rawParty: string;
  name: string;
  district: DistrictName;
  ballotRank: number;
  prefRank: number;
  toplamRank?: number;
  rankDelta: number;
  elected: boolean;
  muhur: number;
  karma?: number;
  tercih: number;
  toplam: number;
  tercihRate: number;
  homeDistrictShare: number;
  byDistrict: Record<DistrictName, number>;
  byRegion: Record<string, number>;
  topNeighborhoods: CandidateNeighborhoodItem[];
}

export type TabKey =
  | 'overview'
  | 'districts'
  | 'regions'
  | 'candidates'
  | 'prefmap'
  | 'matrix'
  | 'compare';

export interface MapDistrictShape {
  name: DistrictName;
  d: string;
  lx: number;
  ly: number;
  bbox: [number, number, number, number];
}

export interface MapRegionShape {
  id: string;
  name: string;
  district: DistrictName;
  d: string;
  lx: number;
  ly: number;
  bbox: [number, number, number, number];
}

export interface MapVillageShape {
  id: string;
  dlsName: string;
  label: string;
  district: DistrictName;
  regionId: string;
  mahalleIds: number[];
  d: string;
  lx: number;
  ly: number;
}

export interface CyprusMapData {
  source: string;
  crs: string;
  viewBox: [number, number, number, number];
  scale20km: number;
  islandPath: string;
  districts: MapDistrictShape[];
  regions: MapRegionShape[];
  villages: MapVillageShape[];
}
