/** Plantões do profissional logado, sem os cancelados, em ordem. */
export function meusPlantoes(plantoes, usuario) {
  return plantoes
    .filter((p) => p.profissional_id === usuario.profissional_id && p.status !== 'cancelado')
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
}

/** Janela em que o ponto do plantão pode ser batido: 1h antes do início até 2h depois do fim. */
export function plantaoParaPonto(plantoes, agora = new Date()) {
  return plantoes.find((p) => {
    const ini = new Date(p.inicio).getTime() - 60 * 60000;
    const fim = new Date(p.fim).getTime() + 120 * 60000;
    return agora.getTime() >= ini && agora.getTime() <= fim;
  });
}
