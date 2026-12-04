# Base consolidada — 24/11/2026

Autorização: Everton solicitou integrar/publicar as correções prontas e congelar a base para evitar regressões.

Base de código: 39bcd97e6ebe88be6cca7bc1a6719dd77bbe53cd. Integrações: PR #83 (posse de áudio do Arcanjo) e PR #88 (correções conjuntas dos quatro estilos).

## Regra de manutenção

- Preservar as correções integradas. Não restaurar versões antigas nem mesclar branches históricas em bloco.
- Não redesenhar telas aprovadas, trocar logo oficial, imagens, tipografia, paletas, voz, Diário, player ou animações sem instrução explícita.
- Alterações futuras devem partir da main atual e corrigir falha reproduzível, com diff mínimo e verificações relevantes.
- Manter os quatro estilos independentes, com seleção explícita. Não usar a prancha da Reintegração como fundo compartilhado.
- Preços e benefícios seguem a decisão comercial mais recente; não recuperar valores de branches antigas.
- Manter confirmação financeira server-side, sem PIX manual e sem liberar acesso por retorno do navegador apenas.
- Não declarar teste visual/auditivo/financeiro aprovado por mera leitura estática ou por testes com APIs simuladas.

## Pendências não aprovadas pelo congelamento

O congelamento protege a base técnica; não certifica ausência de erros. Permanecem abertas as rejeições do usuário ao logo, ao fundo superficial da entrada, à composição de página e às figuras ilustradas de chakras. A fidelidade visual integral, o funcionamento real do provedor neural e o pagamento ponta a ponta precisam ser comprovados. Não considerar esses pontos aprovados por este registro.

As PRs históricas #77/#78/#79 e predecessoras não estão autorizadas para restauração automática; suas correções úteis devem ser reconciliadas seletivamente, respeitando decisões posteriores. Não excluir branches ou histórico.

## Arte comum da Jornada Integrada — verificada em 04/12/2026

Everton confirmou o mesmo Mapa Visual dos 21 Dias para os quatro estilos. A referência é `public/brand/jornada-integrada-21-dias-aprovada.jpg` (SHA-256 `d8e9d6ea988e37f53c2cde53cc88f65eb70d2e1b402c65eb6f493e6ebf2dc5bb`), usada por `IntegratedDayArtwork` no player. Manter a figura humana neutra e luminosa, a cena e o recorte de cada dia. São Miguel (dias 1–7) usa o modelo neutro da prancha, sem as sete marcações coloridas dos chakras. A mesma prancha define Chama Violeta (8–14) e Arcanjo Rafael (15–21).

Na cópia de trabalho, os quatro estilos renderizaram os mesmos 21 títulos e recortes. Esta decisão congela a arte e o vínculo com cada dia. A verificação funcional ampla do Místico Moderno parou na ação de abrir o roteiro. A versão publicada permanece por conferir.
