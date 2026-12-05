Versão 2.1.0 (02/12/2026)
* Correção de bugs
* Otimizações
* Novo design system inspirado no TailAdmin (tokens de cor, tipografia Outfit, sombras e raios), mantendo #008aff como cor de destaque padrão. As cores passam no contraste AA do WCAG nos dois esquemas
* Frontend reescrito em Vue 3 com TypeScript, Pinia e Pinia Colada, sobre Tailwind CSS v4 com camadas de cascata isoladas
* Novo layout do painel: barra lateral de 290 px com modo recolhido e expansão ao passar o mouse, barra superior com busca (Ctrl/⌘ K), notificações, modo escuro e menu do usuário. O redimensionamento da barra lateral continua como opção
* No celular o painel funciona como aplicativo: barra inferior com os destinos principais, lista e detalhe em pilha com voltar, áreas seguras e alvos de toque de 44 px. Em espaço estreito, toda tabela vira lista de cartões
* Telas nativas do WordPress e do WooCommerce estilizadas com o novo visual
* Uma escala de tamanho de fonte só, em todo o wp-admin (um tamanho por tag, de h1 a small), e quatro valores de arredondamento
* Painel com widgets declarativos: outros plugins descrevem um widget como dados pelo filtro `flexify_dashboard/widgets`. Cartões no formato da 2.0.0 (`vue` e `html`) continuam funcionando
* Widgets prontos para Flexify Checkout, Sellback, Bling, Headpress, Joinotify e Account Genius, cada um só quando o plugin está ativo
* Recurso adicionado: Página moderna de produtos do WooCommerce (contadores, filtros por tag e faixa de preço, colunas visíveis, edição rápida e ações em massa)
* Recurso adicionado: Editor moderno de produtos com atributos e gerador de variações
* Recurso adicionado: Página moderna de pedidos do WooCommerce com suporte a HPOS e ao armazenamento legado (pré-visualização, notas, reembolsos, edição de endereços, ações do pedido e exportação CSV)
* Recurso adicionado: Filtros de pedidos por pagamento, canal, origem e cliente, com aviso de novos pedidos
* Recurso adicionado: Criação manual de pedidos e edição de itens de pedidos pendentes
* Recurso adicionado: Gerenciamento de categorias, tags, atributos globais e cupons
* Recurso adicionado: Clientes e configurações da loja do WooCommerce em telas do painel. Sem o WooCommerce nada disso é carregado
* Recurso adicionado: Registro de alterações de status e reembolsos de pedidos no Activity Log (incluídos no nível "importante")
* Recurso adicionado: Declaração de compatibilidade com HPOS do WooCommerce
* Telas de posts, mídia, comentários, usuários, funções, plugins, banco de dados, registro de atividade, avisos, configurações, construtor de menu e login reescritas
* Recurso adicionado: Configurações do WordPress (Geral, Escrita, Leitura, Discussão, Mídia, Links permanentes e Privacidade) em telas do painel, gravadas pelo próprio WordPress
* Recurso adicionado: Categorias, tags e demais taxonomias em árvore, com criação e edição num diálogo
* Recurso adicionado: Revisões de posts com comparação linha a linha e restauração; fixar post, página-mãe e ordem na edição rápida; esvaziar a lixeira
* Recurso adicionado: Editor de posts do blog no painel (texto formatado, imagem destacada, categorias, tags, agendamento e SEO). Posts escritos com blocos continuam no editor do WordPress
* Recurso adicionado: Perfil do próprio usuário, idioma por usuário, senhas de aplicativo e envio do link de redefinição de senha
* Recurso adicionado: Temas (ativar, atualizar, excluir, instalar do WordPress.org ou de um .zip) e menus de navegação
* Recurso adicionado: Ferramentas (exportar, importar), Saúde do site, pedidos de exportação e de exclusão de dados pessoais
* Recurso adicionado: Atualizações do WordPress, plugins, temas e traduções numa tela só, e editores de arquivos de tema e de plugin
* Recurso adicionado: Login com WhatsApp integrado ao Joinotify — na tela de login moderna o usuário recebe um código no WhatsApp e entra sem senha. O número fica no perfil do usuário; administradores só entram por código se o site permitir
* Recurso adicionado: Conectores (WordPress 7.0) — provedores de IA e outros serviços externos, com o plugin e as credenciais de cada um
* Toda tela substituída mantém a nativa a um parâmetro de distância (`fd_classic=1`), com o atalho e a ajuda da tela no menu do usuário
* Tela de plugins em cartões, com uma aba das extensões exclusivas da MeuMouse.com e a busca no WordPress.org abrindo nos plugins em destaque
* Licença e atualizações pelo MDS (Modular Distribution Service), no lugar do cliente de licença e do atualizador antigos
* O modal de mídia do WordPress (`wp.media`) foi substituído por uma biblioteca nossa, que lê a mesma rota da tela de mídia
* Filtros de toda lista ficam no endereço: recarregar, compartilhar e voltar de um detalhe devolvem a lista como estava
* Orçamento de tamanho por tela (140 kB de JavaScript e 32 kB de CSS em gzip na primeira carga), com gráficos, mapa e editor de texto carregados só quando usados
* A barra do WordPress deixou de ser movida para dentro da interface: os itens são lidos do `WP_Admin_Bar` e desenhados por componente nosso, com o id e as classes que o CSS de outros plugins procura. **Quebra de compatibilidade:** um plugin que procura `#wp-admin-bar-…` por JavaScript, depois da página carregada, não encontra mais; o que ele registrou por `admin_bar_menu` continua aparecendo
* O menu lateral deixou de ser lido do DOM: vem dos globais `$menu` e `$submenu`, impresso na página como JSON
* Os avisos do WordPress deixaram de ser movidos para o painel de notificações: são capturados no servidor e desenhados com o alerta do design system. **Quebra de compatibilidade:** um plugin que liga um botão dentro do próprio aviso por script de carregamento não encontra mais o aviso na página; links e formulários dentro do aviso continuam funcionando
* Melhorias de acessibilidade: todo campo tem rótulo associado, anel de foco visível, modais e menus nativos da plataforma (`<dialog>` e `popover`)
* Correção: ao excluir usuários, o plugin agora pergunta para quem vai o conteúdo deles — antes ia sempre para o usuário de ID 1
* Correção: os comentários mostram em que post foram deixados
* Correção: as mensagens de erro da tela de login passaram a ser traduzíveis
* Correção: o construtor de menus devolve ao menu os itens que o site ganhou depois de o menu ter sido criado
* Correção: o nome do menu não traz mais o número da bolha nem o texto de leitor de tela grudados ("Plugins1")
* Correção: a lista de posts passou a responder só o JSON — o cabeçalho das colunas era impresso antes dele
* Correção: a página inteira subia depois de carregar, quando o painel tirava o espaço da barra do WordPress; agora o espaço sai antes da primeira pintura
* Correção: os contadores e a lista de pedidos não empurram mais a tela para baixo quando os números chegam
* Correção: o pedido, a folha de impressão e o editor de produto diziam "não encontrado" para qualquer falha, até um erro do servidor
* Removido código morto: o editor moderno de posts, a tela de tipos de post e o motor de Custom Fields nunca foram instanciados pelo plugin. As funções públicas `flexify_dashboard_get_field()` e afins continuam disponíveis para temas
* Atualização das traduções pt_BR

