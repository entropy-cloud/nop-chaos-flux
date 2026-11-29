// S2 — spec throws.
describe('s02 throw', () => {
  it('throws tr8-boom', () => {
    cy.visit('/');
    throw new Error('tr8-boom: uncaught spec error');
  });
});
