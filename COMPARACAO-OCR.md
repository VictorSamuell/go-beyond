# Comparação local — 11/12/2026

PaddleOCR-VL foi escolhido como padrão do Go Beyond pela melhor transcrição dos documentos enviados. PaddleOCR continua disponível como alternativa mais rápida. Ambos foram instalados e executados localmente, com conexões externas Python bloqueadas durante os testes offline.

Ambiente: Windows, Ryzen 7 5700X, 32 GB RAM, RTX 4060 8 GB. PaddleOCR/PaddleX 3.8.0, PP-OCRv6 medium em português, PaddleOCR-VL 1.8 (0.9B + PP-DocLayoutV4), Transformers 5.27.0, PyTorch 2.11.0+cu128. Um leitor por processo; batch do VL limitado a 1. O PaddleOCR amplia imagens pequenas em até 3 vezes para facilitar a detecção. Isso não recupera detalhes ausentes no original.

| Imagem | PaddleOCR | PaddleOCR-VL |
| --- | --- | --- |
| Certificado sintético legível | 10/10 termos esperados; 1,05 s | 10/10 termos; 4,61 s |
| Mesmo controle girado 90° | 10/10 termos; 0,46 s | 10/10 termos; 3,66 s |
| Certificado da captura (411 × 300) | 7/9 termos; 0,72 s | 9/9 termos; 7,97 s |
| Folha de matemática da captura (412 × 309) | 1,52 s; linhas e matrizes fragmentadas | 19,79 s; estrutura mais legível, ainda com erros |

Os tempos são de inferência com o leitor carregado, uma execução por caso. Inicialização do pipeline levou cerca de 12–14 segundos, além da importação do Python. A primeira leitura do aplicativo pode demorar mais. O pico de memória de tensores medido pelo PyTorch ficou em aproximadamente 896 MiB para PaddleOCR e 2.072 MiB para VL; isso **não inclui** toda a memória do driver, buffers e contexto CUDA.

No certificado real, o VL recuperou “Victor Samuel dos Santos”, “Medalha de Ouro”, “Astronomia”, “Astronáutica”, edição 28, ano 2025, Rio de Janeiro e 1 de outubro. PaddleOCR errou “Medalha de Ouro” e “Astronáutica”. Ambos encontraram o nome corretamente nessa amostra.

As imagens reais são recortes pequenos dos screenshots da interface, não os documentos originais. A contagem de termos mede somente nove trechos pré-selecionados, ignorando acentos; **não significa 100% de precisão do documento**. Não pontuamos a folha matemática porque não temos uma transcrição completa confiável. O VL ainda errou nomes manuscritos e partes das matrizes; assinaturas, logotipos e rodapés podem ser omitidos. Use a imagem original para revisar nomes, números e fórmulas.

As transcrições completas, tempos e critérios ficam em `test-results/comparison-paddleocr.json` e `test-results/comparison-paddleocr-vl.json`. A exportação bruta do VL nesse benchmark inclui HTML de tabelas e referências a recortes; no aplicativo, isso é convertido em texto editável sem referências a imagens inexistentes. Não há correção generativa adicional nem consulta a serviços externos.
