import unittest
from .text_output import editable_text

class TextOutputTests(unittest.TestCase):
    def test_layout_and_formula(self):
        text = editable_text('# Título\n<div><img src="imgs/x.jpg" /></div>\n<table><tr><td>A</td><td>B</td></tr><tr><td>1</td><td>2</td></tr></table>\n $x < y$ &amp; $\\alpha$')
        self.assertNotIn('imgs/', text); self.assertNotIn('<td', text)
        self.assertIn('A\tB', text); self.assertIn('1\t2', text)
        self.assertIn('$x < y$ & $\\alpha$', text); self.assertTrue(text.startswith('Título'))

if __name__ == '__main__': unittest.main()
