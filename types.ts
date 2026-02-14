
export type RiskLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type ServiceType = 'MEDICAL' | 'FIRE' | 'POLICE' | 'GENERAL';
export type RecordStatus = 'PENDING' | 'DISPATCHED' | 'ARRIVED' | 'RESOLVED';
export type SpamCategory = 'PRANK' | 'IRRELEVANT' | 'TEST' | 'HARASSMENT' | 'GIBBERISH' | 'NONE';

export interface RiskAssessmentResponse {
  risk_score: number;
  risk_level: RiskLevel;
  confidence_score: number;
  primary_risk_factors: string[];
  reasoning: string;
  action_points: string[]; 
  suggested_service: ServiceType;
  notify_all?: boolean;
  is_spam: boolean;
  spam_category: SpamCategory;
  spam_reason?: string;
}

export interface AssessmentRecord extends RiskAssessmentResponse {
  id: string;
  timestamp: number;
  inputText: string;
  status: RecordStatus;
  evidenceImage?: string; // Base64 image data from camera
  location?: {
    lat: number;
    lng: number;
  };
}

export type AppView = 'dispatcher' | 'admin' | 'hospital' | 'fire' | 'police';
