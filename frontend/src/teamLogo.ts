const logoFiles: Record<string, string> = {
  NYG: 'NYG-contrast.svg',
  LA: 'LA-contrast.svg',
  LAR: 'LA-contrast.svg',
};

export function teamLogo(team: string) {
  return `${import.meta.env.BASE_URL}logos/${logoFiles[team] ?? `${team}.png`}`;
}
