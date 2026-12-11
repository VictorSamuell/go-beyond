# Go Beyond

Organizador gratuito de prints com interface em português. Importa PNG, JPG e WebP, lê texto em português e inglês no computador, sugere coleções por palavras-chave e permite pesquisar, editar, favoritar e exportar a biblioteca.

## Abrir no Windows

Clique duas vezes em `iniciar.cmd` nesta pasta e acesse **http://127.0.0.1:5180**. O iniciador abre o app e o serviço de leitura local. Mantenha o terminal aberto; **Ctrl+C**, fechar o terminal ou executar **parar.cmd** encerra os leitores junto com o aplicativo. Fechar somente a aba do navegador não encerra o servidor. Nada foi adicionado à inicialização do Windows.

Neste PC, os dois leitores já estão instalados e validados offline. Para reinstalar, execute `instalar-leitores.cmd` (Python 3.11 e Node.js 24). Essa etapa baixa vários GB de pacotes e modelos gratuitos. Depois, a leitura funciona sem internet, sem conta e sem API paga. A instalação usa a RTX 4060 com PyTorch/CUDA; os modelos ficam em `.models` e o ambiente Python em `.venv-ocr`, dentro desta pasta.

Os modelos são carregados somente ao ler uma imagem. Após **120 segundos sem leitura** (mais até 10 segundos da verificação), o processo do modelo é encerrado e sua memória liberada. O botão **Liberar memória da IA** faz isso imediatamente. Enquanto o aplicativo estiver aberto, um serviço pequeno continua aguardando pedidos. A próxima leitura precisa carregar o modelo novamente.

## Primeiro uso

1. Clique em **Adicionar prints**, arraste imagens ou cole uma imagem com Ctrl+V fora dos campos de texto.
2. Aguarde a leitura. O primeiro print leva mais tempo para preparar o leitor.
3. Pesquise por palavras do print, título, nome do arquivo, coleção ou anotações. A busca ignora acentos e algumas palavras comuns; por exemplo, “aquele print sobre montar um PC”.
4. Abra um print para corrigir o título, texto e coleção ou escrever uma anotação.
5. Use **Exportar backup** regularmente. O arquivo contém imagens, textos, favoritos e anotações. **Restaurar backup** acrescenta os prints que ainda não existem, sem substituir os atuais.

## Como seus dados ficam guardados

- Os prints ficam no IndexedDB deste navegador, neste computador e endereço. Use sempre `http://127.0.0.1:5180`, o mesmo navegador e o mesmo perfil. `localhost`, outro navegador ou outra porta têm bibliotecas distintas.
- O app não envia prints para serviços externos. Os modelos e o motor OCR são servidos pelo servidor local após a instalação.
- Limpar dados do site, usar janela anônima ou trocar de computador pode remover ou deixar a biblioteca inacessível. O navegador também pode liberar espaço automaticamente; o app solicita armazenamento persistente, mas a decisão é do navegador. **Guarde backups fora do navegador.**
- Não há sincronização com celular nem leitura automática da galeria. A interface se adapta a telas pequenas, mas esta entrega é um app local para o navegador do PC, não um APK.

## Limites desta versão

- O modo Automático prioriza **PaddleOCR-VL 1.8**, escolhido pela melhor transcrição nos exemplos testados. **PaddleOCR (PP-OCRv6)** é a alternativa rápida. O **Leitor leve (Tesseract)** funciona no navegador quando o serviço Python está desligado. Fotos pequenas, nomes manuscritos, assinaturas e fórmulas podem precisar de correções, mesmo com o VL.
- As coleções são sugestões por palavras-chave. A busca usa termos, alguns sinônimos e ignora palavras comuns; não é uma conversa com um modelo de linguagem nem uma busca semântica completa.
- Até 20 MB e 40 megapixels por imagem. Imagens idênticas são detectadas pelo conteúdo (SHA-256).
- Exportação gera um arquivo JSON com imagens embutidas. A restauração aceita até 250 MB e 5.000 itens; bibliotecas grandes podem exceder o limite. Para esta primeira versão, mantenha backups abaixo desse limite e evite bibliotecas grandes. Ambos os processos usam memória proporcional ao tamanho do backup.

