const R = 6371000; // raio médio da Terra em metros

/** Distância em metros entre dois pontos (fórmula de Haversine). */
export function distanciaMetros(a, b) {
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Diz se a posição está dentro da cerca digital da unidade. */
export function dentroDaArea(posicao, unidade) {
  const distancia = distanciaMetros(posicao, { lat: unidade.lat, lng: unidade.lng });
  return { distancia: Math.round(distancia), dentro: distancia <= unidade.raio_m };
}
