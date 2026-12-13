// Exercise the shipped same-origin functions in-process. The only branch
// replaced by a fixture is the external prediction, never used on initial load.
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const extract = require('../../../api/enforcement/extract.js');
const analyze = require('../../../api/enforcement/analyze.js');

export async function localEnforcement(page, {prediction, afterBaseline, onExtract} = {}) {
  const requests = [];
  await page.route('**/api/enforcement/*', async route => {
    const request = route.request();
    const kind = request.url().split('/').pop();
    const body = request.postDataJSON();
    requests.push({kind, body});
    if (kind === 'extract' && onExtract) return onExtract(route, body);
    if (kind === 'analyze' && body.includePrediction) {
      if (prediction) return prediction(route, body);
      return route.abort();
    }
    const handler = kind === 'extract' ? extract : analyze;
    const response = {
      setHeader() {},
      status(value){ this.code = value; return this; },
      json(value){ this.data = value; return this; }
    };
    await handler({method: 'POST', body: {...body, baselineOnly:true}}, response);
    if (afterBaseline && kind === 'analyze') afterBaseline(response.data);
    return route.fulfill({status:response.code, json:response.data});
  });
  return requests;
}
