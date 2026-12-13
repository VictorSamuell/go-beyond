import { describeImage } from './ocr.js';

export function visualFields(item, escape) {
  return `<section class="visual-section" aria-label="Descrição da imagem"><h3>O que tem nesta imagem?</h3><p>Objetos, cores e detalhes que ajudam você a encontrar esta imagem depois.</p><label>Descrição visual<textarea name="description" rows="3" maxlength="2000" placeholder="Descreva a imagem ou peça ajuda à IA local.">${escape(item.description || '')}</textarea></label><label>Etiquetas<input name="tags" maxlength="740" value="${escape((item.tags || []).join(', '))}" placeholder="Ex.: mangueira, transparente, rolo"></label><p>Separe as etiquetas por vírgulas. Sugestões da IA podem errar; revise os detalhes.</p><div class="visual-actions"><button type="button" id="describe-image" class="secondary">Descrever imagem</button><button type="button" id="cancel-description" class="secondary" hidden>Cancelar descrição</button><button type="button" id="use-visual-title" class="text-button" hidden>Usar título sugerido</button></div><p id="visual-status" role="status"></p></section>`;
}

export function bindVisualFields({ item, lock, onResult, form }) {
  const button = form.querySelector('#describe-image');
  const cancel = form.querySelector('#cancel-description');
  const useTitle = form.querySelector('#use-visual-title');
  const status = form.querySelector('#visual-status');
  const description = form.elements.description;
  const tags = form.elements.tags;
  button.onclick = async () => {
    const controller = new AbortController();
    lock(true); cancel.hidden = false; cancel.disabled = false;
    description.readOnly = tags.readOnly = true;
    cancel.onclick = () => { controller.abort(); status.textContent = 'Cancelando descrição…'; cancel.disabled = true; };
    try {
      const result = await describeImage(item.blob, message => { status.textContent = message; }, { signal: controller.signal, rotation: form.querySelector('#ocr-rotation').value });
      if (controller.signal.aborted) return;
      description.value = result.description; tags.value = result.tags.join(', ');
      onResult(result);
      useTitle.hidden = !result.suggestedTitle;
      useTitle.textContent = result.suggestedTitle ? `Usar título: ${result.suggestedTitle}` : 'Usar título sugerido';
      useTitle.onclick = () => { form.elements.title.value = result.suggestedTitle; };
      status.textContent = 'Descrição pronta. Revise e salve as alterações para incluir na busca.';
    } catch (error) {
      status.textContent = controller.signal.aborted ? 'Descrição cancelada. O conteúdo anterior foi mantido.' : error.message;
    } finally {
      description.readOnly = tags.readOnly = false;
      cancel.hidden = true; lock(false);
    }
  };
}
