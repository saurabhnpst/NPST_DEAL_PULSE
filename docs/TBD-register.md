# DealPulse TBD register

**Status:** Working register  
**Rule:** If a task touches any TBD below, stop and ask. Do not invent values.  
**Note:** Owners are validation-owner roles, not named people or final approvers.

| ID | Area | Open question | Validation owner |
|---|---|---|---|
| TBD-01 | Lead | Final lead progression and qualification criteria | Product Owner + Sales Head |
| TBD-02 | Opportunity | Final opportunity stage/status model and allowed transitions | Product Owner + Sales Head |
| TBD-03 | Proposal | Which proposal types require Sales synopsis and P&L decision | Product Owner + P&L Head |
| TBD-04 | Approval | P&L routing by product vertical and alternate approver behavior | Product Owner + Admin |
| TBD-05 | Approval | Whether P&L can return for clarification or only Proceed/Reject | P&L Head |
| TBD-06 | Sales synopsis | Required synopsis content for Yes recommendations | Sales Head + P&L Head |
| TBD-07 | Handoff | Exact Sales-to-Pre-Sales/Solution handoff fields/statuses | Sales + Pre-Sales/Solution |
| TBD-08 | Notifications | Scope 1 notification channels, recipients and reminder rules | Product Owner + Admin |
| TBD-09 | Commercial | Sales’ current commercial-data capture process | Sales Head |
| TBD-10 | Commercial | Representation where quantity/unit price do not apply | Sales + Product Owner |
| TBD-11 | PO | Whether multiple POs per opportunity are supported in Scope 1 | Sales + Product Owner |
| TBD-12 | PO | PO receipt fields excluding validation/acceptance | Sales + Finance |
| TBD-13 | Visibility | Definitions for stalled/attention status | Product Owner + Sales Head |
| TBD-14 | Documents | Permission rules for RFP, proposal and commercial documents | Admin + Security/Compliance |
| TBD-15 | Scope 2 | Teams/email permissions, consent, feasibility and source-of-truth rules | Admin + Security/Compliance |
| TBD-16 | RFP extraction | Initial extraction field set and mapping to portal modules | Sales + Pre-Sales/Solution |
| TBD-17 | RFP extraction | Supported formats and extraction limits beyond PDF | Product Owner + RFP owner |
| TBD-18 | RFP extraction | Roles permitted to upload, review, confirm and access extracted information | Admin + Sales + Pre-Sales/Solution |
| TBD-19 | RFP extraction | Required source-evidence detail and retention | Compliance + Admin |
| TBD-20 | RFP extraction | Amendment identification, supersession and confirmation rules | Sales + Pre-Sales/Solution |
| TBD-21 | RFP extraction | Whether extraction starts automatically on upload or by user action | Product Owner + RFP owner |
| TBD-22 | RFP extraction | Handling multiple RFPs/tenders or amendments linked to one opportunity | Sales + Pre-Sales/Solution |
| TBD-23 | Compliance | Initial UPI/IMPS/BBPS taxonomy and approved KB content | Compliance + SMEs |
| TBD-24 | Compliance | KB owner, maintainers, approval process and review cadence | Compliance + Admin |
| TBD-25 | Compliance | SME assignment rules; conditional vs all functions | Pre-Sales/Solution + Compliance |
| TBD-26 | Compliance | Matrix completion criteria, status transitions and conflicting decisions | Compliance + Pre-Sales/Solution |
| TBD-27 | Compliance | Evidence access, retention, versioning and accepted types | Security/Compliance + Admin |
| TBD-28 | Compliance | Amendment impact determination when clause mapping is uncertain | Pre-Sales/Solution + SMEs |
| TBD-29 | Compliance | Whether unresolved gaps block submission; no blocking assumed | Product Owner + Compliance |
| TBD-30 | CXO | Roles allowed to activate CXO Special Handling; mandatory vs discretionary triggers | Leadership Sponsor + Product Owner |
| TBD-31 | CXO | CXO routing, approvers, backup and sponsor assignment rules | Leadership Sponsor + Admin |
| TBD-32 | CXO | Mandate/floor definition, approval source and breach criteria | Finance + Leadership Sponsor |
| TBD-33 | CXO | Executive Deal Brief fields, content and access classification | Leadership Sponsor + Product Owner |
| TBD-34 | CXO | Conditional Proceed tracking, evidence and closure authority | Leadership Sponsor + Compliance |
| TBD-35 | CXO | Fast-Track post-facto review owner, deadline and completion criteria | Leadership Sponsor |
| TBD-36 | CXO | Executive Reject/No-Bid mapping to existing statuses and reporting | Product Owner + Leadership Sponsor |
| TBD-37 | CXO | Confidential/restricted access rules and dashboard visibility | Security/Compliance + Admin |
| TBD-38 | CXO | Release placement of CXO Special Handling | Product Owner + Leadership Sponsor |
| TBD-39 | Assignment | Product mapping rules when one requirement maps to multiple products | Solution Manager + Product Owner |
| TBD-40 | Assignment | Shared Tech Lead ownership and cross-workstream behavior | Solution Manager |
| TBD-41 | Assignment | Fallback when configured default Tech Lead is unavailable/inactive | Solution Manager + Admin |
| TBD-42 | Assignment | Authorized maintainers and change process for ownership master | Admin + Solution Manager |
| TBD-43 | Assignment | Whether pending assignments affect proposal progress; no blocking assumed | Product Owner + Solution Manager |
| TBD-44 | Assignment | Solution Manager delegation/backup approval behavior | Solution Manager + Admin |
| TBD-45 | CXO | Trigger capture/activation timing for top-down leads before opportunity creation | Leadership Sponsor + Sales |
| TBD-46 | CXO | Configurable trigger thresholds, owners and change history | Finance + Leadership Sponsor |
| TBD-47 | CXO | Which CXO outcomes permit proposal generation/progression | Leadership Sponsor + Product Owner |
| TBD-48 | CXO | Executive Priority ordering policy and SLA; no numeric SLA assumed | Leadership Sponsor + Pre-Sales/Solution |
| TBD-49 | CXO | Breach calculation, approval invalidation and blocked actions during re-approval | Finance + Leadership Sponsor |
| TBD-50 | CXO | Executive Reject work stop/revocation and notification behavior | Leadership Sponsor + Pre-Sales/Solution |
| TBD-51 | CXO | Executive Deal Brief source freshness and restricted document links | Product Owner + Security/Compliance |
| TBD-52 | CXO | CXO action permissions, delegated approvers and confidential dashboards | Admin + Security/Compliance |
| TBD-53 | CXO | Fast-Track post-facto owner, deadline, evidence and completion criteria | Leadership Sponsor |
| TBD-54 | Salesforce | Exact lead source, rating, ownership and approval picklist values | Admin + Sales |
| TBD-55 | Lead | Lead-status transitions; Qualified vs P&L review vs evaluation vs conversion | Product Owner + Sales |
| TBD-56 | Salesforce | Opportunity stage list, probability values and forecast mapping; reconcile Impact Analysis | Product Owner + Sales |
| TBD-57 | Opportunity | Stage-gate validations and conditional fields per stage | Product Owner + Sales |
| TBD-58 | Product | Dependent-picklist structure for BBPS, UPI, ODR, CBDC, EFRM, ERP | Product Owner + Admin |
| TBD-59 | Commercial | ARR/One Time definitions, currency/period and missing-value handling | Finance + Sales |
| TBD-60 | Reporting | New Opportunities Report fields, filters, audience and folder reference | Leadership + Product Owner |
| TBD-61 | Approval | Whether approval tracking is one shared capability or separate workflows | Admin + Product Owner |
| N-TBD-01 | Notifications | Final Scope 1 recipients, channels and reminder behavior beyond current PRD | Product Owner + Admin |
| N-TBD-02 | Notifications | Align N-01 to N-14 with final gate/state decisions | Product Owner + Sales + P&L Head |
