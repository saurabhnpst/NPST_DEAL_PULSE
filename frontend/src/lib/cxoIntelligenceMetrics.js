import { CAPABILITY_STATUS } from '../data/mock/mockCapabilityData.js';

export function coverageFromAssessments(assessments) {
  const total = assessments.length;
  const unassessed = assessments.filter((a) => a.status === CAPABILITY_STATUS.UNASSESSED);
  const assessed = assessments.filter((a) => a.status !== CAPABILITY_STATUS.UNASSESSED);
  const full = assessed.filter((a) => a.status === CAPABILITY_STATUS.FULL);
  const partial = assessed.filter((a) => a.status === CAPABILITY_STATUS.PARTIAL);
  const missing = assessed.filter((a) => a.status === CAPABILITY_STATUS.MISSING);
  const assessedCount = assessed.length;
  const coveragePct = assessedCount ? Math.round((full.length / assessedCount) * 100) : null;
  const criticalGaps = missing.filter((a) => a.assessmentStatus?.includes('Authorized'));
  const reusable = full.filter((a) => a.matchingFeatureId && a.deliveryId);
  const needsEnhancement = [...partial, ...missing].filter((a) => a.enhancement);
  const newDevelopment = missing.filter((a) => !a.matchingFeatureId);

  return {
    total,
    full: full.length,
    partial: partial.length,
    missing: missing.length,
    unassessed: unassessed.length,
    assessedCount,
    coveragePct,
    criticalGaps,
    reusableCount: reusable.length,
    enhancementCount: needsEnhancement.length,
    newFeatureCount: newDevelopment.length,
    rows: assessments,
  };
}