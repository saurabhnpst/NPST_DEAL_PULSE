import {
  ExtractionMethod,
  RequirementTextStatus,
} from '../common/constants/rfp-requirement.constants';

/** A requirement found in the RFP before it is saved. */
export interface RequirementDraft {
  text: string;
  pageNumber: number | null;
  clauseRef: string | null;
  category: string | null;
  evidence: string | null;
  method: ExtractionMethod;
  textStatus: RequirementTextStatus;
}
