import { RequirementInput } from '../assignments/requirement-rules';
import { callService } from './http-call';

/**
 * Confirmed RFP requirements from the RFP Service.
 * Real:  RFP_SERVICE_URL set → GET {RFP_SERVICE_URL}/api/v1/rfp/opportunities/:opportunityId/requirements
 *        (path to be confirmed with the RFP team; change it here only)
 * Mock:  otherwise → the sample requirements below, for any opportunity.
 *
 * The RFP Service can also push requirements to this service instead
 * (POST /assignments/opportunity/:id/requirements), so it isn't blocked by this client.
 */

export type RfpRequirementInput = RequirementInput;

/** Rich payload from RFP Service opportunity requirements API. */
export type RfpConfirmedRequirementPayload = {
  id?: string;
  rfpId?: string;
  requirementRef?: string | null;
  clauseRef?: string | null;
  title: string;
  details?: string | null;
  pageNumber?: number | null;
  evidence?: string | null;
  textStatus?: string | null;
  extractionMethod?: string | null;
  productTsp?: string | null;
  products?: string[] | null;
  decision?: {
    action: string;
    productId?: string | null;
    productName?: string | null;
    moduleId?: string | null;
    moduleName?: string | null;
    decidedAt?: string | null;
  } | null;
};

export function toAssignmentRequirementInput(row: RfpConfirmedRequirementPayload): RequirementInput {
  return {
    requirementRef: row.requirementRef ?? row.clauseRef ?? null,
    title: row.title,
    details: row.details ?? row.evidence ?? null,
    productTsp: row.productTsp ?? null,
    products: row.products ?? null,
    rfpRequirementId: row.id ?? null,
    rfpId: row.rfpId ?? null,
    clauseRef: row.clauseRef ?? row.requirementRef ?? null,
    pageNumber: row.pageNumber ?? null,
    evidence: row.evidence ?? null,
    extractionMethod: row.extractionMethod ?? null,
    textStatus: row.textStatus ?? null,
    decisionAction: row.decision?.action ?? null,
    decisionAt: row.decision?.decidedAt ?? null,
    catalogueProductId: row.productTsp ? (row.decision?.productId ?? null) : null,
    catalogueModuleId: row.productTsp ? (row.decision?.moduleId ?? null) : null,
    catalogueModuleName: row.productTsp ? (row.decision?.moduleName ?? null) : null,
  };
}

export abstract class RfpClient {
  abstract readonly mode: 'mock' | 'real';
  abstract getConfirmedRequirements(opportunityId: string): Promise<RfpRequirementInput[]>;
}

/** Covers every path: mapped (2 products), unmapped, and multi-product. */
export const MOCK_RFP_REQUIREMENTS: RfpRequirementInput[] = [
  { requirementRef: '4.1', title: 'UPI switch with 2,000 TPS peak', productTsp: 'UPI' },
  { requirementRef: '4.2', title: 'UPI Lite and UPI 123Pay support', productTsp: 'UPI' },
  { requirementRef: '4.3', title: 'TPAP onboarding for 3 partner apps', productTsp: 'UPI' },
  { requirementRef: '5.1', title: 'BBPS biller onboarding as Operating Unit', productTsp: 'BBPS' },
  { requirementRef: '7.4', title: 'On-site DR drill every quarter', productTsp: null },
  { requirementRef: '8.2', title: 'Unified dispute management for UPI and BBPS', products: ['UPI', 'BBPS'] },
];

export class MockRfpClient extends RfpClient {
  readonly mode = 'mock' as const;

  async getConfirmedRequirements(_opportunityId: string): Promise<RfpRequirementInput[]> {
    return MOCK_RFP_REQUIREMENTS.map((r) => ({ ...r }));
  }
}

export class HttpRfpClient extends RfpClient {
  readonly mode = 'real' as const;

  constructor(private readonly baseUrl: string) {
    super();
  }

  async getConfirmedRequirements(opportunityId: string): Promise<RfpRequirementInput[]> {
    const list = await callService<RfpConfirmedRequirementPayload[]>(
      'RFP Service',
      this.baseUrl,
      `/api/v1/rfp/opportunities/${encodeURIComponent(opportunityId)}/requirements`,
    );
    return (list ?? []).map(toAssignmentRequirementInput);
  }
}
