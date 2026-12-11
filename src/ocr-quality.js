// Scores select OCR candidates; they are not probabilities of correctness.
export function linesOf(data) {
  return (data.blocks || []).flatMap(block => (block.paragraphs || []).flatMap(paragraph => paragraph.lines || []));
}
export function cleanText(text) {
  return text.split('\n').map(line => line.trim()).filter(line => /[\p{L}\p{N}]/u.test(line)).join('\n').trim();
}
export function evaluate(data) {
  const text = cleanText(data.text || '');
  const words = text.match(/[\p{L}\p{N}]{2,}/gu) || [];
  const letters = (text.match(/[\p{L}\p{N}]/gu) || []).length;
  const ratio = letters / Math.max(1, text.replace(/\s/g, '').length);
  const confidence = Number.isFinite(data.confidence) ? data.confidence : 0;
  const useful = words.filter(word => word.length >= 3).length;
  return { text, confidence, useful, score: text ? confidence * (.55 + .45 * ratio) + Math.min(18, Math.log2(1 + useful) * 3) : 0 };
}
export function resultFrom(data, angle, passes) {
  const scored = evaluate(data);
  const allLines = linesOf(data);
  const titleLines = allLines.map(line => ({ text: cleanText(line.text || ''), confidence: line.confidence || 0, height: (line.bbox?.y1 || 0) - (line.bbox?.y0 || 0) }))
    .filter(line => line.confidence >= 60 && line.text.length >= 5 && line.text.length <= 120 && (line.text.match(/\p{L}/gu) || []).length / line.text.length > .65);
  titleLines.sort((a, b) => b.height - a.height);
  return {
    text: scored.text,
    confidence: Math.round(scored.confidence),
    needsReview: scored.confidence < 75 || scored.useful < 3,
    rotation: angle,
    suggestedTitle: titleLines[0]?.text.slice(0, 90) || '',
    passes,
    version: 2,
  };
}
