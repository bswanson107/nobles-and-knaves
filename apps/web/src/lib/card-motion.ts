const flightDuration = 240;
const stagger = 20;

export function allowsMotion(): boolean {
  return !globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export async function flyCard(
  face: Element,
  from: DOMRect,
  to: DOMRect,
  kind: 'discard' | 'deal',
  index: number,
): Promise<void> {
  const deal = kind === 'deal';
  const card = deal ? to : from;
  const pile = deal ? from : to;
  const travelX = pile.x + (pile.width - card.width) / 2 - card.x;
  const travelY = pile.y + (pile.height - card.height) / 2 - card.y;
  const scale = Math.min(1, pile.width / card.width, pile.height / card.height);

  const ghost = globalThis.document.createElement('div');
  ghost.className = 'card-flight';
  ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, {
    left: `${card.x}px`,
    top: `${card.y}px`,
    width: `${card.width}px`,
    height: `${card.height}px`,
  });
  const front = face.cloneNode(true) as Element;
  front.classList.add('card-flight-front');
  ghost.append(front);
  if (deal) {
    const back = globalThis.document.createElement('span');
    back.className = 'card-flight-back';
    back.textContent = '⚓︎';
    ghost.append(back);
  }
  globalThis.document.body.append(ghost);

  const atPile = `translate(${travelX}px, ${travelY}px) scale(${scale}) rotateY(${deal ? 180 : 0}deg)`;
  const atHand = 'translate(0, 0) scale(1) rotateY(0deg)';
  try {
    await ghost.animate(
      deal
        ? [{ transform: atPile }, { transform: atHand }]
        : [{ transform: atHand }, { transform: atPile, opacity: 0.2 }],
      {
        duration: flightDuration,
        delay: index * stagger,
        easing: 'cubic-bezier(.22,.74,.26,1)',
        fill: 'both',
      },
    ).finished;
  } finally {
    ghost.remove();
  }
}
