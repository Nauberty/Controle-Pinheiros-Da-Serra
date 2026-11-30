export type Route = 'painel' | 'unidades' | 'campori' | 'tesouraria' | 'membros' | 'configuracoes';

export function navigate(r: Route) {
  window.location.hash = '/' + r;
}

/** Abre a página de uma unidade (pontuação, reuniões e desempenho individual). */
export function openUnit(unitId: string) {
  window.location.hash = '/unidades/' + unitId;
}

/** Lê o endereço: "#/unidades/u1" → { route: 'unidades', param: 'u1' }. */
export function parseHash(): { route: string; param?: string } {
  const [route, param] = window.location.hash.replace(/^#\/?/, '').split('/');
  // endereço antigo da aba Pontuação
  if (route === 'pontuacao') return { route: 'unidades', param };
  return { route, param: param ? decodeURIComponent(param) : undefined };
}