## Desenvolvimento e verificação

```powershell
npm.cmd ci
npm.cmd run dev
npm.cmd test
npm.cmd run build
```

Para o teste de navegador, mantenha o servidor na porta 5180 e execute `npm.cmd run test:e2e`. É necessário o Chromium do Playwright (`npx.cmd playwright install chromium` se ainda não estiver disponível). O teste cria dados somente em um perfil temporário, verifica OCR real sem acesso externo, busca, duplicatas, edição, persistência, favoritos, backup e exclusão.

Após mudar o código, rode `npm.cmd run build` para atualizar a versão aberta pelo iniciador.

Tecnologia: JavaScript, Vite, IndexedDB, FastAPI, [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) e [Tesseract.js](https://github.com/naptha/tesseract.js). Os pipelines completos PaddleOCR e PaddleOCR-VL usam o backend Transformers/PyTorch nativo no Windows. Modelos de português e inglês e motor WebAssembly do leitor leve são copiados para `public/ocr` pelo script de preparação. Esta pasta é um projeto independente do Media Saver.

## Identidade visual

Go Beyond é um nome provisório. A marca visível fica em src/brand.js; o título inicial e ícone da aba ficam em index.html e public/favicon.svg. Paleta inspirada nas referências enviadas: azul profundo, violeta, ciano, rosa e laranja, com bolhas translúcidas. O identificador interno recorte-library e o formato de backup recorte são mantidos para preservar os prints e backups antigos.

## Leitura aprimorada (v2)

O Leitor leve usa modelos best_int locais em português e inglês, compara orientações, contraste e segmentação. A opção Tipo de imagem se aplica a esse leitor. A opção Girar para leitura funciona também com os leitores Paddle. O original é sempre preservado.

## Comparar os leitores

Abra um print e clique em **Comparar PaddleOCR e PaddleOCR-VL**. Eles executam um por vez, para limitar o uso de GPU. Compare os textos e clique em **Usar este resultado**; depois, **Salvar alterações**. Prints existentes mantêm a transcrição antiga até você reler e salvar. Você também pode escolher um leitor específico no detalhe ou na seleção geral para novas importações.

O VL reconhece a estrutura da página e pode transcrever fórmulas como LaTeX, mas pode omitir ou interpretar incorretamente símbolos. A saída é texto editável; tabelas usam células separadas por tabulação, e imagens internas do documento não viram links quebrados. Não executamos HTML produzido pelo modelo. A confiança interna do PaddleOCR não é uma medida de precisão; o VL não fornece porcentagem de confiança.

Resultados medidos neste PC e limitações estão em `COMPARACAO-OCR.md`. Para repetir a comparação offline com controles sintéticos: `.venv-ocr\Scripts\python.exe -m backend.compare`. Para incluir os exemplos, acrescente os dois caminhos das capturas (folha e certificado), pois o script usa recortes específicos delas.

## Serviço local

O app usa `127.0.0.1:5180` e o serviço Python `127.0.0.1:5182`, sem exposição na rede doméstica. `npm.cmd run dev` inicia ambos para desenvolvimento; `npm.cmd start` usa a versão já compilada. Depois de alterar o código, execute `npm.cmd run build` antes de usar `iniciar.cmd`.

Durante a inferência, o worker usa os modelos em cache, modo offline das bibliotecas e bloqueio de conexões Python para fora do computador. Os arquivos temporários de leitura ficam em `.runtime` e são removidos ao concluir, falhar ou cancelar a requisição. Fechar abruptamente o app pode deixar um temporário nessa pasta. A biblioteca continua no IndexedDB, no endereço e perfil de navegador habituais.

Validação adicional: `.venv-ocr\Scripts\python.exe -m unittest backend.test_api backend.test_text_output`, `node tests/readers-browser.mjs` (interface com respostas controladas) e `node tests/local-service.mjs` (inferência real, liberação e encerramento; exige portas 5180/5182 livres). `node tests/run-browser.mjs` verifica o fluxo antigo com Tesseract em um perfil temporário na porta 5181. Nenhum desses testes acessa a biblioteca do seu perfil pessoal.

