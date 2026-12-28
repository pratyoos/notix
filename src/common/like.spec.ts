import { contains } from './like';

it('escapes LIKE wildcards', () => {
  expect(contains('50%_\\')).toBe('%50\\%\\_\\\\%');
});
