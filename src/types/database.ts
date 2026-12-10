export const ITEM_CATEGORIES = [
  "ID Card",
  "Mobile Phone",
  "Laptop",
  "Electronics",
  "Wallet",
  "Books",
  "Water Bottle",
  "Keys",
  "Bag",
  "Accessories",
  "Other",
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const CAMPUS_ZONES = [
  "Main Block",
  "Library",
  "Laboratory",
  "Canteen",
  "Auditorium",
  "Sports Area",
  "Parking Area",
  "Hostel Common Area",
  "Other",
] as const;

export type CampusZone = (typeof CAMPUS_ZONES)[number];

export type UserRole = "USER" | "ADMIN";
export type ReportType = "LOST" | "FOUND";
export type ReportStatus =
  | "OPEN"
  | "MATCHED"
  | "CLAIMED"
  | "READY_FOR_PICKUP"
  | "RETURNED"
  | "CLOSED"
  | "REMOVED";

export type AiProcessingStatus =
  | "PENDING"
  | "PROCESSING"
  | "COMPLETED"
  | "FALLBACK"
  | "FAILED";

export type MatchStatus =
  | "POTENTIAL_MATCH"
  | "CLAIM_SUBMITTED"
  | "UNDER_REVIEW"
  | "VERIFICATION_APPROVED"
  | "VERIFICATION_REJECTED"
  | "READY_FOR_PICKUP"
  | "RETURNED"
  | "CLOSED";

export type ClaimReviewStatus =
  | "CLAIM_SUBMITTED"
  | "UNDER_REVIEW"
  | "VERIFICATION_APPROVED"
  | "VERIFICATION_REJECTED";

export type RecoveryStatus =
  | "SCHEDULED"
  | "READY_FOR_PICKUP"
  | "RETURNED"
  | "CANCELLED";

export type AgentName =
  | "IntakeAgent"
  | "ImageAnalysisAgent"
  | "MatchingAgent"
  | "VerificationAgent"
  | "NotificationAgent"
  | "RecoveryAgent"
  | "Orchestrator";

export type AgentStage =
  | "INTAKE"
  | "IMAGE_ANALYSIS"
  | "MATCHING"
  | "VERIFICATION"
  | "NOTIFICATION"
  | "RECOVERY";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  is_sample: boolean;
  created_at: string;
}

export interface AiAttributes {
  itemCategory: ItemCategory;
  itemType: string;
  primaryColor: string;
  secondaryColor: string | null;
  visibleFeatures: string[];
  material: string | null;
  keywords: string[];
  confidence: number;
  analysisMode: "gemini" | "fallback";
}

export interface ItemReport {
  id: string;
  reporter_id: string;
  report_type: ReportType;
  title: string;
  category: ItemCategory;
  public_description: string;
  brand: string | null;
  colour: string | null;
  visible_features: string | null;
  location_zone: CampusZone;
  additional_location: string | null;
  occurred_at: string;
  image_paths: string[];
  ai_attributes: AiAttributes | null;
  ai_processing_status: AiProcessingStatus;
  status: ReportStatus;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReportPrivateDetails {
  id: string;
  report_id: string;
  owner_id: string;
  private_verification_notes: string;
  created_at: string;
}

export interface ScoreBreakdown {
  visual: number | null;
  description: number | null;
  category: number | null;
  time: number | null;
  location: number | null;
  weightsUsed: {
    visual: number;
    description: number;
    category: number;
    time: number;
    location: number;
  };
}

export interface MatchRecord {
  id: string;
  lost_report_id: string;
  found_report_id: string;
  total_score: number;
  score_breakdown: ScoreBreakdown;
  explanation: string;
  ai_processing_status: string;
  status: MatchStatus;
  is_sample: boolean;
  created_at: string;
}

export interface VerificationAnswers {
  distinctiveMark: string;
  associatedAccessory: string;
  additionalDetail: string;
  categorySpecificAnswer?: string;
}

export interface OwnershipClaim {
  id: string;
  match_id: string | null;
  found_report_id: string | null;
  claimant_id: string;
  verification_answers: VerificationAnswers;
  review_status: ClaimReviewStatus;
  review_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  is_sample: boolean;
  created_at: string;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  related_report_id: string | null;
  related_match_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface RecoveryRecord {
  id: string;
  match_id: string;
  pickup_location: string;
  pickup_instructions: string | null;
  recovery_status: RecoveryStatus;
  confirmed_by: string | null;
  completed_at: string | null;
  is_sample: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AgentEvent {
  id: string;
  report_id: string | null;
  match_id: string | null;
  agent_name: AgentName;
  stage: AgentStage;
  status: "STARTED" | "COMPLETED" | "FALLBACK" | "SKIPPED" | "FAILED";
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PublicStats {
  total_lost: number;
  total_found: number;
  potential_matches: number;
  returned_items: number;
}
