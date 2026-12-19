'use strict';
function createSeaView(boards, M) {
  function paint(which, ships, shots, enabled, sonar = []) {
    const occupied = new Map();
    for (const ship of ships) for (const cell of M.cells(ship)) occupied.set(cell, ship);
    boards[which].forEach((button, cell) => {
      const ship = occupied.get(cell),
        shot = shots[cell],
        detected = shot === 1 && sonar[cell];
      button.className =
        'sea-cell' +
        (ship ? ' ship' + (ship.vertical ? ' vertical' : '') : '') +
        (detected ? ' sonar' : '') +
        (shot === 1 ? ' miss' : shot === 2 ? ' hit' : shot === 3 ? ' sunk' : '');
      button.textContent = detected ? '?' : shot === 1 ? '·' : shot === 2 ? '✦' : shot === 3 ? '✕' : '';
      button.disabled = !enabled || (which === 'enemy' && !!shot);
      button.setAttribute(
        'aria-label',
        `${M.coordinate(cell)} ${detected ? '빗나감 · 중심 3×3에 함선 감지' : shot === 1 ? '빗나감' : shot === 2 ? '명중' : shot === 3 ? '격침' : ship ? M.FLEET.find((s) => s.id === ship.id).name : '미확인'}`,
      );
    });
  }
  return paint;
}