Versão 2.0.0 (06/04/2026)
* Correção de bugs
* Otimizações
* Remoção do WooCommerce como dependência
* Mudança de arquitetura para MACI (Modular Autoload Class Initialization)
* Novo sistema modular (App, Rest, Pages, Analytics, Utility, etc)
* Novo sistema de build frontend com aplicação compilada (SPA administrativa)
* Recurso adicionado: Sistema avançado de Custom Fields (posts, usuários, termos, mídia, options)
* Recurso adicionado: Módulo de Analytics com suporte a Google Analytics
* Recurso adicionado: Integração com Google Analytics via Service Account
* Recurso adicionado: Explorer de banco de dados (Database Viewer)
* Recurso adicionado: Activity Log (registro de atividades do sistema)
* Recurso adicionado: Editor de roles e permissões de usuários
* Recurso adicionado: Gerenciamento avançado de mídia (tags, replace, bulk actions)
* Recurso adicionado: Endpoints REST completos para dashboard (server health, plugins, usuários, posts, etc)
* Recurso adicionado: Widget do Rank Math no dashboard
* Recurso adicionado: Sistema de métricas de performance de plugins
* Recurso adicionado: Menu Builder (gerenciador de menus administrativos)
* Recurso adicionado: Sistema de autenticação e rotas REST para login/logout
* Recurso adicionado: Camada de segurança com sanitização avançada (HTMLPurifier e SVG Sanitizer)
* Recurso adicionado: Sistema de atualização via servidor MeuMouse (update-checker.json)
* Recurso adicionado: Compatibilidade estruturada com WooCommerce (dados e widgets via REST)

Versão 1.3.0 (20/04/2024)
* Correção de bugs
* Otimizações
* Recurso adicionado: Ativar animação de carregamento de páginas
* Recurso adicionado: Ativar widget de últimos pedidos recebidos
* Recurso adicionado: Alteração de paleta de cores

Versão 1.2.6 (06/04/2024)
* Correção de bugs

Versão 1.2.5 (05/04/2024)
* Correção de bugs
* Otimizações
* Compatibilidade com Clube M
* Recurso adicionado: Logo da página de login administrativo
* Recurso adicionado: Ativar página de login administrativo

Versão 1.2.1 (02/03/2024)
* Alteração de servidor de verificação de licenças

Versão 1.2.0 (27/02/2024)
* Correção de bugs
* Otimizações
* Recurso adicionado: Integração com Google reCAPTCHA

Versão 1.0.0 inicial (07/02/2024)