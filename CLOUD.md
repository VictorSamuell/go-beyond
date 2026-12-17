# Go Beyond Cloud

## Testar neste PC

1. Execute **iniciar-cloud.cmd** e abra [a prévia](http://127.0.0.1:5184). Ela usa a instalação Python da edição Local e o mesmo Qwen. Execute **parar-cloud.cmd** para encerrar.
2. Clique em **Criar conta de teste**, informe um endereço de exemplo como `ana@example.test` e uma senha de teste de pelo menos 10 caracteres. A prévia não envia e-mail e não tem recuperação de senha. Evite senhas reais.
3. Adicione prints de até 3 MB. **Extrair texto** e **Descrever novas imagens** começam desmarcados. Cada opção solicita uma análise separada. Para um arquivo existente, abra **Detalhes** e use **Extrair texto** ou **Descrever imagem**. Revise e salve.
4. Abra **Conversar com o print** ou **Conversar com a biblioteca**. O chat não é salvo. É possível guardar respostas de um print em suas anotações.
5. Entre em outro navegador deste PC com a mesma conta. Os dados são atualizados ao entrar, ao voltar à janela ou ao clicar em **Sincronizar**. Se uma edição estiver desatualizada, copie o que escreveu, feche o detalhe, sincronize e reaplique a mudança.

A prévia usa `.runtime/preview.sqlite` e mantém as sessões na memória por até uma hora. Reiniciar o processo exige novo login. As senhas são armazenadas como hashes scrypt. Os dados de teste e imagens ficam no disco sem criptografia adicional. Use somente na interface de loopback. O uso da GPU é independente do processo Local. Evite rodar as duas IAs simultaneamente em uma placa com pouca memória.

## Separação e migração

- **Local** usa o IndexedDB da origem `http://127.0.0.1:5180`, oferece PaddleOCR, Tesseract e Qwen e aceita imagens de até 20 MB.
- **Cloud em prévia** funciona em `http://127.0.0.1:5184`, com SQLite e Qwen local. Não requer conta AWS. As contas simuladas não dão acesso à implantação real.
- **Cloud publicada** usa Cognito, S3 privado para originais, DynamoDB para metadados e miniaturas, API Gateway HTTP, Lambda e Bedrock. O frontend fica no Amplify Hosting. O proprietário é obtido do token de acesso validado. A criação de contas está restrita a convites do administrador.
- O limite de 3 MB vale nas duas modalidades Cloud para manter as mensagens com imagem codificada em base64 dentro do transporte pela Lambda. O arquivo original é preservado. A análise recebe uma cópia reduzida de até 1.280 pixels no lado maior. A leitura do Qwen pode truncar documentos compridos e não substitui a revisão de uma transcrição.
- Não há migração automática. Para copiar, exporte o backup da origem, confira se os itens cabem nos limites e restaure na conta de destino. Na Cloud publicada isso envia imagens, textos e notas à AWS. Guarde uma cópia independente. A restauração salva uma imagem por vez, ignora duplicatas e pode ser retomada se houver falha. O backup contém dados pessoais em texto aberto.

## Validação local

Na raiz, com Node.js 24, Python e o ambiente de leitura preparados:

```powershell
npm.cmd run build
npm.cmd run build:cloud
npm.cmd test
npm.cmd run test:cloud
node tests/cloud-browser.mjs --qwen
node tests/cloud-login.mjs
python -m cloud.package
python -m venv .runtime\cloud-tools
.\.runtime\cloud-tools\Scripts\python.exe -m pip install -r cloud/test-requirements.txt
.\.runtime\cloud-tools\Scripts\python.exe -m unittest cloud.test_aws
.\.runtime\cloud-tools\Scripts\cfn-lint.exe .runtime/release/go-beyond.yaml
```

O teste de navegador usa a porta 5186, dados de teste e um arquivo SQLite exclusivo em `.runtime`. O teste de login intercepta as URLs em um navegador descartável. Os testes da AWS simulam S3 e DynamoDB com Moto e respostas do Bedrock. Essas verificações não medem a latência real nem validam permissões na conta AWS.

## Publicação futura

O empacotamento normal é offline e gera o modelo CloudFormation e o ZIP da interface em `.runtime/release`. O ZIP offline ainda não contém a configuração pública dos endpoints. A opção **--publish** cria ou atualiza recursos reais e pode gerar cobranças. Ela não é executada ao rodar a prévia.

1. Na conta AWS, confira as faturas existentes, ative MFA e configure alertas de gastos. Configure a AWS CLI com um perfil temporário autorizado a implantar a infraestrutura, sem criar chaves no navegador ou incluir credenciais no repositório. Confira a identidade com `aws sts get-caller-identity`.
2. Confira a região e o acesso a [Qwen3 VL](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-qwen-qwen3-vl-235b-a22b.html) e [Qwen3 Next](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-qwen-qwen3-next-80b-a3b.html) no Bedrock. Confira os [preços por token](https://aws.amazon.com/bedrock/pricing/) e os custos de armazenamento, requisições, hospedagem e tráfego.
3. Execute o build da Cloud. Para implantar com um limite inicial pequeno, substitua o ID pelo da sua conta e escolha a região:

```powershell
npm.cmd run build:cloud
python -m cloud.package --publish --account SEU_ID_DE_CONTA --region us-east-1 --limit 30 --total 100
```

4. O publicador monta o modelo, confere a conta, implanta a pilha, incorpora os endpoints públicos e acompanha a publicação no Amplify. Crie o usuário convidado no Cognito da pilha e valide entrada, saída, isolamento entre contas, backup, leitura e chats com prints fictícios antes de usar dados reais. Nunca publique o servidor local.
5. Os limites padrão são 300 chamadas por usuário e 1.000 por instalação por mês UTC, reservadas antes da solicitação ao Bedrock. Uma tentativa que falhe ou seja cancelada pode consumir cota. Limite zero bloqueia a IA. Os limites contam chamadas, não reais ou tokens. O indicador mostra o consumo individual. A prévia aplica o limite individual de teste. O consumo real depende do modelo, da imagem, do texto, da resposta e da região.
6. Na AWS, uma resposta demorada pode ultrapassar o tempo da API. Confira a cota antes de reenviar. Para desativar a IA, reimplante com `--total 0`. Para encerrar o serviço, exporte os backups e revise os recursos. Remover a pilha mantém o bucket de imagens, a tabela e o diretório de usuários para evitar perda de dados. Eles precisam de revisão separada para encerrar eventuais custos. Confira também objetos sem referência caso uma operação de exclusão ou criação tenha falhado.

A versão Cloud foi preparada para um piloto por convite. Antes de abrir cadastro público, revise proteção contra abuso, limites de armazenamento, políticas de retenção, exclusão de contas e tratamento de dados pessoais.
