'use strict';

const intake = require('../../assets/js/enforcement-intake');
const { extractStructuredCaseV2, publicRuntimeConfig } = require('../../lib/enforcement-grounded-ai');

module.exports = async function handler(request, response) {
  response.setHeader('Cache-Control', 'private, no-store');
  if (request.method === 'GET') {
    return response.status(200).json({
      service: 'visable-enforcement-extract',
      status: 'ok',
      mode: 'legal-aware-extraction-v2',
      runtime: publicRuntimeConfig(),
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

  const text = String(payload.text || '').trim();
  if (!text) return response.status(422).json({ detail: 'case text is required' });

  const assessmentDate = payload.assessmentDate || null;
  if (assessmentDate && !intake.valid(assessmentDate)) {
    return response.status(422).json({ detail: 'invalid assessmentDate' });
  }

  try {
    if(text.length>3000)return response.status(422).json({detail:'case too long'});
    const input = intake.read(text, assessmentDate);
    if(input.block)return response.status(422).json({detail:input.block});
    // Intake normalizes whitespace for dates and durations. Event polarity
    // also needs the original clause boundaries, including line breaks.
    const caseData = extractStructuredCaseV2(input.text, assessmentDate, text.normalize('NFKC'));
    if(input.expiry && caseData.violationCode==='OVERSTAY_ART25'){
      caseData.violationStartDate=input.expiry.start;
      caseData.violationEndDate=input.expiry.end;
      caseData.durationDays=1+(Date.parse(input.expiry.end)-Date.parse(input.expiry.start))/86400000;
      caseData.unknownFacts=caseData.unknownFacts.filter(x=>!['위반기간','위반 시작일'].includes(x));
      caseData.extractionWarnings.push('만료일은 빼고 다음 날부터 마지막 체류일까지 셌어요.');
    }
    if(caseData.violationCandidates?.length>1 && caseData.violationCandidates.includes('OVERSTAY_ART25')){
      // A duration for one event cannot be reused to price a different event.
      for(const k of ['durationDays','violationStartDate','violationEndDate'])delete caseData[k];
      if(!caseData.unknownFacts.includes('위반기간'))caseData.unknownFacts.push('위반기간');
    }
    return response.status(200).json({ case: caseData });
  } catch (error) {
    return response.status(422).json({ detail: error.message || 'case extraction failed' });
  }
};
