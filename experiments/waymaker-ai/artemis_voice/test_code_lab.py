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

    def test_new_inventory_excludes_unseen_and_does_not_relabel_original(self):
        import subtype_lab as extra
        for lang in extra.ADDITIONAL:
            words = extra.phrases(lang)
            self.assertEqual(len(set(words)), len(words))
            self.assertFalse(set(words) & set(extra.UNSEEN[lang]))
            self.assertEqual(extra.CODES[6:], ("D-2-1", "D-2-2", "F-4-2", "E-7-1"))
            self.assertEqual(len(self.lab.CODES), 6)

    def test_suffix_can_only_reject(self):
        import suffix_lab
        lab = self.lab
        origin = lab.np.eye(2, 64)
        x = lab.np.repeat(origin, 8, axis=0)
        labels = ["D-2"] * 8 + ["F-4"] * 8
        self.assertEqual(suffix_lab.suffix_veto(x, labels, origin, ["F-4", lab.REJECT], ["D-2", "F-4"]),
                         [lab.REJECT, lab.REJECT])

    def test_suffix_radius_is_capped_by_nearest_impostor(self):
        import suffix_lab
        lab = self.lab
        # D-2 suffixes spread over eight source recordings (one CHANNELS
        # block each) make the genuine radius wide (cosine distance 1),
        # while F-4 sits almost on top of one D-2 suffix. A suffix
        # identical to F-4 must not pass as D-2 just because the genuine
        # radius is wide; a genuine D-2 suffix still passes.
        basis = lab.np.eye(64)
        impostor = basis[0] + 0.01 * basis[1]
        rows, labels = [], []
        for i in range(8):
            rows += [basis[i]] * len(lab.CHANNELS)
            labels += ["D-2"] * len(lab.CHANNELS)
        for _ in range(8):
            rows += [impostor] * len(lab.CHANNELS)
            labels += ["F-4"] * len(lab.CHANNELS)
        samples = lab.np.stack([impostor, basis[3]])
        self.assertEqual(
            suffix_lab.suffix_veto(lab.np.stack(rows), labels, samples,
                                   ["D-2", "D-2"], ["D-2", "F-4"]),
            [lab.REJECT, "D-2"])

    def test_suffix_without_cross_recording_evidence_rejects(self):
        import suffix_lab
        lab = self.lab
        # One source recording per class: every genuine distance is masked,
        # so there is nothing to calibrate a radius from and the veto
        # fails closed. A class with no training suffix at all must also
        # reject instead of raising.
        origin = lab.np.eye(2, 64)
        x = lab.np.repeat(origin, len(lab.CHANNELS), axis=0)
        labels = ["D-2"] * len(lab.CHANNELS) + ["F-4"] * len(lab.CHANNELS)
        samples = lab.np.stack([origin[1], origin[0], origin[0]])
        self.assertEqual(
            suffix_lab.suffix_veto(x, labels, samples, ["D-2", "D-2", "E-7"],
                                   ["D-2", "F-4", "E-7"]),
            [lab.REJECT, lab.REJECT, lab.REJECT])
