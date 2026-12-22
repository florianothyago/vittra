export type Role = 'gestor' | 'profissional' | 'recepcionista'

export type Access = 'public' | 'authenticated' | Role | 'deny'

type Rule = {
  methods: readonly string[]
  path: RegExp
  access: Exclude<Access, 'deny'>
}

// Kit visual v3 (/dev/kit): só fora de produção; a página também responde 404 em produção.
const DEV_ONLY_RULES: readonly Rule[] = process.env.NODE_ENV === 'production'
  ? []
  : [{ methods: ['GET', 'HEAD'], path: /^\/dev\/kit$/, access: 'public' }]

const RULES: readonly Rule[] = [
  ...DEV_ONLY_RULES,
  {methods:['POST'],path:/^\/api\/integracoes\/whatsapp\/(?:status|eco|entrada)$/,access:'public'},
  {methods:['GET','POST','PUT','DELETE'],path:/^\/api\/integracoes\/bot\/(?:servicos|horarios|agendamentos(?:\/[^/]+)?|conversas\/[^/]+(?:\/pausa)?)$/,access:'public'},
  {methods:['GET','HEAD'],path:/^\/r\/[A-Za-z0-9_-]{24}$/,access:'public'},
  {methods:['POST'],path:/^\/api\/integracoes\/email\/status$/,access:'public'},
  {methods:['GET','POST'],path:/^\/api\/email\/descadastrar$/,access:'public'},
  {methods:['GET','PUT'],path:/^\/api\/integracoes\/whatsapp\/modelos$/,access:'gestor'},
  {methods:['POST'],path:/^\/api\/financeiro\/fechamento-caixa\/previa$/,access:'gestor'},
  {methods:['GET'],path:/^\/api\/crm\/fila$/,access:'gestor'},
  {methods:['POST'],path:/^\/api\/crm\/mensagens\/(?:[^/]+\/aberta|direta)$/,access:'gestor'},
  {methods:['GET','PUT'],path:/^\/api\/crm\/modelos$/,access:'gestor'},
  {methods:['GET'],path:/^\/api\/crm\/historico$/,access:'gestor'},
  {methods:['POST'],path:/^\/api\/crm\/(?:campanhas\/previa|aniversarios\/processar)$/,access:'gestor'},
  {methods:['GET'],path:/^\/api\/clientes$/,access:'gestor'},
  {methods:['GET'],path:/^\/api\/clientes\/[^/]+$/,access:'authenticated'},
  {methods:['GET'],path:/^\/api\/clientes\/[^/]+\/sugestao-retorno$/,access:'authenticated'},
  {methods:['PUT'],path:/^\/api\/clientes\/[^/]+$/,access:'gestor'},
  {methods:['POST','DELETE'],path:/^\/api\/clientes\/[^/]+\/cuidados$/,access:'gestor'},
  {methods:['GET'],path:/^\/api\/financeiro\/repasses$/,access:'gestor'},
  {methods:['GET'],path:/^\/api\/financeiro\/movimentos$/,access:'gestor'},
  {methods:['GET'],path:/^\/api\/financeiro\/visao-geral$/,access:'gestor'},
  {methods:['GET'],path:/^\/api\/financeiro\/parcerias$/,access:'gestor'},
  {methods:['POST'],path:/^\/api\/financeiro\/aluguel\/(?:[^/]+|[^/]+\/estornar)$/,access:'gestor'},
  {methods:['PUT'],path:/^\/api\/profissionais\/[^/]+\/regra-repasse$/,access:'gestor'},
  {methods:['GET'],path:/^\/api\/financeiro\/mes$/,access:'gestor'},
  {methods:['GET','POST','PUT'],path:/^\/api\/financeiro\/despesas(?:\/recorrentes)?$/,access:'gestor'},
  {methods:['POST'],path:/^\/api\/financeiro\/despesas\/recorrentes\/processar$/,access:'gestor'},
  {methods:['GET','POST'],path:/^\/api\/financeiro\/fechamento-caixa\/ajustes$/,access:'gestor'},
  {methods:['GET'],path:/^\/api\/financeiro\/dia$/,access:'gestor'},
  {methods:['GET','HEAD'],path:/^\/(?!(?:api|profissional|dev|configuracoes|onboarding|login|clientes|agenda|cadastros|financeiro|aceitar-convite|dashboard)\/)[a-z0-9-]+\/[a-z0-9-]{2,30}$/,access:'public'},
  {methods:['POST'],path:/^\/api\/agendar\/[a-z0-9-]+\/lista-espera\/recusar$/,access:'public'},
  {methods:['POST'],path:/^\/api\/agenda\/lista-espera\/[^/]+\/liberar$/,access:'authenticated'},
 {methods:['GET','HEAD'],path:/^\/[a-z0-9-]+\/reagendar\/[^/]+$/,access:'public'},
 {methods:['GET','POST'],path:/^\/api\/crm\/(?:mensagens|campanhas)$/,access:'gestor'},
 {methods:['POST'],path:/^\/api\/crm\/(?:reativacao\/disparar|lembretes\/processar|outbox\/processar)$/,access:'gestor'},
 {methods:['GET'],path:/^\/api\/clientes\/reativacao$/,access:'gestor'},
  {methods:['PUT'],path:/^\/api\/agenda\/reagendar-publico$/,access:'public'},
  {methods:['POST'],path:/^\/api\/agenda\/[^/]+\/cancelar-publico$/,access:'public'},
  {methods:['POST'],path:/^\/api\/agenda\/[^/]+\/cancelar$/,access:'authenticated'},
  {methods:['POST'],path:/^\/api\/agenda\/[^/]+\/adicionais$/,access:'gestor'},
  {methods:['DELETE'],path:/^\/api\/agenda\/bloqueio$/,access:'authenticated'},
  { methods: ['POST'], path: /^\/api\/(?:financeiro\/(?:despesa|fechamento-caixa)|transacoes\/[^/]+\/estornar)$/, access: 'gestor' },
  { methods: ['GET', 'HEAD'], path: /^\/(?:brand\/.*|manifest\.json|apple-touch-icon\.png|favicon.*)$/, access: 'public' },
  { methods: ['GET', 'HEAD'], path: /^\/login$/, access: 'public' },
  { methods: ['GET', 'HEAD'], path: /^\/aceitar-convite$/, access: 'public' },
  { methods: ['GET', 'HEAD'], path: /^\/[a-z0-9-]+\/agendar$/, access: 'public' },
  { methods: ['POST'], path: /^\/api\/auth\/(?:login|register|aceitar-convite)$/, access: 'public' },
  { methods: ['GET'], path: /^\/api\/auth\/aceitar-convite$/, access: 'public' },
  { methods: ['GET', 'POST'], path: /^\/api\/agendar\/[a-z0-9-]+$/, access: 'public' },
  { methods: ['GET'], path: /^\/api\/agenda\/publica$/, access: 'public' },
  { methods: ['GET'], path: /^\/api\/agenda\/disponibilidade$/, access: 'public' },
  { methods: ['GET','HEAD'], path: /^\/api\/fotos\/salons\/[A-Za-z0-9_-]+\/servicos\/[A-Za-z0-9_-]+\/[0-9a-f-]{36}\.webp$/, access: 'public' },
  { methods: ['GET'], path: /^\/api\/vitrine\/[a-z0-9-]+$/, access: 'public' },
  { methods: ['POST','PUT'], path: /^\/api\/agendar\/[a-z0-9-]+\/verificacao$/, access:'public' },
  { methods: ['PUT'], path: /^\/api\/agendar\/[a-z0-9-]+\/perfil$/, access:'public' },
  { methods: ['POST'], path: /^\/api\/agenda\/[^/]+\/(?:resumo-publico|ofertas-cancelamento|cancelar-link|confirmar-link)$/, access:'public' },
  { methods: ['GET'], path: /^\/api\/marcar-de-novo\/[^/]+$/, access:'public' },
  { methods: ['GET'], path: /^\/api\/health$/, access: 'public' },

  { methods: ['GET'], path: /^\/api\/auth\/me$/, access: 'authenticated' },
  { methods: ['GET'], path: /^\/api\/eventos$/, access: 'authenticated' },
  { methods: ['GET', 'POST'], path: /^\/api\/notificacoes$/, access: 'authenticated' },
  { methods: ['GET'], path: /^\/api\/agenda\/lista-espera$/, access:'gestor' },
  { methods: ['GET'], path: /^\/api\/agenda\/hoje$/, access: 'authenticated' },
  { methods: ['POST'], path: /^\/api\/agendamentos\/[^/]+\/confirmar$/, access: 'authenticated' },
  { methods: ['POST'], path: /^\/api\/agenda$/, access: 'authenticated' },
  { methods: ['PUT'], path: /^\/api\/agenda\/no-show$/, access: 'authenticated' },
  { methods: ['DELETE'], path: /^\/api\/agenda\/no-show$/, access: 'gestor' },
  { methods: ['GET'], path: /^\/api\/profissional\/clientes$/, access: 'profissional' },
  { methods: ['GET'], path: /^\/api\/agenda\/semana$/, access: 'gestor' },
  { methods: ['POST'], path: /^\/api\/agenda\/[^/]+\/(?:chegada|iniciar)$/, access: 'authenticated' },
  { methods: ['POST'], path: /^\/api\/recepcionistas\/convite$/, access: 'gestor' },
  { methods: ['GET'], path: /^\/api\/configuracoes\/historico$/, access: 'gestor' },
  { methods: ['POST'], path: /^\/api\/auth\/logout$/, access: 'authenticated' },
  { methods: ['POST'], path: /^\/api\/atendimentos\/(?:fechar|previa)$/, access: 'authenticated' },
  { methods: ['GET'], path: /^\/api\/atendimentos\/[^/]+\/fechamento$/, access: 'authenticated' },
  { methods: ['PUT'], path: /^\/api\/agenda\/cancelar$/, access: 'authenticated' },
  { methods: ['POST'], path: /^\/api\/agenda\/bloqueio$/, access: 'authenticated' },

  { methods: ['GET', 'HEAD'], path: /^\/(?:profissional)(?:\/.*)?$/, access: 'profissional' },
  { methods: ['GET'], path: /^\/api\/profissional\/(?:agenda|me|servicos|ganhos)$/, access: 'profissional' },
  { methods: ['POST'], path: /^\/api\/profissional\/bloqueio$/, access: 'profissional' },

  { methods: ['GET', 'HEAD'], path: /^\/$/, access: 'gestor' },
  { methods: ['GET', 'HEAD'], path: /^\/(?:agenda|cadastros|clientes|configuracoes|dashboard|financeiro|onboarding)(?:\/.*)?$/, access: 'gestor' },
  { methods: ['GET'], path: /^\/api\/(?:adicionais|agenda-grid|clientes|configuracoes|historico|onboarding\/status|profissionais|reguas|resumo|saldos|servicos)$/, access: 'gestor' },
  { methods: ['POST'], path: /^\/api\/(?:adicionais|clientes|profissionais|reguas|servicos)$/, access: 'gestor' },
  { methods: ['PUT', 'DELETE'], path: /^\/api\/(?:adicionais|profissionais|reguas|servicos)$/, access: 'gestor' },
  { methods: ['PUT'], path: /^\/api\/configuracoes$/, access: 'gestor' },
  { methods: ['GET', 'POST'], path: /^\/api\/agenda$/, access: 'gestor' },
  { methods: ['GET'], path: /^\/api\/agenda\/(?:dia|mes)$/, access: 'gestor' },
  { methods: ['PUT'], path: /^\/api\/agenda\/(?:no-show|reagendar)$/, access: 'gestor' },
  { methods: ['POST'], path: /^\/api\/(?:profissionais\/criar-acesso|profissionais\/convite|profissionais\/redefinir-senha|saldos\/pagar|servicos\/upsell)$/, access: 'gestor' },
  { methods: ['GET'], path: /^\/api\/profissionais\/acessos$/, access: 'gestor' },
  { methods: ['DELETE'], path: /^\/api\/servicos\/upsell$/, access: 'gestor' },
  { methods: ['GET'], path: /^\/api\/clientes\/[^/]+\/historico$/, access: 'gestor' },
  { methods: ['GET'], path: /^\/api\/servicos\/[^/]+\/reguas$/, access: 'gestor' },
  { methods:['GET','POST'],path:/^\/api\/configuracoes\/ausencias$/,access:'gestor'},
  { methods:['DELETE'],path:/^\/api\/configuracoes\/ausencias\/[^/]+$/,access:'gestor'},
  { methods:['POST'],path:/^\/api\/configuracoes\/ausencias\/[^/]+\/avisos$/,access:'gestor'},
  { methods: ['GET','PUT'], path: /^\/api\/profissionais\/[^/]+\/escala$/, access: 'gestor' },
  { methods: ['PUT'], path: /^\/api\/profissionais\/[^/]+\/servicos$/, access: 'gestor' },
  { methods: ['POST','PUT'], path: /^\/api\/servicos\/[^/]+\/fotos$/, access: 'gestor' },
  { methods: ['DELETE'], path: /^\/api\/servicos\/[^/]+\/fotos\/[^/]+$/, access: 'gestor' },
]

