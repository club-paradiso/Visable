"""Optional tests for the CPU-only isolated-code lab. No speech binaries required."""
from importlib.util import find_spec
import unittest


@unittest.skipUnless(all(find_spec(dep) for dep in ("numpy", "scipy", "sklearn")),
                     "optional code lab dependencies unavailable")
class CodeLabTests(unittest.TestCase):
    def setUp(self):
        import code_lab
        self.lab = code_lab

    def test_new_code_is_never_a_training_target(self):
        for lang, phrases in self.lab.NEAR_MISSES.items():
            self.assertFalse(set(phrases).intersection(self.lab.PHRASES[lang]))
            with self.assertRaisesRegex(ValueError, "evaluation only"):
                self.lab.partition(lang, (), True, set(), stress=True)

    def test_distance_can_only_veto(self):
        lab = self.lab
        vectors = lab.np.array([[1., 0.], [0., 1.]])
        xs = [[1., 0.], [0., 1.], [1., 1.], [1., 0.]]
        got = lab.constrain(vectors, ["D-2", "F-4"], {"D-2": .1}, xs,
                            ["D-2", "D-2", "D-2", lab.REJECT])
        self.assertEqual(got, ["D-2", lab.REJECT, lab.REJECT, lab.REJECT])

    def test_training_neighbors_exclude_the_same_utterance(self):
        lab = self.lab
        vectors, labels = [], []
        for i, code in enumerate(lab.CODES):
            for delta in (0., .1):
                v = lab.np.zeros(len(lab.CODES) + 1)
                v[i], v[-1] = 1., delta
                for _ in lab.CHANNELS:
                    vectors.append(v)
                    labels.append(code)
        bounds = lab.limits(lab.np.stack(vectors), labels)
        for code in lab.CODES:
            self.assertAlmostEqual(bounds[code], 1 - 1 / (1.01 ** .5))

    def test_unknowns_are_in_the_denominator(self):
        lab = self.lab
        scores = lab.score(["D-2", "E-7", "F-4", lab.REJECT, lab.REJECT],
                           ["D-2", lab.REJECT, "F-5", lab.REJECT, "E-7"])
        self.assertEqual(scores, dict(known=3, correct=1, withheld=1, wrong_code=1,
                                      control=2, false_accept=1))
