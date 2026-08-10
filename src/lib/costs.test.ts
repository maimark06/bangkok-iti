import { describe, expect, it } from 'vitest';
import { dayCost, placeCost } from './costs';
import { placeById } from './data';

describe('costs (§6)', () => {
  it('uses the priceTHB midpoint per person', () => {
    expect(placeCost(placeById.get('copper-buffet')!)).toBe(2000);
    expect(placeCost(placeById.get('nai-mong')!)).toBe(101);
  });

  it('never prices from MYR (Mookrathai) or missing data', () => {
    expect(placeCost(placeById.get('mookrathai')!)).toBeNull();
    expect(placeCost(placeById.get('wat-pho')!)).toBeNull();
  });

  it('transit is 150 on-rail, 250 when a zone the train misses is included', () => {
    expect(dayCost(['terminal-21', 'jodd-fairs']).transit).toBe(150);
    expect(dayCost(['wat-pho', 'nai-mong']).transit).toBe(250);
    expect(dayCost([]).transit).toBe(0);
  });

  it('counts unpriced places instead of pretending they cost nothing', () => {
    const c = dayCost(['wat-pho', 'nai-mong']);
    expect(c.unpriced).toBe(1);
    expect(c.food).toBe(101);
  });
});
