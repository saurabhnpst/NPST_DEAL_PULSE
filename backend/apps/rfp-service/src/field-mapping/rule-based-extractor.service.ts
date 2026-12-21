import { Injectable } from '@nestjs/common';
import {
  FieldExtractionProvider,
  PageTextInput,
  RawExtractedCandidate,
} from './extraction-provider.interface';
import {
  buildExcerpt,
  extractRecognizedPortal,
  isPortalPatternFalsePositive,
} from './rule-field-guards';
import { SUPPLEMENTAL_FIELD_PATTERNS } from './supplemental-field-patterns';

@Injectable()
export class RuleBasedExtractorService implements FieldExtractionProvider {
  readonly providerId = 'rule-based-v1';

  extract(
    pages: PageTextInput[],
    fieldPatterns: Array<{ fieldKey: string; patterns: string[] }>,
  ): RawExtractedCandidate[] {
    const results: RawExtractedCandidate[] = [];

    for (const field of fieldPatterns) {
      const patterns = [
        ...(SUPPLEMENTAL_FIELD_PATTERNS[field.fieldKey] ?? []),
        ...field.patterns,
      ];
      let best: RawExtractedCandidate | null = null;

      if (field.fieldKey === 'portal') {
        for (const page of pages) {
          if (!page.text?.trim()) continue;
          const hit = extractRecognizedPortal(page.text);
          if (!hit) continue;
          const candidate = this.wrapCandidate(field.fieldKey, hit.value, page.pageNumber, hit.excerpt);
          if (!best || candidate.confidence > best.confidence) best = candidate;
        }
        if (best) results.push(best);
        continue;
      }

      for (const page of pages) {
        if (!page.text?.trim()) {
          continue;
        }
        for (const pattern of patterns) {
          try {
            const regex = new RegExp(pattern, 'i');
            const match = regex.exec(page.text);
            if (!match?.[0]) {
              continue;
            }
            const index = match.index ?? 0;
            const raw = (match[1] ?? match[0]).replace(/\s+/g, ' ').trim();
            // an address or a date is not an organisation
            if (raw.length < 2 || (field.fieldKey === 'issuer_name' && /^\d/.test(raw))) {
              continue;
            }
            if (
              field.fieldKey === 'portal' &&
              isPortalPatternFalsePositive(page.text, index, raw)
            ) {
              continue;
            }
            const value = raw;
            const excerpt = buildExcerpt(page.text, index);
            const candidate = this.wrapCandidate(
              field.fieldKey,
              value,
              page.pageNumber,
              excerpt,
              this.scoreMatch(value, pattern, field.fieldKey),
            );
            if (!best || candidate.confidence > best.confidence) {
              best = candidate;
            }
          } catch {
            /* invalid regex in config — skip */
          }
        }
      }

      if (best) {
        results.push(best);
      }
    }

    return results;
  }

  private wrapCandidate(
    fieldKey: string,
    value: string,
    pageNumber: number,
    sourceExcerpt: string,
    confidence = 0.75,
  ): RawExtractedCandidate {
    return {
      fieldKey,
      value,
      pageNumber,
      sourceExcerpt,
      confidence,
      metadata: { provider: this.providerId },
    };
  }

  private scoreMatch(value: string, pattern: string, fieldKey: string): number {
    let score = 0.55;
    if (value.length >= 8) {
      score += 0.1;
    }
    if (value.length >= 20) {
      score += 0.05;
    }
    if (pattern.includes('(?<')) {
      score += 0.1;
    }
    if ((SUPPLEMENTAL_FIELD_PATTERNS[fieldKey] ?? []).includes(pattern)) {
      score += 0.08;
    }
    return Math.min(score, 0.95);
  }
}