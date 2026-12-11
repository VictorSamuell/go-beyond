"""Convert the VL export to editable text, preserving formulas and table cells."""
import html
import re

def editable_text(markdown):
    text = re.sub(r'<img\b[^>]*>', '', markdown, flags=re.I)
    text = re.sub(r'!\[[^\]]*\]\([^\n]*\)', '', text)
    text = re.sub(r'</(?:td|th)\s*>\s*<(?:td|th)\b[^>]*>', '\t', text, flags=re.I)
    text = re.sub(r'</?(?:div|p|table|tr|thead|tbody|tfoot|br)\b[^>]*>', '\n', text, flags=re.I)
    text = re.sub(r'</?(?:td|th|span|b|strong|i|em)\b[^>]*>', '', text, flags=re.I)
    text = re.sub(r'^#{1,6}\s+', '', text, flags=re.M)
    text = html.unescape(text)
    text = '\n'.join(line.strip() for line in text.splitlines())
    return re.sub(r'\n{3,}', '\n\n', text).strip()
