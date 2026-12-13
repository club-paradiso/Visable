'use strict';

const { hasIdentifier, validDay } = require('../../lib/enforcement-public');

const { extractStructuredCaseV2 } = require('../../lib/enforcement-grounded-ai');

module.exports = async function handler(request, response) {
  response.setHeader('Cache-Control', 'private, no-store');
  if (request.method === 'GET') {
    return response.status(200).json({
      service: 'visable-enforcement-extract',
      status: 'ok',
      mode: 'legal-aware-extraction-v2',
    });
  }

  if (request.method !== 'POST') {
    response.setHeader('Allow', 'GET, POST');
    return response.status(405).json({ detail: 'method not allowed' });
  }

  let payload = request.body || {};
  if (typeof payload === 'string') {
    try { payload = JSON.parse(payload); }
    catch { return response.status(400).json({ detail: 'invalid JSON body' }); }
  }

  const text = typeof payload?.text === 'string' ? payload.text.trim() : '';
  if (!text) return response.status(422).json({ detail: 'case text is required' });

  if (text.length > 3000 || hasIdentifier(text)) {
    return response.status(422).json({ detail: 'check case text' });
  }
  const assessmentDate = payload.assessmentDate ?? null;
  if (assessmentDate !== null && !validDay(assessmentDate)) {
    return response.status(422).json({ detail: 'invalid assessmentDate' });
  }

  try {
    const caseData = extractStructuredCaseV2(text, assessmentDate);
    return response.status(200).json({ case: caseData });
  } catch {
    return response.status(422).json({ detail: 'case extraction failed' });
  }
};
