from unittest import TestCase

from .context_fields import extract_context, price_cents


class ContextFieldsTest(TestCase):
    def test_total(self):
        self.assertEqual(price_cents('R$ 1.234,56'), 123456)
        self.assertEqual(price_cents('299.90'), 29990)
        for value in ['10x R$ 30,00', '5 a 10', '-2', None, {}, 299]:
            self.assertIsNone(price_cents(value))

    def test_offer(self):
        self.assertEqual(extract_context(dict(kind='offer', title='SSD 1 TB', price='R$ 299,90')),
                         dict(kind='offer', product='SSD 1 TB', cents=29990))
        for name in ['À vista', 'PIX', 'R$ 200', None, []]:
            self.assertEqual(extract_context(dict(kind='offer', product=name, price='300')), dict(kind='offer'))
        doc = extract_context(dict(kind='offer', product='SSD', price='100', document='Nota fiscal'))
        self.assertNotIn('cents', doc)

    def test_valid_reminders(self):
        dates = ['2030-02-29', '2030-03-15', '2030-03-15', '03/10', {}, None]
        self.assertEqual(extract_context(dict(reminders=dates)), dict(days=['2030-03-15']))
