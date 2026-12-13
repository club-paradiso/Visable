"""Run from the repository root. No network, no database and no model calls.

Target: reduce warm packet + serialization median by >=10%, same output digest;
the task list requests multiple procedures for one status. Cold runs reset the
module caches only; they do not flush the OS cache or include Python startup.
"""
import hashlib
import json
from pathlib import Path
import platform
import statistics
import sys
from time import perf_counter_ns

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'backend'))
from services import procedure_packet_builder as packets
from services import document_labels
import structured_requirements as structured


def run():
    codes = ['D-2-1', 'F-6-1', 'F-4', 'E-7-1']
    result = {'python': platform.python_version(), 'system':platform.system(), 'statuses': codes,
              'columns_ms': ['load_visa', 'load_structured', 'build', 'serialize', 'total']}
    for phase, count in [('cold', 8), ('warm', 100)]:
        samples = []
        for _ in range(count):
            if phase == 'cold':
                packets.reset_cache_for_tests()
                structured.reset_cache_for_tests()
                document_labels.reset_cache_for_tests()
            a = perf_counter_ns()
            packets._load_visa_index()
            b = perf_counter_ns()
            structured._load_raw()
            c = perf_counter_ns()
            built = [packets.build_available_packets_for_status(code) for code in codes]
            d = perf_counter_ns()
            buf = json.dumps(built, ensure_ascii=False).encode('utf8')
            e = perf_counter_ns()
            samples.append([round(x / 1e6, 4) for x in (b-a, c-b, d-c, e-d, e-a)])
        result[phase] = samples
        result[phase+'_median'] = [statistics.median(column) for column in zip(*samples)]
        result[phase+'_digest'] = hashlib.sha256(buf).hexdigest()
    print(json.dumps(result, indent=1))

if __name__ == '__main__':
    run()
