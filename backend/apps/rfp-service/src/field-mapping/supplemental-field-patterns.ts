/** Code-level patterns (supplement DB `rfp_field_mapping_config`; no migration). */
export const SUPPLEMENTAL_FIELD_PATTERNS: Record<string, string[]> = {
  issuer_name: [
    // stops at the end of the name, so the text after it is not taken along
    String.raw`(?:issued by|inviting authority|name of the (?:bank|organisation|organization))[:.\s-]+((?:[A-Za-z&.'()-]+\s+){0,8}?(?:bank|corporation|authority|board|department|company|society|limited|ltd)\b(?:\s+(?:ltd|limited)\b\.?)?(?:\s+of\s+[A-Za-z]+)?)`,
    String.raw`(?:fictional institution|issued by|issuing (?:organisation|organization)|inviting authority)[:.\s-]+([^|\n]{3,120}?)(?:\s*\||\s*$)`,
    String.raw`(?:institution|organisation|organization)[:.\s-]+([A-Za-z][A-Za-z0-9\s&.'()-]{2,80}?)(?:\s*\(|,|\s*\|)`,
  ],
  tender_reference_number: [
    String.raw`\|\s*([A-Z]{2,}(?:-[A-Z0-9]+)+)\s*\|`,
    String.raw`(?:reference(?:\s*(?:no|number|id))?|ref\.?|rfp\s*(?:no|id))[:.\s-]+([A-Z0-9][A-Z0-9\-/]{2,60})`,
  ],
};