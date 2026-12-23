"""Guard auxiliary rewrites against changing the exam content or option meaning."""
import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('plain', ROOT / 'scripts/refresh-plain-language.py')
plain = importlib.util.module_from_spec(spec)
spec.loader.exec_module(plain)


class PlainLanguageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.banks = {bank: json.loads((ROOT / 'public' / f'{bank}.js').read_text().split(']=', 1)[1].strip().removesuffix(';')) for bank in plain.BANKS}
        cls.rows = json.loads((ROOT / 'public/plain.js').read_text().split('=', 1)[1].strip().removesuffix(';'))
        cls.overrides = json.loads((ROOT / 'data/plain-language-rewrites.json').read_text())

    def test_complete_and_idempotent(self):
        result, stats = plain.refresh(self.banks, self.rows, self.overrides)
        self.assertEqual(result, self.rows)
        self.assertEqual(stats['changed'], 0)
        self.assertEqual(sum(map(len, result.values())), 3872)
        for bank, questions in self.banks.items():
            self.assertEqual(len(questions), len(result[bank]))
            for q, row in zip(questions, result[bank]):
                self.assertEqual(len(q['choices']), len(row[1]))

    def test_every_curated_rewrite_still_matches_its_source(self):
        for rewrite in self.overrides:
            bank, number = rewrite['reference'].split(':')
            q = self.banks[bank][int(number) - 1]
            self.assertEqual(plain.signature(q), rewrite['signature'], rewrite['reference'])
            self.assertEqual(plain.digits(q['stem']), plain.digits(rewrite['stem']))
            if 'choices' in rewrite:
                self.assertEqual(len(q['choices']), len(rewrite['choices']))
                for original, rewritten in zip(q['choices'], rewrite['choices']):
                    self.assertEqual(plain.digits(original), plain.digits(rewritten))

    def test_wrong_options_stay_wrong_and_do_not_disclose_answers(self):
        stem, choices, note = self.rows['car-new'][1045]
        self.assertIn('圆形红灯', choices[0])
        self.assertIn('就可以左转', choices[0])
        self.assertIn('一起亮', choices[2])
        self.assertIn('才能左转', choices[2])
        self.assertIn('非保护左转', stem)
        self.assertNotIn('正确答案', stem + ''.join(choices) + note)
        self.assertIn('不超过5分钟', self.rows['car-new'][1004][1][2])
        self.assertIn('30公里以下', self.rows['car-new'][1004][1][3])
        self.assertIn('不对', self.rows['car-new'][1101][0])
        self.assertIn('两句', self.rows['car-new'][1101][0])

    def test_legal_distinctions_are_not_erased(self):
        self.assertIn('临时停车', self.rows['car-new'][1067][1][0])
        self.assertIn('驻车', self.rows['car-new'][1067][1][0])
        self.assertIn('不要求处罚', self.rows['car-new'][1071][1][3])
        self.assertIn('必须', self.rows['car-new'][1130][1][1])
        self.assertEqual(plain.simplify('“暂时停车”是指让车轮停下来。'), '“暂时停车”是指让车轮停下来。')

    def test_rewrites_apply_by_content_rather_than_shared_question_number(self):
        q = self.banks['car-new'][1045]
        changed = dict(q, stem=q['stem'] + '（另一个题目）')
        self.assertNotEqual(plain.signature(q), plain.signature(changed))
        self.assertNotEqual(self.rows['car-new'][22][0], self.rows['car-old'][22][0])


if __name__ == '__main__':
    unittest.main()
