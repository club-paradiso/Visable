import json
import unittest
from urllib.parse import parse_qs, urlparse
from unittest.mock import patch

from services.enforcement_case_bridge import (
    QUERIES, cached_official_case_bodies, retrieve_official_case_bodies, _cache,
)
from services.grounding_config import GroundingConfig
from services.law_tools import LawHttpResponse

CODE = 'OVERSTAY_ART25'
SECRET = 'synthetic-bridge-secret'


def response(data):
    return LawHttpResponse(True, 200, json.dumps(data, ensure_ascii=False))


class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.cfg = GroundingConfig(law_api_oc=SECRET)
        self.calls = []

    def transport(self, url, timeout):
        parsed = urlparse(url)
        self.assertEqual(parsed.scheme, 'https')
        self.assertEqual(parsed.hostname, 'www.law.go.kr')
        params = {k: v[0] for k, v in parse_qs(parsed.query).items()}
        self.assertEqual(params.pop('OC'), SECRET)
        self.calls.append((parsed.path, params))
        target = params['target']
        if 'query' in params:
            ids = range(1, 7) if target == 'prec' else range(11, 17)
            key = '판례일련번호' if target == 'prec' else '행정심판재결례일련번호'
            return response({'totalCnt': '6', 'rows': [{key: str(i)} for i in ids]})
        key = '판례정보일련번호' if target == 'prec' else '행정심판례일련번호'
        body = '판례내용' if target == 'prec' else '이유'
        return response({'record': {key: params['ID'], body: '공식 사례 ' + SECRET,
                                    'rawDebug': SECRET, '사건명': '가상 사례'}})

    def retrieve(self, transport=None):
        return retrieve_official_case_bodies(CODE, config=self.cfg, transport=transport or self.transport)

    def test_bounded_fixed_queries_and_safe_projection(self):
        result = self.retrieve()
        self.assertEqual(result['status'], 'ok')
        self.assertEqual(len(result['documents']), 6)
        self.assertEqual(len(self.calls), 9)
        search = [p for _, p in self.calls if 'query' in p]
        self.assertCountEqual([p['query'] for p in search], [*QUERIES[CODE], QUERIES[CODE][0] + ' 범칙금'])
        self.assertTrue(all(set(p) == {'target', 'type', 'search', 'query', 'display', 'sort'} for p in search))
        self.assertNotIn(SECRET, json.dumps(result))
        self.assertNotIn('rawDebug', json.dumps(result))
        self.assertEqual(result['source'], 'law.go.kr')
        self.assertEqual(result['violationCode'], CODE)

    def test_official_empty_and_denial_not_equivalent(self):
        empty = self.retrieve(lambda *_: response({'totalCnt': '0'}))
        self.assertEqual(empty['status'], 'ok')
        self.assertEqual(empty['documents'], [])
        denial = self.retrieve(lambda *_: response({'result': 'error', 'msg': '사용자 정보 검증 실패'}))
        self.assertEqual(denial['status'], 'unavailable')
        self.assertTrue(denial['failures'])

    def test_mismatched_id_and_incomplete_body_rejected(self):
        def transport(url, timeout):
            if 'lawService' in url:
                return response({'판례정보일련번호': '999', '판례내용': '가상 판례'})
            return self.transport(url, timeout)
        result = self.retrieve(transport)
        self.assertEqual(result['documents'], [])
        self.assertEqual(result['status'], 'unavailable')

    def test_partial_appeal_failure(self):
        def transport(url, timeout):
            if 'target=decc' in url:
                return LawHttpResponse(False, 403)
            return self.transport(url, timeout)
        result = self.retrieve(transport)
        self.assertEqual(result['status'], 'partial')
        self.assertEqual(result['failures'], ['access'])
        self.assertEqual(len(result['documents']), 4)

    def test_missing_config_and_invalid_code_fail_closed(self):
        with self.assertRaises(ValueError):
            retrieve_official_case_bodies('user supplied text', config=self.cfg, transport=self.transport)
        result = retrieve_official_case_bodies(CODE, config=GroundingConfig(), transport=self.transport)
        self.assertEqual(result['status'], 'unavailable')
        self.assertEqual(self.calls, [])

    def test_cache_isolated_from_mutating_caller(self):
        _cache.clear()
        result = {'status': 'ok', 'documents': [1]}
        try:
            with patch('services.enforcement_case_bridge.retrieve_official_case_bodies', return_value=result) as fetch:
                cached_official_case_bodies(CODE)['documents'].clear()
                self.assertEqual(cached_official_case_bodies(CODE)['documents'], [1])
                fetch.assert_called_once_with(CODE)
        finally:
            _cache.clear()
