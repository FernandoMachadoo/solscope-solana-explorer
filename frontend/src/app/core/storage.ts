// O acesso ao localStorage pode lançar erro em janelas privadas ou com cookies bloqueados
export function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Preferência perdida ao recarregar, sem impacto no uso
  }
}
