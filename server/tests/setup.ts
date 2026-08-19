// Reaproveita o mesmo dev.db (já migrado via `npm run prisma:migrate`);
// cada teste limpa a tabela em beforeEach, então é seguro compartilhar.
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'file:./dev.db'
}
