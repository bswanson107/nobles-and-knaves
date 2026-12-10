import { expect, test } from 'vitest';
import { prerender } from './+page.js';

test('prerenders the landing route for static hosting', () => {
  expect(prerender).toBe(true);
});
