export const NIVELES = ['I3', 'I4', 'I5', '1èr', '2au', '3au', '4au', '5au', '6au'] as const;
export type Nivel = (typeof NIVELES)[number];

export const ETAPAS = ['Infantila', 'Cicle iniciau', 'Cicle superior'] as const;
export type Etapa = (typeof ETAPAS)[number];

export function esNivel(valor: string): valor is Nivel {
  return (NIVELES as readonly string[]).includes(valor);
}

export function etapaDe(nivel: Nivel): Etapa {
  if (nivel === 'I3' || nivel === 'I4' || nivel === 'I5') return 'Infantila';
  if (nivel === '1èr' || nivel === '2au' || nivel === '3au') return 'Cicle iniciau';
  return 'Cicle superior';
}

/** De 4au a 6au elige el propio alumno; de I3 a 3au registra el tutor. */
export function eligeElAlumno(nivel: Nivel): boolean {
  return etapaDe(nivel) === 'Cicle superior';
}