export function requiredAccess(pathname: string, method: string): Access {
  const normalizedMethod = method.toUpperCase()
  const matches = RULES.filter((rule) => rule.path.test(pathname) && rule.methods.includes(normalizedMethod))
  if (matches.some((rule) => rule.access === 'public')) return 'public'
  if (matches.some((rule) => rule.access === 'authenticated')) return 'authenticated'
  if (matches.some((rule) => rule.access === 'gestor')) return 'gestor'
  if (matches.some((rule) => rule.access === 'profissional')) return 'profissional'
  return 'deny'
}

export function isAllowed(pathname: string, method: string, role: Role): boolean {
  const access = requiredAccess(pathname, method)
  if (role === 'recepcionista') {
    // Páginas permitidas para recepcionista no computador (Hoje, Agenda, Clientes)
    if (['GET', 'HEAD'].includes(method.toUpperCase()) && /^\/(?:agenda|clientes)?$/.test(pathname)) {
      return true
    }
    // M1: fechamento, clientes e CRM aguardam projeção nos marcos M4 e M6.
    const rules: Array<[RegExp, string[]]> = [
      [/^\/api\/atendimentos\/(?:fechar|previa)$/, ['POST']],
      [/^\/api\/atendimentos\/[^/]+\/fechamento$/, ['GET']],
      [/^\/api\/agendamentos\/[^/]+\/confirmar$/, ['POST']],
      [/^\/api\/auth\/me$/, ['GET']],
      [/^\/api\/crm\/fila$/, ['GET']],
      [/^\/api\/crm\/mensagens\/(?:[^/]+\/aberta|direta)$/, ['POST']],
      [/^\/api\/clientes$/, ['GET']],
      [/^\/api\/clientes\/[^/]+$/, ['GET','PUT']],
      [/^\/api\/clientes\/[^/]+\/cuidados$/, ['POST','DELETE']],
      [/^\/api\/eventos$/, ['GET']],
      [/^\/api\/notificacoes$/, ['GET', 'POST']],
      [/^\/api\/agenda\/lista-espera$/, ['GET']],
      [/^\/api\/agenda\/lista-espera\/[^/]+\/liberar$/, ['POST']],
      [/^\/api\/agenda\/(?:hoje|semana)$/, ['GET']],
      [/^\/api\/agenda\/[^/]+\/(?:chegada|iniciar)$/, ['POST']],
      [/^\/api\/agenda-grid$/, ['GET']],
      [/^\/api\/agenda$/, ['GET', 'POST']],
      [/^\/api\/agenda\/(?:dia|mes)$/, ['GET']],
      [/^\/api\/agenda\/(?:no-show|reagendar|cancelar)$/, ['PUT']],
      [/^\/api\/agenda\/[^/]+\/cancelar$/, ['POST']],
      [/^\/api\/agenda\/bloqueio$/, ['POST', 'DELETE']],
    ]
    return rules.some(([path, methods]) => path.test(pathname) && methods.includes(method.toUpperCase()))
  }
  return access === 'authenticated' || access === role
}
