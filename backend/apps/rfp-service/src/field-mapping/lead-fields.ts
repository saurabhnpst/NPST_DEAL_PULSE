import { RfpFieldMappingConfig } from '../entities/rfp-field-mapping-config.entity';

export type FieldMapping = Pick<
  RfpFieldMappingConfig,
  'fieldKey' | 'displayName' | 'category' | 'dataType' | 'portalTarget' | 'patterns'
>;

const PHONE = String.raw`(\+?\d[\d\s()-]{8,17}\d)`;
/** A word of a name, not the label of the next detail. */
const NAME_WORD = String.raw`(?!(?:designation|department|e-?mail|phone|tel|telephone|mobile|address|website)\b)[A-Za-z]+`;
const lead = (fieldKey: string, displayName: string, target: string, patterns: string[]): FieldMapping => ({
  fieldKey,
  displayName,
  category: 'lead',
  dataType: 'string',
  portalTarget: `lead.${target}`,
  patterns,
});

/**
 * Lead-form fields an RFP can state (contacts, website, address, timeline). Kept in code
 * next to the tender fields of `rfp_field_mapping_config`, so no database change is needed.
 * The patterns are used when AI is off or did not find the field. Products are not here:
 * they come from the requirement-to-product mapping.
 */
export const LEAD_FIELDS: readonly FieldMapping[] = [
  lead('contact_name', 'Contact person', 'contactName', [
    String.raw`(?:contact person|nodal officer|contact name)\s*[:\-]\s*((?:(?:Mr|Ms|Mrs|Miss|Dr|Prof)\.?\s+)?[A-Za-z]+(?:\s+${NAME_WORD}){1,2})`,
  ]),
  lead('contact_designation', 'Contact designation', 'designation', [
    String.raw`designation\s*[:\-]\s*([A-Za-z][A-Za-z ,&()]{2,60}?)(?=\s+(?:e-?mail|phone|tel|mobile|address|website)\b|[|\n]|$)`,
  ]),
  lead('contact_email', 'Contact email', 'email', [
    String.raw`([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})`,
  ]),
  lead('contact_phone', 'Contact phone', 'phone', [String.raw`(?:phone|telephone|tel)(?:\s*(?:no|number))?\.?\s*[:\-]?\s*${PHONE}`]),
  lead('contact_mobile', 'Contact mobile', 'mobile', [String.raw`(?:mobile|cell)(?:\s*(?:no|number))?\.?\s*[:\-]?\s*${PHONE}`]),
  lead('issuer_website', 'Issuer website', 'website', [
    String.raw`((?:https?://|www\.)(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}(?:/[^\s,;|)]*)?)`,
  ]),
  lead('issuer_street', 'Issuer street address, without city, state and PIN code', 'street', []),
  lead('issuer_city', 'Issuer city', 'city', [String.raw`city\s*[:\-]\s*([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)?)(?=\s*(?:[,|\n]|state\b|$))`]),
  lead('issuer_state', 'Issuer state', 'state', [
    String.raw`\b(Karnataka|Kerala|Tamil Nadu|Maharashtra|Telangana|Andhra Pradesh|Gujarat|Delhi)\b(?=[\s,\-–]*(?:pin(?:\s*code)?[\s:\-]*)?\d{3}\s?\d{3}\b)`,
  ]),
  lead('issuer_pin_code', 'Issuer PIN code', 'zip', [String.raw`(?:pin(?:\s*code)?|postal code)\s*[:\-]?\s*(\d{3}\s?\d{3})\b`]),
  lead('go_live_timeline', 'Go-live or implementation timeline', 'timeline', []),
  lead('transaction_volume', 'Current transaction volume', 'currentVolume', []),
  lead('second_contact_name', 'Second contact person', 'spocName', []),
  lead('second_contact_designation', 'Second contact designation', 'spocDesignation', []),
  lead('second_contact_email', 'Second contact email', 'spocEmail', []),
  lead('second_contact_phone', 'Second contact phone', 'spocPhone', []),
];
