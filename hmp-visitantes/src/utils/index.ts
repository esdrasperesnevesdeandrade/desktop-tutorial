


// Monta o endereço de uma tela. Só o nome da tela vira minúsculo;
// os parâmetros (?patientId=...) ficam como estão.
export function createPageUrl(pageName: string) {
    const [page, query] = pageName.split('?');
    const path = '/' + page.toLowerCase().replace(/ /g, '-');
    return query ? `${path}?${query}` : path;
}
