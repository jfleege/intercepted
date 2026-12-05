export type PlayKind = 'pass' | 'run' | 'punt' | 'field-goal' | 'interception' | 'fumble';

const basePlays = [
  { name: 'Shotgun spread', kind: 'pass', target: 0, paths: [
    'M250 55 L340 55 Q365 55 385 80 L500 135', 'M235 110 L320 110 Q340 110 350 90 L385 40',
    'M250 280 L320 280 Q340 280 360 250 L440 190', 'M250 340 L390 340 L510 290',
    'M175 240 Q180 300 250 310 L350 310', 'M200 200 L175 200',
    'M250 160 L270 153', 'M250 180 L270 177', 'M250 200 L270 200', 'M250 220 L270 223', 'M250 240 L270 247',
  ]},
  { name: 'Trips right', kind: 'pass', target: 2, paths: [
    'M250 60 L410 60 Q430 60 450 90 L490 140', 'M240 285 L330 285 L420 200',
    'M235 320 L360 320 Q380 320 395 295 L480 180', 'M215 345 L280 345 L340 355',
    'M175 165 Q190 100 260 105 L345 105', 'M200 200 L170 210',
    'M250 160 L270 153', 'M250 180 L270 177', 'M250 200 L270 200', 'M250 220 L270 223', 'M250 240 L270 247',
  ]},
  { name: 'Inside zone', kind: 'run', target: 4, paths: [
    'M250 65 L355 65 L355 155', 'M250 340 L420 340 L500 300',
    'M250 275 L315 275 Q340 275 360 250 L475 140', 'M170 240 Q195 290 255 295 L340 295',
    'M168 184 Q187 187 198 197 Q214 206 242 193 Q289 173 335 176', 'M199 200 L193 200',
    'M250 160 L270 153', 'M250 180 L270 177', 'M250 200 L270 200', 'M250 220 L270 223', 'M250 240 L270 247',
  ]},
];
const baseDefense = [
  ['M285 150 Q245 110 175 180','M280 182 L262 177','M280 218 L262 223','M285 250 Q245 290 175 220','M340 135 L415 110','M345 200 L410 200','M340 265 L420 290','M295 55 L420 95','M295 340 L440 310','M450 115 L505 70','M450 285 L505 325'],
  ['M285 150 Q240 125 170 190','M280 182 L262 177','M280 218 L262 223','M285 250 Q230 270 170 230','M340 130 L415 100','M345 220 L420 210','M340 280 L430 310','M295 60 L460 100','M295 330 L430 275','M460 120 L520 160','M460 280 L520 235'],
  ['M285 150 Q240 120 185 180','M280 182 L262 177','M280 218 L262 223','M285 250 Q240 280 185 220','M340 140 L415 120','M345 200 L410 215','M340 260 L420 280','M295 65 L395 130','M295 340 L450 320','M450 115 L510 155','M450 285 L510 250'],
];


const shift = (path: string, yards: number, lateral: number) => path.replace(
  /(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g,
  (_, x, y) => `${Number(x) + yards} ${Number(y) + lateral}`,
);

const line = [160, 180, 200, 220, 240];
const engaged = (x: number, direction: number) => line.map((y, index) =>
  `M${x} ${y} Q${x + 13 * direction} ${y + (index % 2 ? 4 : -4)} ${x + 23 * direction} ${y + (index % 2 ? 6 : -6)} L${x + 21 * direction} ${y + (index % 2 ? 8 : -8)}`);
const fronts = (base: string[], x = 286) => [...engaged(x, -1), ...base.slice(5)];

type Formation = {name: string; kind: PlayKind; target: number; paths: string[]; defense: string[]; line: number; recovery?: number};
function scrimmage(index: number, offset: number, lateral: number, name?: string): Formation {
  const play = basePlays[index];
  return { ...play, name: name ?? play.name, kind: play.kind as PlayKind, line: 250 + offset,
    paths: [...play.paths.slice(0, 6), ...engaged(250, 1)].map(path => shift(path, offset, lateral)),
    defense: fronts(baseDefense[index]).map(path => shift(path, offset, lateral)) };
}

const punt: Formation = {
  name: 'Punt return', kind: 'punt', target: 10, line: 225,
  paths: [
    'M225 52 Q325 64 405 113 L485 171', 'M225 345 Q333 319 423 270 L505 202',
    'M205 120 Q235 140 275 118 L433 166', 'M205 275 Q255 253 305 269 L448 211',
    'M198 228 L228 214 L357 208', 'M155 200 L173 200',
    ...engaged(225, 1),
  ],
  defense: [
    ...engaged(260, -1), 'M250 60 L318 70 L432 148', 'M250 325 L345 304 L445 232',
    'M350 112 L420 132 L470 165', 'M339 298 L431 250', 'M420 128 L492 171',
    'M512 197 Q474 180 443 210 L404 244',
  ],
};

const fieldGoal: Formation = {
  name: 'Field goal', kind: 'field-goal', target: 5, line: 452,
  paths: [
    'M451 126 L466 137', 'M449 145 L468 150', 'M450 253 L469 245', 'M451 279 L470 266',
    'M405 223 L414 207', 'M419 200 L405 200',
    ...engaged(452, 1),
  ],
  defense: [
    ...engaged(487, -1), 'M485 118 Q453 113 425 160', 'M484 279 Q458 285 434 230',
    'M503 133 L479 149', 'M508 267 L480 251', 'M500 199 L479 199', 'M545 200 L518 202',
  ],
};

const picked = scrimmage(1, 28, -10, 'Interception');
picked.kind = 'interception';
picked.target = 9;
picked.defense[9] = 'M438 126 Q435 151 425 168 Q404 187 376 181 L326 148 L279 127';

const loose = scrimmage(2, 48, 12, 'Fumble recovery');
loose.kind = 'fumble';
loose.recovery = 5;
loose.defense[5] = 'M383 226 Q377 201 364 185 L340 176 L315 152';

const crossing = scrimmage(0, 35, 2, 'Play-action cross');
crossing.target = 2;
crossing.paths[2] = 'M284 279 Q335 278 375 222 L455 123';
crossing.paths[5] = 'M232 202 L205 222 Q210 236 237 241';
const power = scrimmage(2, 108, -20, 'Power run');
power.paths[4] = 'M275 165 L304 181 Q330 194 356 167 L399 136 L449 132';

export const plays: readonly Formation[] = [
  scrimmage(0, -53, 8), power, scrimmage(1, 0, 0), punt, crossing, picked,
  scrimmage(2, -28, 10), fieldGoal, scrimmage(1, 42, -5, 'Trips option'), loose,
  scrimmage(0, -12, -8, 'Spread out'), scrimmage(2, 20, -13, 'Zone cutback'),
];
