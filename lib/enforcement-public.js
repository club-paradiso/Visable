'use strict';

const { ALLOWED_VIOLATION_CODES, unknownFactsFor } = require('./enforcement-fallback');
const hasIdentifier = require('../assets/js/identifier-guard');

function validDay(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

const choices = {
  schemaVersion: ['1'],
  workplaceRegime: ['PERMIT', 'REPORT', 'NOT_APPLICABLE', 'UNRESOLVED'],
  workplaceRegimeSource: ['USER_CONFIRMED', 'ENGINE'],
  workplaceChangeType: ['CHANGE', 'ADDITION', 'SAME_EMPLOYER_SITE_ONLY', 'UNKNOWN'],
  previousEmploymentEndReason: ['CONTRACT_EXPIRED', 'RESIGNED_MID_CONTRACT', 'DISMISSED_OWN_FAULT',
    'DISMISSED_NO_OWN_FAULT', 'EMPLOYER_CLOSED', 'NOT_ENDED', 'OTHER', 'UNKNOWN'],
  procedureStatus: ['PERMIT_GRANTED', 'REPORT_FILED', 'APPLIED_PENDING', 'NONE', 'UNKNOWN'],
  violationCode: [...ALLOWED_VIOLATION_CODES],
};
const booleans = new Set([
  'authorizationObtained', 'workplaceChangeAuthorized', 'employerConsent', 'alienRegistered',
  'registrationExceptionUsed', 'overseasOnlineSeller', 'meetsNewWorkplaceQualifications',
  'actuallyStartedWork', 'voluntaryDisclosure', 'investigationStarted', 'employerInvolvement',
  'falseRepresentation',
]);
const dates = new Set(['newWorkplaceStartDate', 'workplaceChangeDate', 'applicationOrReportDate',
  'violationStartDate', 'violationEndDate', 'assessmentDate']);

function validValue(key, value) {
  if (Object.hasOwn(choices, key)) return choices[key].includes(value);
  if (booleans.has(key)) return typeof value === 'boolean';
  if (dates.has(key)) return validDay(value);
  if (key === 'statusOfStay') return typeof value === 'string' && /^[A-Z]-\d{1,2}(?:-[A-Z]?\d{1,2}[A-Z]?)?$/.test(value);
  if (key === 'occupationCode') return typeof value === 'string' && /^S?\d{3,5}$/.test(value);
  if (key === 'durationDays' || key === 'priorViolations') {
    return Number.isInteger(value) && value >= 0 && value <= (key === 'durationDays' ? 36500 : 100);
  }
  if (key === 'violationCandidates') {
    return Array.isArray(value) && value.length <= ALLOWED_VIOLATION_CODES.size
      && value.every(code => ALLOWED_VIOLATION_CODES.has(code));
  }
  return false;
}

// Both clients and replayed requests are untrusted. In particular, discard all
// client-authored notes and rebuild unknowns before any official or model call.
function publicFacts(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('case');
  const facts = {};
  for (const [key, value] of Object.entries(input)) {
    if (value == null) continue;
    if (['extractionWarnings', 'unknownFacts', 'nationality', 'abilityToPay'].includes(key)) continue;
    if (key === 'activity' || key === 'workplaceType') {
      if (value === (key === 'activity' ? '취업활동' : '음식점')) facts[key] = value;
      continue;
    }
    if (!validValue(key, value)) throw new TypeError('case');
    facts[key] = value;
  }
  if (!Object.keys(facts).length) throw new TypeError('case');
  facts.unknownFacts = unknownFactsFor(facts);
  return facts;
}

// Keep evidence, limitations and the public certainty assessment intact.
// Provider diagnostics can contain the model route or excerpts of responses.
function publicAnalysis(result) {
  if (result.lawGrounding) {
    delete result.lawGrounding.credentialSource;
    delete result.lawGrounding.configured;
  }
  const prediction = result.prediction;
  if (prediction) {
    for (const key of ['modelId', 'validationNotes', 'promptVersion', 'engineVersion', 'failureCategory']) {
      delete prediction[key];
    }
    prediction.limitations = [...new Set((prediction.limitations || []).map(line =>
      /openrouter|groq|provider|RETRY_|model[_:]|^AI .*validat/i.test(line)
        ? '검증 가능한 AI 예상을 제공할 수 없습니다.' : line))];
  }
  delete result.debug;
  return result;
}

module.exports = { publicFacts, publicAnalysis, hasIdentifier, validDay };
