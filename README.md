# Go Beyond

Organizador gratuito de prints com interface em português. Importa PNG, JPG e WebP, extrai texto, descreve objetos e cenas no computador e permite pesquisar, editar, favoritar e exportar a biblioteca. A busca inclui descrições e etiquetas, mesmo quando a imagem não tem texto.

## Duas edições

- **Go Beyond Local** abre com `iniciar.cmd`, usa a biblioteca privada do navegador e a IA deste PC.
- **Go Beyond Cloud** tem login, sincronização e IA por consumo. Teste a prévia com `iniciar-cloud.cmd` em [127.0.0.1:5184](http://127.0.0.1:5184). A prévia roda neste PC com SQLite e Qwen local e não usa sua conta AWS. Para encerrar, execute `parar-cloud.cmd`.

Consulte o [guia da Cloud](CLOUD.md) para testar as contas, transferir dados de forma opcional e preparar a publicação. O restante deste guia descreve a edição Local.

## Capturar no Chrome

1. Com a edição Local ou a prévia Cloud em execução, abra `chrome://extensions` no Chrome. Ative **Modo do desenvolvedor**, clique em **Carregar sem compactação** e escolha a pasta [extension](extension), onde está o arquivo `manifest.json`. Fixe o ícone do Go Beyond. Ao atualizar o código da extensão, use o botão de recarregar dela nessa página.
2. Numa página HTTP ou HTTPS, clique no ícone ou use **Alt + Shift + G** para capturar a parte visível. Configure o atalho em `chrome://extensions/shortcuts` se estiver em uso. Para pegar uma imagem específica, clique nela com o botão direito e escolha **Salvar imagem no Go Beyond**. Imagens protegidas contra leitura entre sites podem usar o recorte visível como alternativa.
3. Revise o conteúdo, arraste sobre a prévia para recortar e confira o título e o link. A extensão remove o fragmento e alguns parâmetros de rastreamento e acesso. Ainda pode haver dados privados no endereço. Apague o link se necessário. Selecione o destino e clique em **Salvar no Go Beyond**. Se a Cloud pedir login, entre e volte à aba da captura para concluir.
4. A extensão usa a aba ativa quando acionada e acesso ao endereço de loopback para entregar ao Go Beyond. Os destinos são o Local em 5180 e a prévia em 5184. Use o mesmo perfil do Chrome para localizar a biblioteca Local. Abra só uma conta Cloud por vez. As preferências de leitura da aba de destino se aplicam. Ative **Extrair texto** na Cloud para detectar preços e datas dentro das imagens. A prévia não publicada não usa AWS.

O Chrome mantém a captura temporariamente em memória durante a revisão. Uma imagem idêntica mantém a origem anterior se já tiver uma. Capturas repetidas não criam cópias. Se o servidor estiver desligado, mantenha a aba de revisão aberta e inicialize o Go Beyond antes de tentar de novo.

[Como carregar uma extensão local no Chrome](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)

## Organizar a biblioteca

Abra um print e expanda **Organizar** para corrigir sugestões, incluir um link ou preencher dados à mão. As sugestões usam o título, o texto reconhecido, a descrição e as anotações. Todas as edições fazem parte do backup. A análise pode errar e depende da qualidade da transcrição.

- **Compras** reúne a coleção Compras e produtos detectados. O comparador considera um preço em reais por print. Use o mesmo nome de produto para agrupar ofertas da mesma versão e confira o valor à vista. Para ofertas diferentes em uma só tela, faça um recorte por oferta. A comparação considera os preços salvos, sem consultar lojas. A lista de desejos pode ser ajustada individualmente.
- **Lembretes** agrupa datas associadas a eventos, vencimentos e provas. Datas sem ano usam o ano da captura. É possível escolher uma data manual ou desativar a sugestão. Concluir um print marca todas as suas datas. O botão **Calendário** exporta um arquivo ICS com alarme para o dia anterior. Importe no calendário e confirme se ele aceitou o alerta. O site não envia notificações em segundo plano.
- **Documentos** reúne certificados, boletos, notas e comprovantes. É uma classificação da biblioteca, sem senha ou criptografia adicional.
- **Links e QR** reúne origens e endereços HTTP/HTTPS do texto. A leitura local recupera o primeiro QR legível por imagem, com até 2.048 caracteres. Outros conteúdos aparecem como texto. Em prints antigos, use o botão de procurar QR Codes. Na Cloud esse processo baixa originais e sincroniza os resultados. Confira os destinos antes de abrir.
- **Buscar por imagem** ordena a biblioteca por cor, composição e contornos sem salvar a consulta. Na Cloud usa miniaturas. Para pesquisar pelo significado, use a busca textual com as descrições do Qwen.

Para os testes de navegador, rode os builds das duas edições, depois `node tests/tools-browser.mjs`, `node tests/extension.mjs` e `npm run test:cloud` em sequência. O teste da extensão usa um perfil temporário do Chromium e chama a lógica de captura da imagem por meio do service worker.

## Abrir no Windows

Clique duas vezes em `iniciar.cmd` nesta pasta e acesse **http://127.0.0.1:5180**. O iniciador abre o app e o serviço de leitura local. Mantenha o terminal aberto; **Ctrl+C**, fechar o terminal ou executar **parar.cmd** encerra os leitores junto com o aplicativo. Fechar somente a aba do navegador não encerra o servidor. Nada foi adicionado à inicialização do Windows.

Neste PC, os dois leitores já estão instalados e validados offline. Para reinstalar, execute `instalar-leitores.cmd` (Python 3.11 e Node.js 24). Essa etapa baixa vários GB de pacotes e modelos gratuitos. Depois, a leitura funciona sem internet, sem conta e sem API paga. A instalação usa a RTX 4060 com PyTorch/CUDA; os modelos ficam em `.models` e o ambiente Python em `.venv-ocr`, dentro desta pasta.

Os modelos são carregados somente ao ler uma imagem. Após **120 segundos sem leitura** (mais até 10 segundos da verificação), o processo do modelo é encerrado e sua memória liberada. O botão **Liberar memória da IA** faz isso imediatamente. Enquanto o aplicativo estiver aberto, um serviço pequeno continua aguardando pedidos. A próxima leitura precisa carregar o modelo novamente.

## Primeiro uso

1. Clique em **Adicionar prints**, arraste imagens ou cole uma imagem com Ctrl+V fora dos campos de texto.
2. Aguarde a leitura. O primeiro print leva mais tempo para preparar o leitor.
3. Pesquise por palavras do print, descrição visual, etiquetas, título, nome do arquivo, coleção ou anotações. A busca ignora acentos e algumas palavras comuns; por exemplo, “aquele print sobre montar um PC” ou “mangueira transparente”.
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

## Conversar com a biblioteca

No topo da página, clique em **Conversar com a biblioteca**. Pergunte, por exemplo, “Quais peças de PC eu salvei e quanto custam juntas?” e depois “Qual delas é mais barata?”. A busca começa com todos os prints deste navegador, independentemente da coleção ou filtro aberto. Para imagens sem texto, use **Descrever pendentes** primeiro ou acrescente etiquetas.

O navegador procura termos, variações e alguns sinônimos nos títulos, nomes dos arquivos, coleções, textos reconhecidos, descrições, etiquetas e anotações. Ele seleciona até seis trechos por pergunta (até 1.300 caracteres por print). A janela mostra a quantidade de resultados, os trechos enviados e a opção **Abrir print original**. A numeração das fontes vale para cada resposta. Sem correspondência, o chat pede outra palavra. Para perguntas gerais, os prints mais recentes têm preferência.

O Qwen instalado recebe os trechos e até três trocas recentes pelo serviço local. Nenhuma imagem é enviada nessa consulta. Para analisar detalhes visuais, abra o original e use **Conversar com o print**. A busca por palavras pode deixar de fora resultados relevantes e os trechos podem estar incompletos. Confira referências, valores e cálculos antes de usar a resposta. **Limpar** ou fechar a janela descarta a conversa.

Após atualizar, execute `npm.cmd run build` e reinicie pelo `iniciar.cmd`. O chat usa a mesma instalação da descrição visual. Para testar, use `npm.cmd test`, `.venv-ocr\Scripts\python.exe -m unittest backend.test_library_chat` e `node tests/library-chat-browser.mjs` (perfil temporário, respostas simuladas e porta 5181 livre).

## Conversar com um print

Abra um print e selecione **Conversar com o print**. Escreva uma pergunta e pressione **Enter** ou use uma das sugestões. **Shift+Enter** quebra a linha. Você pode pedir um resumo, tirar dúvidas de um exercício ou perguntar sobre um objeto numa foto sem texto. Use **Cancelar** para interromper uma resposta e **Limpar conversa** para começar de novo.

A conversa usa o mesmo Qwen3-VL das descrições, mesmo com **Descrever novas imagens** desmarcado. Se já instalou a descrição visual, basta reiniciar o app após atualizar. O Qwen só roda quando solicitado. O primeiro pedido pode levar mais tempo para carregar o modelo. Cancelar uma geração também descarrega o modelo.

Cada pergunta inclui a imagem atual, até os primeiros 4.000 caracteres do campo **Texto reconhecido** (inclusive correções em edição) e até três pares de perguntas e respostas recentes. A pergunta tem limite de 1.000 caracteres. Cada resposta anterior contribui com até 1.500 caracteres. O modelo pode errar, especialmente com contas e letras pequenas. Confira os dados na imagem. O chat não consulta outros prints, suas anotações nem a internet.

Trocar entre **Detalhes** e a conversa mantém o histórico enquanto o print estiver aberto. Ao fechar o print ou recarregar a página, a conversa é descartada. Para guardar uma pergunta e a resposta, clique em **Adicionar às anotações** e depois em **Salvar alterações**. O trecho salvo entra na busca e nos backups junto com as anotações.

Testes do chat após compilar o app: `.venv-ocr\Scripts\python.exe -m unittest backend.test_chat` e `node tests/chat-browser.mjs` (navegador temporário com respostas controladas na porta 5181).

## Descrição visual e busca por objetos

A opção **Descrever novas imagens** cria automaticamente uma descrição curta em português e até 12 etiquetas. O OCR é salvo primeiro; se a análise visual falhar, a imagem e o texto continuam na biblioteca. Em lotes, todas as leituras OCR acontecem antes das descrições para reduzir a troca de modelos na GPU. Desmarque essa opção para importar apenas com OCR.

Para descrever imagens antigas em lote, abra **Todos os prints** ou limite os resultados por coleção, favoritos ou busca. Quando o serviço de descrição estiver disponível, **Descrever pendentes** aparece abaixo da busca com a quantidade de prints sem descrição. O lote usa os resultados do momento do clique, mesmo com **Descrever novas imagens** desmarcado. Ele só usa o modelo de visão, preserva títulos, textos e anotações e acrescenta etiquetas até o limite de 12, mantendo as existentes.

Cada resultado é salvo assim que fica pronto. Use **Parar lote** para interromper a análise atual e a fila. Depois, clique em **Descrever pendentes** para tentar novamente os itens sem descrição, inclusive os que falharam. O processamento em lote começa apenas quando você clica.

Para descrever um print individualmente, abra o detalhe, clique em **Descrever imagem**, revise os campos **Descrição visual** e **Etiquetas** e clique em **Salvar alterações**. Você pode escrever esses campos manualmente, cancelar uma análise e aplicar o título sugerido separadamente. A descrição não substitui o texto reconhecido nem suas anotações. Descrições e etiquetas são incluídas no backup; arquivos de backup antigos continuam aceitos.

Instalação em outro PC: prepare os leitores com `instalar-leitores.cmd` e execute **instalar-descricao.cmd**. A instalação baixa os pesos oficiais do [Qwen3-VL-4B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct), sob licença Apache 2.0, e verifica os hashes SHA-256 dos pesos. São aproximadamente 8,9 GB de pesos no disco, além do ambiente Python. A revisão está fixada em `backend/vision.py`. Não é preciso criar conta ou contratar API.

Na GPU NVIDIA, o modelo usa quantização NF4 de 4 bits com bitsandbytes para reduzir o uso de memória. O caminho de CPU existe, mas usa float32, pode consumir mais de 16 GB de RAM e é bem mais lento. O teste local é feito na RTX 4060 de 8 GB. OCR e visão compartilham a mesma fila e somente um modelo fica carregado por vez. A liberação por inatividade, o botão de liberar memória, o cancelamento e o encerramento do app também se aplicam à visão.

As imagens são enviadas somente ao serviço em `127.0.0.1`. Na inferência, os arquivos são carregados do disco com `local_files_only`, sem código remoto, sem kernels baixados automaticamente e com conexões Python externas bloqueadas. Apenas a instalação usa a internet para baixar pacotes e modelos.

A identificação é uma sugestão e pode confundir objetos parecidos, cores ou detalhes. Não é um detector especializado com caixas, contagem ou medição confiável. A busca usa palavras dos campos e alguns termos relacionados (como PC/computador e mangueira/tubo); essas associações podem trazer resultados mais amplos. Não usa embeddings. Se a IA chamar o objeto pelo nome errado, corrija a descrição ou acrescente uma etiqueta para encontrá-lo com o termo desejado.

Testes adicionais: `npm.cmd test`, `.venv-ocr\Scripts\python.exe -m unittest backend.test_vision`, `node tests/vision-browser.mjs` (respostas controladas, edição, backup, falhas e cancelamento) e `node tests/vision-local.mjs CAMINHO_DA_IMAGEM "consulta desejada"` (visão real offline, com navegador temporário; exige portas 5180/5182 livres). A preparação pode ser repetida sem internet com `.venv-ocr\Scripts\python.exe -m backend.prepare_vision --offline --image CAMINHO_DA_IMAGEM`.

Na importação local com PaddleOCR e Qwen, cada grupo de até seis imagens passa primeiro pela leitura de texto e depois pelas descrições, uma tarefa por vez. A primeira descrição pode chegar mais tarde. PDFs mantêm a seleção e o processamento por página. O modo Cloud mantém a ordem por arquivo.

Em navegadores com Web Locks e espaço disponível no IndexedDB, a fila local guarda cópias temporárias de PNG, JPEG e WebP até salvar os originais. Se fechar a aba, reabra o mesmo endereço no mesmo perfil e escolha **Retomar fila** ou **Descartar pendências**. O processamento para com a aba fechada. A retomada ignora etapas concluídas e pode repetir uma etapa interrompida. PDFs, análise manual e Cloud ficam fora da recuperação. Para atualizar pela primeira vez, feche outras abas antigas do app.

A galeria mostra os resultados em blocos de 32 e a busca continua considerando a biblioteca inteira. Novas imagens locais e imagens restauradas com mais de 480 pixels no lado maior ganham uma miniatura. A leitura, os detalhes, o download e o backup usam o original.

Durante a importação, **Pular descrições restantes** interrompe a análise visual atual e as que ainda estão na fila. As imagens e os textos já salvos continuam na biblioteca. A primeira importação pode demorar enquanto o computador carrega os dois modelos em sequência.
